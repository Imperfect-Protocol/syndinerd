/** CORS, JSON response and auth helpers for the Fetch.ai agent's HTTP door. */

export const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export const corsHeadersWithAuth: Record<string, string> = {
  ...corsHeaders,
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key",
};

export class HttpResponseFactory {
  static json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }

  /** The /agent* error envelope: { ok: false, error, message }. */
  static fail(error: string, message: string, status: number): Response {
    return HttpResponseFactory.json({ ok: false, error, message }, status);
  }

  static preflight(headers: Record<string, string>): Response {
    return new Response(null, { status: 204, headers });
  }
}

/** Fail-closed shared-key auth for the code-direct /agent* door. */
export class AgentAuthenticator {
  static isAuthorized(req: Request): boolean {
    const expected = process.env.SYNDINERD_API_KEY;
    if (!expected) return false;
    const auth = req.headers.get("authorization") ?? "";
    const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    const alt = (req.headers.get("x-api-key") ?? "").trim();
    return bearer === expected || alt === expected;
  }
}

/** Request parsing helpers shared by the HTTP actions. */
export class AgentRequestReader {
  static queryParam(req: Request, name: string): string {
    return new URL(req.url).searchParams.get(name) ?? "";
  }

  static normalizedCode(value: string | null | undefined): string {
    return (value ?? "").trim().toLowerCase();
  }

  static async jsonBody<T>(req: Request): Promise<T | null> {
    return (await req.json().catch(() => null)) as T | null;
  }
}
