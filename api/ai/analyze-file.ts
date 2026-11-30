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
  vendor: z.string().nullable().optional(),
  currency: z.string().nullable().optional(),
  paymentStatus: z.enum(['paid', 'unpaid', 'unknown']).optional(),
  referenceNumber: z.string().nullable().optional(),
  suggestedTitle: z.string().nullable().optional(),
  suggestedCategory: z.string().nullable().optional(),
  suggestedAmount: z.number().nullable().optional(),
  suggestedBillDate: z.string().nullable().optional(),
  suggestedDueDate: z.string().nullable().optional(),
  lineItems: z
    .array(
      z.object({
        label: z.string(),
        amount: z.number().nullable().optional(),
      }),
    )
    .optional(),
  actionItems: z
    .array(
      z.object({
        title: z.string(),
        kind: z.enum(['task', 'reminder', 'bill']).default('task'),
        dueDate: z.string().nullable().optional(),
        priority: z.enum(['low', 'medium', 'high']).optional(),
      }),
    )
    .optional(),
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
      'You are LifeLoop AI deep document & image analyzer. Extract ALL readable text and structured details accurately.',
      'Return ONLY valid JSON (no markdown fences) matching:',
      '{"summary":"2-3 sentence executive summary","documentType":"bill|receipt|statement|task|note|other","vendor":"merchant/company or null","currency":"USD|INR|EUR|GBP or null","paymentStatus":"paid|unpaid|unknown","referenceNumber":"invoice/order/account # or null","suggestedTitle":"short clear title or null","suggestedCategory":"Housing|Utilities|Internet & Phone|Cloud & Subscriptions|Transport|Education|Other|Personal|Work","suggestedAmount":number_or_null,"suggestedBillDate":"YYYY-MM-DD or null","suggestedDueDate":"YYYY-MM-DD or null","lineItems":[{"label":"item/charge","amount":number_or_null}],"actionItems":[{"title":"concrete next step","kind":"task|reminder|bill","dueDate":"YYYY-MM-DD or null","priority":"low|medium|high"}],"keyPoints":["bullet 1","bullet 2"],"extractedText":"full verbatim text transcribed from the image or document"}',
      `File: ${fileName} (${mimeType})`,
      extractedText
        ? `Content:\n${extractedText.slice(0, 12_000)}`
        : 'No text layer; perform full OCR on the attached image and transcribe all text into extractedText.',
    ].join('\n');

    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    if (imageBase64 && (mimeType.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(fileName))) {
      const effectiveMime = mimeType.startsWith('image/')
        ? mimeType
        : fileName.toLowerCase().endsWith('.png')
          ? 'image/png'
          : 'image/jpeg';
      parts.push({
        inlineData: {
          mimeType: effectiveMime,
          data: imageBase64,
        },
      });
    }

    // Prioritize gemini-3.5-flash (with bounded thinkingBudget for fast deep OCR/extraction), falling back to 3.1-flash-lite
    const primaryModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash';
    const candidates = Array.from(
      new Set([primaryModel, 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest']),
    );

    for (const model of candidates) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), imageBase64 ? 16_000 : 12_000);
      const generationConfig: Record<string, unknown> = {
        temperature: 0.1,
        maxOutputTokens: 1000,
        responseMimeType: 'application/json',
      };
      if (model.includes('3.5') || model.includes('2.5')) {
        generationConfig.thinkingConfig = { thinkingBudget: 256 };
      }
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
              generationConfig,
            }),
            signal: controller.signal,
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
              vendor: parsedAi.data.vendor ?? null,
              currency: parsedAi.data.currency ?? null,
              paymentStatus: parsedAi.data.paymentStatus ?? 'unknown',
              referenceNumber: parsedAi.data.referenceNumber ?? null,
              suggestedTitle: parsedAi.data.suggestedTitle ?? null,
              suggestedCategory: parsedAi.data.suggestedCategory ?? null,
              suggestedAmount: parsedAi.data.suggestedAmount ?? null,
              suggestedBillDate: parsedAi.data.suggestedBillDate ?? null,
              suggestedDueDate: parsedAi.data.suggestedDueDate ?? null,
              lineItems: parsedAi.data.lineItems ?? [],
              actionItems: parsedAi.data.actionItems ?? [],
              keyPoints: parsedAi.data.keyPoints ?? [],
              source: 'ai',
            },
          });
        }
      } catch {
        // try next candidate model
      } finally {
        clearTimeout(timeout);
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
