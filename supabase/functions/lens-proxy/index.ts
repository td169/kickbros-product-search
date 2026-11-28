// lens-proxy: relays one Google Lens search from the KICKBROS app to Serper.
//
// The browser POSTs { url, gl, hl, location } here with the user's own Serper key in the
// `x-serper-key` header; this forwards it to https://google.serper.dev/lens and hands back
// Serper's status and body unchanged, with CORS headers so the page can read it.
//
// The Serper key is never stored, logged or echoed back. Nothing else is logged either.
// Deploy steps are in CLAUDE.md under "Search by image" → "Lens relay".

const SERPER_LENS = "https://google.serper.dev/lens";
const TIMEOUT_MS = 45_000;

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-serper-key",
  "Access-Control-Max-Age": "3600",
};

function reply(status: number, message: string): Response {
  return new Response(JSON.stringify({ message }), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply(405, "Use POST.");

  const key = req.headers.get("x-serper-key") || "";
  if (!key.trim()) return reply(400, "Missing x-serper-key header.");

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return reply(400, "Body must be JSON: { url, gl, hl, location }.");
  }
  const url = typeof body.url === "string" ? body.url : "";
  if (!/^https:\/\/\S+$/i.test(url)) return reply(400, "url must be an https image link.");

  // Only the fields Serper's Lens takes are passed on.
  const payload: Record<string, string> = { url };
  for (const k of ["gl", "hl", "location"]) {
    const v = body[k];
    if (typeof v === "string" && v.trim() && v.length <= 64) payload[k] = v.trim();
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(SERPER_LENS, {
      method: "POST",
      headers: { "X-API-KEY": key, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: { ...CORS, "Content-Type": res.headers.get("content-type") || "application/json" },
    });
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    return reply(502, aborted ? "Serper took too long to answer." : "Couldn't reach Serper.");
  } finally {
    clearTimeout(timer);
  }
}

// deno-lint-ignore no-explicit-any
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") D.serve(handle);
