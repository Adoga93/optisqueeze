export interface Env {
  AI?: {
    run: (model: string, input: Record<string, unknown>) => Promise<{
      text?: string;
      vtt?: string;
      word_count?: number;
      words?: Array<{ word: string; start: number; end: number }>;
    }>;
  };
  ASSETS: {
    fetch: (request: Request) => Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/transcribe') {
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
          },
        });
      }

      if (request.method !== 'POST') {
        return Response.json({ error: 'Method not allowed' }, { status: 405 });
      }

      if (!env.AI) {
        return Response.json(
          { error: 'Cloudflare Workers AI binding (AI) is not configured on this deployment.' },
          { status: 503 }
        );
      }

      try {
        const arrayBuffer = await request.arrayBuffer();
        if (!arrayBuffer.byteLength) {
          return Response.json({ error: 'Empty audio payload.' }, { status: 400 });
        }

        // Guard against oversized payloads (20 MB max per chunk)
        if (arrayBuffer.byteLength > 20 * 1024 * 1024) {
          return Response.json(
            { error: 'Audio chunk exceeds 20 MB limit. Please use a shorter clip or On-Device mode.' },
            { status: 413 }
          );
        }

        const audioBytes = Array.from(new Uint8Array(arrayBuffer));
        const result = await env.AI.run('@cf/openai/whisper', {
          audio: audioBytes,
        });

        return Response.json({
          text: result.text || '',
          vtt: result.vtt || '',
          words: result.words || [],
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Cloud AI transcription failed.';
        return Response.json({ error: message }, { status: 500 });
      }
    }

    return env.ASSETS.fetch(request);
  },
};
