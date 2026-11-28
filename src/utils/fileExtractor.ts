import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';
import type { FileAnalysisResult } from '@/types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MAX_EXTRACTED_CHARS = 12_000;

const TEXT_EXTENSIONS = new Set([
  'txt',
  'csv',
  'tsv',
  'json',
  'md',
  'markdown',
  'log',
  'xml',
  'html',
  'htm',
  'yaml',
  'yml',
  'ini',
  'env',
  'sql',
]);

function getExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
  csv: 'text/csv',
  json: 'application/json',
  md: 'text/markdown',
};

export function inferMimeType(fileName: string, providedMime?: string | null): string {
  if (providedMime && providedMime !== 'application/octet-stream') return providedMime;
  const ext = getExtension(fileName);
  return MIME_BY_EXT[ext] || providedMime || 'application/octet-stream';
}

/**
 * Resizes/compresses an image on a canvas so Vision OCR uploads stay well under Vercel's 4.5 MB limit.
 */
export async function compressImageForAnalysis(file: File): Promise<{ base64: string; mimeType: string }> {
  const mime = inferMimeType(file.name, file.type);
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = objectUrl;
    });

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(img, 0, 0, width, height);

    const outMime = mime === 'image/png' && file.size < 900_000 ? 'image/png' : 'image/jpeg';
    let dataUrl = canvas.toDataURL(outMime, 0.86);
    let finalMime = outMime;
    if (dataUrl.length > 3_200_000) {
      finalMime = 'image/jpeg';
      dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    }
    const commaIdx = dataUrl.indexOf(',');
    return {
      base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
      mimeType: finalMime,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function cleanText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_EXTRACTED_CHARS);
}

/**
 * Automatically extracts readable text from PDF, DOCX, and text-based files in the browser.
 */
export async function extractTextFromFile(file: File): Promise<string> {
  const ext = getExtension(file.name);
  const mime = (file.type || '').toLowerCase();

  if (mime === 'application/pdf' || ext === 'pdf') {
    const buffer = await file.arrayBuffer();
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
    const pageLimit = Math.min(doc.numPages, 20);
    const pages: string[] = [];
    for (let i = 1; i <= pageLimit; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .filter(Boolean)
        .join(' ');
      if (pageText.trim()) pages.push(pageText.trim());
    }
    return cleanText(pages.join('\n\n'));
  }

  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    ext === 'docx'
  ) {
    const buffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    return cleanText(result.value || '');
  }

  if (mime.startsWith('text/') || mime === 'application/json' || TEXT_EXTENSIONS.has(ext)) {
    const text = await file.text();
    return cleanText(text);
  }

  return '';
}

function parseSuggestedDate(raw: string): string | null {
  const isoMatch = raw.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  const slashMatch = raw.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = slashMatch[3];
    const month = first > 12 ? second : first;
    const day = first > 12 ? first : second;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

function inferBillCategory(text: string): string {
  const lower = text.toLowerCase();
  if (/electric|power|water|gas|utility|utilities/.test(lower)) return 'Utilities';
  if (/internet|wifi|fiber|broadband|mobile|phone|telecom/.test(lower)) return 'Internet & Phone';
  if (/rent|lease|mortgage|housing|apartment/.test(lower)) return 'Housing';
  if (/aws|vercel|supabase|netflix|spotify|cloud|subscription|saas/.test(lower)) return 'Cloud & Subscriptions';
  if (/uber|lyft|fuel|petrol|diesel|flight|train|transit|parking/.test(lower)) return 'Transport';
  if (/tuition|course|book|school|university|college|education/.test(lower)) return 'Education';
  return 'Other';
}

/**
 * Local deterministic fallback analyzer when the AI endpoint is offline or unconfigured.
 */
export function buildLocalHeuristicAnalysis(
  fileName: string,
  mimeType: string,
  extractedText: string,
): FileAnalysisResult {
  const lines = extractedText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const baseName = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const amountMatch =
    extractedText.match(
      /(?:total|amount(?:\s+due)?|balance(?:\s+due)?|subtotal|grand\s+total)[^\n]{0,24}?(?:[$₹€£]|USD|INR|EUR)\s*([\d,]+(?:\.\d{1,2})?)/i,
    ) ||
    extractedText.match(/(?:total|amount(?:\s+due)?|balance|subtotal)\s*[:-]?\s*([\d,]+\.\d{2})/i) ||
    extractedText.match(/[$₹€£]\s*([\d,]+(?:\.\d{1,2})?)/);
  const suggestedAmount = amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : null;

  const dueLine = lines.find((l) => /due|pay by|deadline/i.test(l) && parseSuggestedDate(l) !== null);
  const dateLine = lines.find((l) => !/due|pay by|deadline/i.test(l) && /date|issued|invoice/i.test(l) && parseSuggestedDate(l) !== null);
  const suggestedDueDate = dueLine ? parseSuggestedDate(dueLine) : null;
  const suggestedBillDate = dateLine ? parseSuggestedDate(dateLine) : parseSuggestedDate(extractedText);

  const lower = `${fileName}\n${extractedText}`.toLowerCase();
  const documentType: FileAnalysisResult['documentType'] =
    /receipt/.test(lower)
      ? 'receipt'
      : /statement|report|summary/.test(lower)
        ? 'statement'
        : /invoice|bill|amount due|payment/.test(lower)
          ? 'bill'
          : /task|todo|checklist|action item/.test(lower)
            ? 'task'
            : extractedText
              ? 'note'
              : 'other';

  const suggestedTitle =
    lines.find((l) => l.length >= 3 && l.length <= 70 && !/^date:|^amount:/i.test(l)) || baseName || fileName;

  const refMatch = extractedText.match(
    /(?:invoice|receipt|order|ref|reference|account)[ \t]*(?:#|no\.?|number[ \t]*[:-]?|[:-])[ \t]*([A-Z0-9-]{3,24})/i,
  );
  const referenceNumber = refMatch ? refMatch[1] : null;
  const paymentStatus: FileAnalysisResult['paymentStatus'] = /\b(paid|settled|completed)\b/i.test(extractedText)
    ? 'paid'
    : /\b(unpaid|amount due|balance due|overdue|pending)\b/i.test(extractedText)
      ? 'unpaid'
      : 'unknown';

  const lineItems: Array<{ label: string; amount?: number | null }> = [];
  for (const line of lines) {
    if (lineItems.length >= 6) break;
    const itemMatch = line.match(/^(.{3,50}?)\s+[$₹€£]\s*([\d,]+(?:\.\d{1,2})?)$/);
    if (itemMatch) {
      lineItems.push({ label: itemMatch[1].trim(), amount: Number(itemMatch[2].replace(/,/g, '')) });
    }
  }

  const actionItems: NonNullable<FileAnalysisResult['actionItems']> = [];
  if ((documentType === 'bill' || documentType === 'statement') && paymentStatus !== 'paid') {
    actionItems.push({
      title: `Pay ${suggestedTitle}`,
      kind: 'bill',
      dueDate: suggestedDueDate,
      priority: 'high',
    });
  }
  if (suggestedDueDate) {
    actionItems.push({
      title: `Review ${suggestedTitle} before ${suggestedDueDate}`,
      kind: 'reminder',
      dueDate: suggestedDueDate,
      priority: 'medium',
    });
  }

  const keyPoints = lines.slice(0, 5);
  const summary = extractedText
    ? `Extracted ${extractedText.length} characters across ${lines.length} line(s) from ${fileName}.${
        suggestedAmount !== null && !Number.isNaN(suggestedAmount) ? ` Detected amount: ${suggestedAmount}.` : ''
      }`
    : `Uploaded ${fileName} (${mimeType || 'binary file'}). No plain text layer was found locally.`;

  return {
    fileName,
    mimeType,
    extractedText,
    summary,
    documentType,
    vendor: suggestedTitle,
    currency: extractedText.includes('₹') ? 'INR' : extractedText.includes('€') ? 'EUR' : extractedText.includes('£') ? 'GBP' : 'USD',
    paymentStatus,
    referenceNumber,
    suggestedTitle,
    suggestedCategory: inferBillCategory(`${fileName}\n${extractedText}`),
    suggestedAmount: suggestedAmount !== null && !Number.isNaN(suggestedAmount) ? suggestedAmount : null,
    suggestedBillDate,
    suggestedDueDate,
    lineItems,
    actionItems,
    keyPoints,
    source: 'local',
  };
}
