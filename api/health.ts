export async function GET(): Promise<Response> {
  const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim();
  const supabaseKey =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.VITE_SUPABASE_ANON_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const geminiModel = process.env.GEMINI_FAST_MODEL?.trim() || process.env.GEMINI_MODEL?.trim() || 'gemini-flash-lite-latest';
  const makeWebhookUrl = process.env.MAKE_WEBHOOK_URL?.trim();

  return Response.json(
    {
      supabase:
        supabaseUrl && supabaseKey
          ? {
              status: 'connected',
              mode: 'full',
              detail: 'Connected to Supabase Cloud',
            }
          : {
              status: 'not_configured',
              mode: 'demo',
              detail: 'Running in Demo Mode (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY not set)',
            },
      gemini: geminiKey
        ? {
            status: 'connected',
            model: geminiModel,
            detail: `Vercel AI proxy ready (${geminiModel})`,
          }
        : {
            status: 'not_configured',
            model: geminiModel,
            detail:
              supabaseUrl && supabaseKey
                ? 'Handled via Supabase Edge Function (set GEMINI_API_KEY on Vercel to enable fallback)'
                : 'Set GEMINI_API_KEY in Vercel Environment Variables',
          },
      make: makeWebhookUrl
        ? {
            status: 'connected',
            detail: 'Make.com webhook configured on Vercel',
          }
        : {
            status: 'not_configured',
            detail: 'Set MAKE_WEBHOOK_URL in Vercel Environment Variables to enable webhooks',
          },
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  );
}
