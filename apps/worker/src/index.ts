export interface Env {
  ASSETS: Fetcher;
  ENVIRONMENT: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, environment: env.ENVIRONMENT });
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
