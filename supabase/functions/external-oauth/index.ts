// Shiqi — secure external account connections.
// Public callback is protected by one-time high-entropy state; user actions require Supabase JWT.
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SITE = (Deno.env.get("SITE_URL") ?? "https://square-chat-git-preview-isolated-paralelo-steamconnectalex-9536.vercel.app").replace(/\/+$/, "");
const CALLBACK = SUPABASE_URL + "/functions/v1/external-oauth/callback";
const ADMIN = createClient(SUPABASE_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
const PRIVATE = ADMIN.schema("public");
const enc = new TextEncoder();
const providers = ["steam", "twitch", "spotify", "youtube"] as const;
type Provider = typeof providers[number];

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "vary": "Origin",
};
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}
function fail(message: string, status = 400) { return json({ error: message }, status); }
function random(bytes = 32) { const b = crypto.getRandomValues(new Uint8Array(bytes)); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, ""); }
async function sha(value: string) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(value)))].map(x => x.toString(16).padStart(2, "0")).join(""); }
function activeKeyVersion() {
  const configured = Deno.env.get("EXTERNAL_OAUTH_ACTIVE_KEY_VERSION") ?? "1";
  // Accept both the documented numeric form ("1") and the already provisioned
  // prefixed form ("v1"); internally keep the numeric version for key lookup.
  const version = /^v[1-9][0-9]{0,2}$/.test(configured) ? configured.slice(1) : configured;
  if (!/^[1-9][0-9]{0,2}$/.test(version)) throw new Error("encryption_key_version_invalid");
  return version;
}
function encryptionKey(version = activeKeyVersion()) {
  const raw = Deno.env.get("EXTERNAL_OAUTH_ENCRYPTION_KEY_V" + version) ??
    (version === "1" ? Deno.env.get("EXTERNAL_OAUTH_ENCRYPTION_KEY") : undefined);
  if (!raw) throw new Error("encryption_not_configured");
  const bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
  if (bytes.length !== 32) throw new Error("encryption_key_invalid");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function seal(value: string) {
  const version = activeKeyVersion();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptionKey(version), enc.encode(value));
  const packed = new Uint8Array(iv.length + cipher.byteLength); packed.set(iv); packed.set(new Uint8Array(cipher), iv.length);
  return "v" + version + ":" + btoa(String.fromCharCode(...packed));
}
async function unseal(value: string) {
  const match = /^v([1-9][0-9]{0,2}):(.+)$/.exec(value);
  const version = match?.[1] || "1";
  const payload = match?.[2] || value;
  const packed = Uint8Array.from(atob(payload), c => c.charCodeAt(0));
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: packed.slice(0, 12) }, await encryptionKey(version), packed.slice(12));
  return new TextDecoder().decode(plain);
}
function cipherVersion(value: string) {
  return /^v([1-9][0-9]{0,2}):/.exec(value)?.[1] || "1";
}
async function rewrapUserSecrets(userId: string) {
  const active = activeKeyVersion();
  const { data: rows, error } = await PRIVATE.from("external_connections")
    .select("provider,access_token_ciphertext,refresh_token_ciphertext,updated_at").eq("user_id", userId);
  if (error) throw new Error("encryption_rotation_read_failed");
  for (const row of rows || []) {
    const update: Record<string, unknown> = {};
    if (row.access_token_ciphertext && cipherVersion(row.access_token_ciphertext) !== active) {
      update.access_token_ciphertext = await seal(await unseal(row.access_token_ciphertext));
    }
    if (row.refresh_token_ciphertext && cipherVersion(row.refresh_token_ciphertext) !== active) {
      update.refresh_token_ciphertext = await seal(await unseal(row.refresh_token_ciphertext));
    }
    if (Object.keys(update).length) {
      update.updated_at = new Date().toISOString();
      const saved = await PRIVATE.from("external_connections").update(update).eq("user_id", userId).eq("provider", row.provider).eq("updated_at", row.updated_at);
      if (saved.error) throw new Error("encryption_rotation_save_failed");
    }
  }
  const { data: states, error: stateError } = await PRIVATE.from("external_oauth_states")
    .select("state_hash,verifier_ciphertext").eq("user_id", userId);
  if (stateError) throw new Error("encryption_rotation_state_read_failed");
  for (const state of states || []) {
    if (state.verifier_ciphertext && cipherVersion(state.verifier_ciphertext) !== active) {
      const saved = await PRIVATE.from("external_oauth_states")
        .update({ verifier_ciphertext: await seal(await unseal(state.verifier_ciphertext)) })
        .eq("state_hash", state.state_hash).eq("user_id", userId).eq("verifier_ciphertext", state.verifier_ciphertext);
      if (saved.error) throw new Error("encryption_rotation_state_save_failed");
    }
  }
}
function configured(p: Provider) {
  if (p === "twitch") return !!(Deno.env.get("TWITCH_CLIENT_ID") && Deno.env.get("TWITCH_CLIENT_SECRET"));
  if (p === "spotify") return !!(Deno.env.get("SPOTIFY_CLIENT_ID") && Deno.env.get("SPOTIFY_CLIENT_SECRET"));
  if (p === "youtube") return !!(Deno.env.get("GOOGLE_OAUTH_CLIENT_ID") && Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET"));
  // Steam OpenID has no client secret. Derive its realm from the trusted callback URL
  // so Preview and Production use their own Supabase project origin without manual secrets.
  return new URL(CALLBACK).protocol === "https:";
}
function provider(v: unknown): Provider | null { return providers.includes(v as Provider) ? v as Provider : null; }
function safeHttps(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try { const url = new URL(value); return url.protocol === "https:" ? url.toString() : null; }
  catch { return null; }
}
function clientId(p: Provider) {
  return p === "twitch" ? Deno.env.get("TWITCH_CLIENT_ID")! :
    p === "spotify" ? Deno.env.get("SPOTIFY_CLIENT_ID")! :
    p === "youtube" ? Deno.env.get("GOOGLE_OAUTH_CLIENT_ID")! : "";
}
function scopes(p: Provider) {
  if (p === "twitch") return [];
  if (p === "spotify") return ["user-read-private", "user-read-currently-playing", "user-read-playback-state"];
  if (p === "youtube") return ["https://www.googleapis.com/auth/youtube.readonly"];
  return [];
}
function allowedReturnOrigin(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.origin !== value) return null;
    const host = url.hostname.toLowerCase();
    const configuredOrigin = new URL(SITE).origin;
    if (url.origin === configuredOrigin) return url.origin;
    if (host === "shiqi.com.br" || host === "www.shiqi.com.br") return url.origin;
    if (/^(?:square-chat|shiqi-parallel)-[a-z0-9-]+-steamconnectalex-9536\.vercel\.app$/.test(host)) return url.origin;
    return null;
  } catch {
    return null;
  }
}
async function start(userId: string, p: Provider, origin: string | null) {
  const returnOrigin = allowedReturnOrigin(origin);
  const providerConfigured = configured(p);
  const steamRealm = p === "steam" ? new URL(CALLBACK).origin : undefined;
  console.info("[external-oauth] start diagnostic", JSON.stringify({
    provider: p,
    originAllowed: !!returnOrigin,
    providerConfigured,
    steamRealmConfigured: p === "steam" ? !!steamRealm : undefined,
    steamRealmMatchesCallback: p === "steam" && steamRealm ? steamRealm === new URL(CALLBACK).origin : undefined,
  }));
  if (!returnOrigin) return fail("Origem não autorizada para iniciar a conexão.", 403);
  if (!providerConfigured) return fail("Esta integração ainda não foi configurada.", 503);
  // Steam OpenID does not issue OAuth tokens or PKCE verifiers, so it must not
  // depend on the token-encryption secret. Other providers still require the key.
  if (p !== "steam") await encryptionKey();
  const { data: recent, error: rateError } = await PRIVATE.from("external_oauth_states").select("state_hash")
    .eq("user_id", userId).gte("created_at", new Date(Date.now() - 60_000).toISOString()).limit(5);
  if (rateError) throw new Error("state_rate_check_failed");
  if ((recent || []).length >= 5) return fail("Muitas tentativas de conexão. Aguarde um minuto.", 429);
  await PRIVATE.from("external_oauth_states").delete().lte("expires_at", new Date().toISOString());
  const state = random(32);
  const stateHash = await sha(state);
  const verifier = random(48);
  const challenge = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(verifier)))))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  const verifierCiphertext = p === "steam" ? null : await seal(verifier);
  const { error } = await PRIVATE.from("external_oauth_states").insert({
    state_hash: stateHash, provider: p, user_id: userId, verifier_ciphertext: verifierCiphertext, return_origin: returnOrigin,
    expires_at: new Date(Date.now() + 8 * 60_000).toISOString(),
  });
  if (error) throw new Error("state_create_failed");
  let target: URL;
  if (p === "steam") {
    const realm = new URL(CALLBACK).origin;
    if (!realm.startsWith("https://") || realm !== new URL(CALLBACK).origin) throw new Error("steam_realm_invalid");
    const returnTo = CALLBACK + "?provider=steam&state=" + encodeURIComponent(state);
    target = new URL("https://steamcommunity.com/openid/login");
    Object.entries({
      "openid.ns": "http://specs.openid.net/auth/2.0", "openid.mode": "checkid_setup",
      "openid.return_to": returnTo, "openid.realm": realm,
      "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
      "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select",
    }).forEach(([k,v]) => target.searchParams.set(k,v));
  } else {
    const auth = p === "twitch" ? "https://id.twitch.tv/oauth2/authorize" :
      p === "spotify" ? "https://accounts.spotify.com/authorize" : "https://accounts.google.com/o/oauth2/v2/auth";
    target = new URL(auth);
    target.searchParams.set("client_id", clientId(p));
    target.searchParams.set("redirect_uri", CALLBACK);
    target.searchParams.set("response_type", "code");
    target.searchParams.set("state", state);
    if (scopes(p).length) target.searchParams.set("scope", scopes(p).join(" "));
    if (p !== "twitch") {
      target.searchParams.set("code_challenge", challenge);
      target.searchParams.set("code_challenge_method", "S256");
    }
    if (p === "youtube") { target.searchParams.set("access_type", "offline"); target.searchParams.set("include_granted_scopes", "true"); }
    if (p === "spotify") target.searchParams.set("show_dialog", "true");
  }
  return json({ authorization_url: target.toString() });
}
async function exchange(p: Provider, code: string, verifier: string) {
  const endpoint = p === "twitch" ? "https://id.twitch.tv/oauth2/token" :
    p === "spotify" ? "https://accounts.spotify.com/api/token" : "https://oauth2.googleapis.com/token";
  const id = clientId(p);
  const secret = p === "twitch" ? Deno.env.get("TWITCH_CLIENT_SECRET")! :
    p === "spotify" ? Deno.env.get("SPOTIFY_CLIENT_SECRET")! : Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET")!;
  const fields: Record<string,string> = p === "spotify"
    ? { code, grant_type: "authorization_code", redirect_uri: CALLBACK, code_verifier: verifier }
    : { client_id: id, client_secret: secret, code, grant_type: "authorization_code", redirect_uri: CALLBACK };
  if (p === "youtube") fields.code_verifier = verifier;
  const headers: Record<string,string> = { "content-type": "application/x-www-form-urlencoded" };
  if (p === "spotify") headers.authorization = "Basic " + btoa(id + ":" + secret);
  const response = await fetch(endpoint, { method: "POST", headers, body: new URLSearchParams(fields), signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("provider_token_exchange_failed");
  return await response.json();
}
async function profile(p: Provider, token: string) {
  const endpoint = p === "twitch" ? "https://api.twitch.tv/helix/users" :
    p === "spotify" ? "https://api.spotify.com/v1/me" : "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true";
  const headers: Record<string,string> = { authorization: "Bearer " + token };
  if (p === "twitch") headers["client-id"] = Deno.env.get("TWITCH_CLIENT_ID")!;
  const response = await fetch(endpoint, { headers, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("provider_profile_failed");
  const data = await response.json();
  if (p === "twitch") {
    const x = data.data?.[0]; if (!x?.id) throw new Error("provider_identity_missing");
    return { id: String(x.id), name: String(x.display_name || x.login), avatar: x.profile_image_url || null, url: x.login ? "https://twitch.tv/" + x.login : null };
  }
  if (p === "spotify") {
    if (!data.id) throw new Error("provider_identity_missing");
    return { id: String(data.id), name: String(data.display_name || data.id), avatar: data.images?.[0]?.url || null, url: data.external_urls?.spotify || null };
  }
  const x = data.items?.[0]; if (!x?.id) throw new Error("provider_identity_missing");
  return { id: String(x.id), name: String(x.snippet?.title || "YouTube"), avatar: x.snippet?.thumbnails?.default?.url || null, url: "https://www.youtube.com/channel/" + encodeURIComponent(x.id) };
}
async function steamPublicProfile(steamId: string) {
  const profileUrl = "https://steamcommunity.com/profiles/" + steamId;
  let displayName = "Steam " + steamId;
  let avatar: string | null = null;
  try {
    const response = await fetch(profileUrl + "?xml=1", { signal: AbortSignal.timeout(5000) });
    if (response.ok) {
      const xml = await response.text();
      const readTag = (tag: string) => {
        const open = "<" + tag + ">", close = "</" + tag + ">";
        const start = xml.indexOf(open);
        if (start < 0) return "";
        let value = xml.slice(start + open.length);
        if (value.startsWith("<![CDATA[")) {
          const finish = value.indexOf("]]>");
          value = value.slice(9, finish < 0 ? undefined : finish);
        } else {
          const finish = value.indexOf(close);
          if (finish >= 0) value = value.slice(0, finish);
        }
        return value.trim();
      };
      const rawName = readTag("steamID");
      const rawAvatar = readTag("avatarFull");
      if (rawName) displayName = rawName.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").slice(0, 120);
      if (rawAvatar.startsWith("https://")) avatar = rawAvatar;
    }
  } catch {
    // Private/unavailable profile: keep the stable SteamID profile link.
  }
  return { id: steamId, name: displayName, avatar, url: profileUrl };
}
async function steamCallback(url: URL) {
  const claimed = url.searchParams.get("openid.claimed_id") || "";
  const identity = url.searchParams.get("openid.identity") || "";
  const match = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/.exec(claimed);
  const signed = (url.searchParams.get("openid.signed") || "").split(",");
  if (!match || identity !== claimed || url.searchParams.get("openid.mode") !== "id_res" ||
      url.searchParams.get("openid.op_endpoint") !== "https://steamcommunity.com/openid/login" ||
      !url.searchParams.get("openid.sig") ||
      !["claimed_id", "identity", "return_to", "op_endpoint", "response_nonce"].every((field) => signed.includes(field))) {
    throw new Error("steam_assertion_invalid");
  }
  const params = new URLSearchParams(url.searchParams); params.set("openid.mode", "check_authentication");
  const response = await fetch("https://steamcommunity.com/openid/login", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: params, signal: AbortSignal.timeout(8000) });
  const body = await response.text();
  if (!response.ok || !/^is_valid:true\s*$/m.test(body)) throw new Error("steam_assertion_invalid");
  return await steamPublicProfile(match[1]);
}
async function callback(req: Request) {
  const url = new URL(req.url);
  const p = provider(url.searchParams.get("provider"));
  const state = url.searchParams.get("state") || "";
  const go = (result: string, prov = p || "unknown", ticket?: string, origin = SITE, accountId?: string) => {
    const safeOrigin = allowedReturnOrigin(origin) || new URL(SITE).origin;
    const target = new URL("/", safeOrigin);
    target.searchParams.set("external_oauth", result);
    target.searchParams.set("provider", prov);
    if (ticket) target.searchParams.set("ticket", ticket);
    // Carry the initiating Shiqi account identity back to the UI for a fail-closed
    // session check. The one-time ticket remains bound to this same user in the database.
    if (accountId) target.searchParams.set("account", accountId);
    return new Response(null, { status: 303, headers: {
      location: target.toString(), "cache-control": "no-store", "referrer-policy": "no-referrer",
    } });
  };
  if (!p || state.length < 32 || url.searchParams.has("error")) return go("failed");
  const { data, error } = await ADMIN.rpc("claim_external_oauth_state", { p_state_hash: await sha(state) });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row || row.provider !== p) return go("failed", p);
  const returnOrigin = allowedReturnOrigin(row.return_origin) || new URL(SITE).origin;
  try {
    let identity: { id: string; name: string; avatar: string | null; url: string | null };
    let tokenData: Record<string, unknown> | null = null;
    if (p === "steam") {
      const expectedReturn = CALLBACK + "?provider=steam&state=" + encodeURIComponent(state);
      if (url.searchParams.get("openid.return_to") !== expectedReturn) throw new Error("steam_return_uri_invalid");
      identity = await steamCallback(url);
    } else {
      const code = url.searchParams.get("code") || "";
      if (!code || !row.verifier_ciphertext) throw new Error("oauth_code_missing");
      const verifier = await unseal(row.verifier_ciphertext);
      const exchanged = await exchange(p, code, verifier);
      tokenData = exchanged;
      const access = String(exchanged.access_token || "");
      if (!access) throw new Error("provider_token_missing");
      identity = await profile(p, access);
    }
    const accessCipher = tokenData?.access_token ? await seal(String(tokenData.access_token)) : null;
    const { data: existing } = await PRIVATE.from("external_connections").select("refresh_token_ciphertext")
      .eq("user_id", row.user_id).eq("provider", p).maybeSingle();
    const refreshCipher = tokenData?.refresh_token ? await seal(String(tokenData.refresh_token)) : existing?.refresh_token_ciphertext || null;
    const expiry = tokenData?.expires_in ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString() : null;
    const grantedScopes = typeof tokenData?.scope === "string" ? tokenData.scope.split(" ").filter(Boolean) : scopes(p);
    // Do not bind the provider identity during the unauthenticated callback. A short-lived,
    // one-time ticket can only be redeemed by the same Shiqi user who started this flow.
    const ticket = random(32);
    const { error: pendingError } = await PRIVATE.from("external_oauth_pending").insert({
      ticket_hash: await sha(ticket), user_id: row.user_id, provider: p,
      provider_user_id: identity.id, display_name: String(identity.name || p).slice(0, 120),
      avatar_url: safeHttps(identity.avatar), profile_url: safeHttps(identity.url), scopes: grantedScopes,
      access_token_ciphertext: accessCipher, refresh_token_ciphertext: refreshCipher,
      token_expires_at: expiry, expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
    });
    if (pendingError) throw new Error("pending_connection_save_failed");
    return go("confirm", p, ticket, returnOrigin, row.user_id);
  } catch (e) {
    console.error("[external-oauth] callback failed", p, e instanceof Error ? e.message : "unknown");
    return go("failed", p, undefined, returnOrigin);
  }
}
async function completePendingConnection(userId: string, ticket: string) {
  if (typeof ticket !== "string" || ticket.length < 32 || ticket.length > 128) throw new Error("oauth_ticket_invalid");
  const { data, error } = await ADMIN.rpc("claim_external_oauth_pending", {
    p_ticket_hash: await sha(ticket), p_user_id: userId,
  });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) throw new Error("oauth_ticket_invalid_or_expired");
  const { error: saveError } = await PRIVATE.from("external_connections").upsert({
    user_id: userId, provider: row.provider, provider_user_id: row.provider_user_id,
    display_name: row.display_name, avatar_url: row.avatar_url, profile_url: row.profile_url,
    scopes: row.scopes || [], access_token_ciphertext: row.access_token_ciphertext,
    refresh_token_ciphertext: row.refresh_token_ciphertext, token_expires_at: row.token_expires_at,
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,provider" });
  if (saveError) throw new Error("connection_save_failed");
  return { connected: true, provider: row.provider, display_name: row.display_name };
}
async function refreshConnection(userId: string, p: Provider) {
  const { data: row, error } = await PRIVATE.from("external_connections")
    .select("refresh_token_ciphertext,token_expires_at,refresh_lock_until").eq("user_id", userId).eq("provider", p).maybeSingle();
  if (error || !row?.refresh_token_ciphertext) throw new Error("refresh_token_unavailable");
  const now = new Date();
  if (row.token_expires_at && Date.parse(row.token_expires_at) > now.getTime() + 60_000) return false;
  if (row.refresh_lock_until && Date.parse(row.refresh_lock_until) > now.getTime()) return false;
  const lockUntil = new Date(now.getTime() + 30_000).toISOString();
  const { data: locked, error: lockError } = await PRIVATE.from("external_connections")
    .update({ refresh_lock_until: lockUntil }).eq("user_id", userId).eq("provider", p)
    .or("refresh_lock_until.is.null,refresh_lock_until.lt." + now.toISOString())
    .select("refresh_token_ciphertext").maybeSingle();
  if (lockError) throw new Error("refresh_lock_failed");
  if (!locked?.refresh_token_ciphertext) return false;
  try {
    const refresh = await unseal(locked.refresh_token_ciphertext);
    const endpoint = p === "twitch" ? "https://id.twitch.tv/oauth2/token" :
      p === "spotify" ? "https://accounts.spotify.com/api/token" : "https://oauth2.googleapis.com/token";
    const id = clientId(p);
    const secret = p === "twitch" ? Deno.env.get("TWITCH_CLIENT_SECRET")! :
      p === "spotify" ? Deno.env.get("SPOTIFY_CLIENT_SECRET")! : Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET")!;
    const fields: Record<string,string> = p === "spotify"
      ? { grant_type: "refresh_token", refresh_token: refresh }
      : { client_id: id, client_secret: secret, grant_type: "refresh_token", refresh_token: refresh };
    const headers: Record<string,string> = { "content-type": "application/x-www-form-urlencoded" };
    if (p === "spotify") headers.authorization = "Basic " + btoa(id + ":" + secret);
    const response = await fetch(endpoint, { method: "POST", headers, body: new URLSearchParams(fields), signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("provider_token_refresh_failed");
    const tokens = await response.json();
    if (!tokens.access_token) throw new Error("provider_token_missing");
    const update: Record<string, unknown> = {
      access_token_ciphertext: await seal(String(tokens.access_token)),
      token_expires_at: tokens.expires_in ? new Date(Date.now() + Number(tokens.expires_in) * 1000).toISOString() : null,
      refresh_lock_until: null,
      updated_at: new Date().toISOString(),
    };
    if (tokens.refresh_token) update.refresh_token_ciphertext = await seal(String(tokens.refresh_token));
    const saved = await PRIVATE.from("external_connections").update(update)
      .eq("user_id", userId).eq("provider", p).eq("refresh_lock_until", lockUntil).select("provider").maybeSingle();
    if (saved.error || !saved.data) throw new Error("provider_token_refresh_save_failed");
    return true;
  } catch (error) {
    await PRIVATE.from("external_connections").update({ refresh_lock_until: null })
      .eq("user_id", userId).eq("provider", p).eq("refresh_lock_until", lockUntil);
    throw error;
  }
}
async function revokeProviderTokens(p: Provider, row: { access_token_ciphertext?: string | null; refresh_token_ciphertext?: string | null }) {
  const encrypted = p === "twitch" ? row.access_token_ciphertext : row.refresh_token_ciphertext || row.access_token_ciphertext;
  if (!encrypted) return "not_applicable";
  if (p === "steam") return "not_applicable";
  if (p === "spotify") return "not_supported";
  try {
    const token = await unseal(encrypted);
    let response: Response;
    if (p === "twitch") {
      const body = new URLSearchParams({ client_id: Deno.env.get("TWITCH_CLIENT_ID")!, token });
      response = await fetch("https://id.twitch.tv/oauth2/revoke", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(8000) });
    } else {
      const body = new URLSearchParams({ token });
      response = await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(8000) });
    }
    return response.ok ? "revoked" : "failed";
  } catch {
    return "failed";
  }
}
async function userId(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const token = auth.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;
  const { data, error } = await ADMIN.auth.getUser(token);
  return error ? null : data.user?.id || null;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method === "GET") {
    if (new URL(req.url).pathname.endsWith("/callback")) return await callback(req);
    return fail("Rota não encontrada.", 404);
  }
  if (req.method !== "POST") return fail("Método não permitido.", 405);
  const uid = await userId(req);
  if (!uid) return fail("Sua sessão expirou. Entre novamente.", 401);
  let actionStage = "parse_request";
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === "start") {
      const p = provider(body.provider); if (!p) return fail("Integração inválida.");
      actionStage = "start:" + p;
      return await start(uid, p, req.headers.get("origin"));
    }
    if (body.action === "complete") {
      const ticket = typeof body.ticket === "string" ? body.ticket : "";
      return json(await completePendingConnection(uid, ticket));
    }
    if (body.action === "list") {
      await rewrapUserSecrets(uid);
      const { data, error } = await PRIVATE.from("external_connections")
        .select("provider,provider_user_id,display_name,avatar_url,profile_url,scopes,connected_at")
        .eq("user_id", uid).order("connected_at", { ascending: false });
      if (error) throw new Error("connection_list_failed");
      const connections = data || [];
      // Upgrade older Steam rows created before persona-name lookup was added.
      for (const item of connections) {
        if (item.provider !== "steam" || item.display_name !== "Steam " + item.provider_user_id) continue;
        const publicProfile = await steamPublicProfile(item.provider_user_id);
        if (publicProfile.name !== item.display_name) {
          const saved = await PRIVATE.from("external_connections").update({
            display_name: publicProfile.name, avatar_url: safeHttps(publicProfile.avatar),
            profile_url: publicProfile.url, updated_at: new Date().toISOString(),
          }).eq("user_id", uid).eq("provider", "steam");
          if (!saved.error) {
            item.display_name = publicProfile.name;
            item.avatar_url = safeHttps(publicProfile.avatar);
            item.profile_url = publicProfile.url;
          }
        }
      }
      return json({ connections });
    }
    if (body.action === "refresh") {
      const p = provider(body.provider); if (!p || p === "steam") return fail("Integração inválida.");
      return json({ refreshed: await refreshConnection(uid, p) });
    }
    if (body.action === "disconnect") {
      const p = provider(body.provider); if (!p) return fail("Integração inválida.");
      const { data: row, error: readError } = await PRIVATE.from("external_connections")
        .select("access_token_ciphertext,refresh_token_ciphertext").eq("user_id", uid).eq("provider", p).maybeSingle();
      if (readError) throw new Error("connection_read_failed");
      const remoteRevocation = row ? await revokeProviderTokens(p, row) : "not_applicable";
      const { error } = await PRIVATE.from("external_connections").delete().eq("user_id", uid).eq("provider", p);
      if (error) throw new Error("connection_delete_failed");
      return json({ disconnected: true, remote_revocation: remoteRevocation });
    }
    return fail("Ação inválida.");
  } catch (e) {
    // Diagnostic only: stage and sanitized error code; never log tokens, secrets, state, or user data.
    const errorCode = e instanceof Error ? e.message.slice(0, 100) : "unknown";
    console.error("[external-oauth] request failed", actionStage, errorCode);
    return fail("Não foi possível concluir a operação. Tente novamente.", 503);
  }
});
