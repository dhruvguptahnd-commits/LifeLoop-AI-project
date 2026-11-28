import { z } from 'zod';

const analyzeRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().max(150).default('application/octet-stream'),
  extractedText: z.string().max(16_000).default(''),
  imageBase64: z.string().max(5_000_000).optional(),
});

const aiOutputSchema = z.object({
  summary: z.string().min(1),
  documentType: z.enum(['bill', 'receipt', 'statement', 'task', 'note', 'other']).default('other'),
  suggestedTitle: z.string().nullable().optional(),
  suggestedCategory: z.string().nullable().optional(),
  suggestedAmount: z.number().nullable().optional(),
  suggestedBillDate: z.string().nullable().optional(),
  suggestedDueDate: z.string().nullable().optional(),
  keyPoints: z.array(z.string()).default([]),
  extractedText: z.string().optional(),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json().catch(() => null);
    const parsed = analyzeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || 'Invalid file analysis request.' },
        { status: 400 },
      );
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return Response.json({ fallback: true, reason: 'GEMINI_API_KEY not configured' }, { status: 200 });
    }

    const { fileName, mimeType, extractedText, imageBase64 } = parsed.data;
    if (!extractedText.trim() && !imageBase64) {
      return Response.json({ fallback: true, reason: 'No text or image content to analyze' }, { status: 200 });
    }

    const prompt = [
      'You are LifeLoop AI document analyzer.',
      'Analyze the uploaded file and return ONLY valid JSON (no markdown fences) matching:',
      '{"summary":"2-3 sentence summary","documentType":"bill|receipt|statement|task|note|other","suggestedTitle":"short title or null","suggestedCategory":"Housing|Utilities|Internet & Phone|Cloud & Subscriptions|Transport|Education|Other|Personal|Work","suggestedAmount":number_or_null,"suggestedBillDate":"YYYY-MM-DD or null","suggestedDueDate":"YYYY-MM-DD or null","keyPoints":["bullet 1","bullet 2"],"extractedText":"full text if image OCR, else omit"}',
      `File name: ${fileName}`,
      `MIME type: ${mimeType}`,
      extractedText ? `Extracted text:\n${extractedText.slice(0, 12_000)}` : 'No text layer; inspect the attached image.',
    ].join('\n');

    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    if (imageBase64 && mimeType.startsWith('image/')) {
      parts.push({
        inlineData: {
          mimeType,
          data: imageBase64,
        },
      });
    }

    const primaryModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash';
    const candidates = Array.from(new Set([primaryModel, 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest']));

    for (const model of candidates) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({
              contents: [{ role: 'user', parts }],
              generationConfig: {
                temperature: 0.1,
                responseMimeType: 'application/json',
              },
            }),
          },
        );
        if (!res.ok) continue;
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        const parsedAi = aiOutputSchema.safeParse(JSON.parse(cleaned));
        if (parsedAi.success) {
          return Response.json({
            ok: true,
            analysis: {
              fileName,
              mimeType,
              extractedText: parsedAi.data.extractedText || extractedText,
              summary: parsedAi.data.summary,
              documentType: parsedAi.data.documentType,
              suggestedTitle: parsedAi.data.suggestedTitle ?? null,
              suggestedCategory: parsedAi.data.suggestedCategory ?? null,
              suggestedAmount: parsedAi.data.suggestedAmount ?? null,
              suggestedBillDate: parsedAi.data.suggestedBillDate ?? null,
              suggestedDueDate: parsedAi.data.suggestedDueDate ?? null,
              keyPoints: parsedAi.data.keyPoints ?? [],
              source: 'ai',
            },
          });
        }
      } catch {
        // try next candidate model
      }
    }

    return Response.json({ fallback: true, reason: 'Gemini analysis unavailable' }, { status: 200 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Unexpected server error.' },
      { status: 500 },
    );
  }
}
