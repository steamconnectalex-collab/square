const GIPHY_API_KEY = Deno.env.get("GIPHY_API_KEY") || "";
const ALLOWED_ORIGINS = new Set(["https://shiqi.com.br", "https://www.shiqi.com.br", "https://square-chat.vercel.app"]);
const DEFAULT_ORIGIN = "https://shiqi.com.br";

function headers(origin: string) {
  return {
    "access-control-allow-origin": ALLOWED_ORIGINS.has(origin) ? origin : DEFAULT_ORIGIN,
    "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
    "access-control-allow-methods": "POST, OPTIONS",
    "vary": "Origin",
    "content-type": "application/json",
    "cache-control": "no-store",
  };
}
function json(data: unknown, status = 200, origin = DEFAULT_ORIGIN) {
  return new Response(JSON.stringify(data), { status, headers: headers(origin) });
}
function safeGiphyUrl(value: unknown) {
  try {
    const url = new URL(String(value || ""));
    const hostAllowed = url.hostname === "i.giphy.com" || /^media\d*\.giphy\.com$/i.test(url.hostname);
    if (url.protocol !== "https:" || !hostAllowed || url.username || url.password || url.port || !url.pathname.startsWith("/media/")) return "";
    return url.toString();
  } catch {
    return "";
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || DEFAULT_ORIGIN;
  if (req.method === "OPTIONS") {
    if (!ALLOWED_ORIGINS.has(origin)) return json({ error: "origin_not_allowed" }, 403, origin);
    return new Response("ok", { status: 200, headers: headers(origin) });
  }
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405, origin);
  if (!ALLOWED_ORIGINS.has(origin)) return json({ error: "origin_not_allowed" }, 403, origin);
  if (!req.headers.get("authorization")?.startsWith("Bearer ")) return json({ error: "unauthorized" }, 401, origin);
  if (!GIPHY_API_KEY) return json({
    error: "gif_provider_not_configured",
    message: "O catálogo de GIFs ainda não foi configurado. A chave GIPHY_API_KEY precisa ser adicionada aos segredos do Supabase.",
  }, 503, origin);

  const body = await req.json().catch(() => ({}));
  const query = String(body?.query || "").trim().slice(0, 80);
  const endpoint = query ? "search" : "trending";
  const url = new URL("https://api.giphy.com/v1/gifs/" + endpoint);
  url.searchParams.set("api_key", GIPHY_API_KEY);
  url.searchParams.set("limit", "24");
  url.searchParams.set("rating", "pg-13");
  url.searchParams.set("lang", "pt");
  if (query) url.searchParams.set("q", query);

  try {
    const response = await fetch(url, { headers: { accept: "application/json" } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return json({ error: "gif_provider_unavailable", message: "O catálogo GIPHY não respondeu. Tente novamente." }, 502, origin);
    }
    const gifs = (Array.isArray(payload?.data) ? payload.data : []).map((item: any) => {
      const animated = safeGiphyUrl(item?.images?.fixed_height?.url || item?.images?.downsized_medium?.url);
      const still = safeGiphyUrl(item?.images?.fixed_height_still?.url || item?.images?.['480w_still']?.url) || animated;
      if (!animated) return null;
      return {
        id: String(item?.id || ""),
        title: String(item?.title || "GIF").slice(0, 120),
        url: animated,
        still_url: still,
      };
    }).filter(Boolean);
    return json({ gifs }, 200, origin);
  } catch {
    return json({ error: "gif_provider_unavailable", message: "Não foi possível conectar ao catálogo GIPHY." }, 502, origin);
  }
});
