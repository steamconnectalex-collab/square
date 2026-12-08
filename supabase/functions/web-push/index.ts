import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@4.0.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:contato@shiqi.com.br";
const allowedOrigins = new Set(
  (Deno.env.get("APP_ORIGINS") ?? "https://shiqi.com.br,https://www.shiqi.com.br,http://localhost:3000,http://127.0.0.1:3000")
    .split(",").map((value) => value.trim()).filter(Boolean),
);
const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

class HttpError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}
function corsHeaders(origin: string | null) {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "vary": "Origin",
  });
  if (origin && allowedOrigins.has(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-headers", "authorization, apikey, x-client-info, content-type");
    headers.set("access-control-allow-methods", "POST, OPTIONS");
  }
  return headers;
}
function respond(origin: string | null, data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders(origin) });
}
function configured() {
  return !!(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY && VAPID_SUBJECT);
}
function configureVapid() {
  if (!configured()) throw new HttpError(503, "web_push_not_configured");
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}
function safeEndpoint(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const allowed = host === "fcm.googleapis.com" ||
      host === "push.services.mozilla.com" || host.endsWith(".push.services.mozilla.com") ||
      host === "web.push.apple.com" || host === "notify.windows.com" || host.endsWith(".notify.windows.com");
    if (url.protocol !== "https:" || !allowed || url.username || url.password || url.port) return null;
    return url.toString();
  } catch { return null; }
}
function validKeys(keys: unknown) {
  if (!keys || typeof keys !== "object") return false;
  const value = keys as Record<string, unknown>;
  return typeof value.p256dh === "string" && value.p256dh.length >= 20 &&
    value.p256dh.length <= 256 && typeof value.auth === "string" &&
    value.auth.length >= 8 && value.auth.length <= 256;
}
function safePreview(content: string) {
  return content.replace(/\|\|[\s\S]*?\|\|/g, "[spoiler]")
    .replace(/https?:\/\/\S+/gi, "link")
    .replace(/\s+/g, " ").trim().slice(0, 220);
}
async function currentUser(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.toLowerCase().startsWith("bearer ")) throw new HttpError(401, "not_authenticated");
  const token = authorization.slice(7).trim();
  if (!token) throw new HttpError(401, "not_authenticated");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "invalid_session");
  return data.user;
}
async function saveSubscription(userId: string, subscription: Record<string, unknown>, userAgent: string | null) {
  const endpoint = safeEndpoint(subscription.endpoint);
  if (!endpoint || !validKeys(subscription.keys)) throw new HttpError(400, "invalid_subscription");
  let expiration: string | null = null;
  if (typeof subscription.expirationTime === "number" && Number.isFinite(subscription.expirationTime)) {
    expiration = new Date(subscription.expirationTime).toISOString();
  }
  const keys = subscription.keys as Record<string, string>;
  const { error } = await admin.from("web_push_subscriptions").upsert({
    user_id: userId,
    endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
    expiration_time: expiration,
    user_agent: userAgent?.slice(0, 512) ?? null,
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,endpoint" });
  if (error) throw new HttpError(500, "subscription_save_failed");
  return { saved: true };
}
async function removeSubscription(userId: string, endpointValue: unknown) {
  const endpoint = safeEndpoint(endpointValue);
  if (!endpoint) throw new HttpError(400, "invalid_endpoint");
  const { error } = await admin.from("web_push_subscriptions")
    .delete().eq("user_id", userId).eq("endpoint", endpoint);
  if (error) throw new HttpError(500, "subscription_remove_failed");
  return { removed: true };
}
async function dispatchMessage(userId: string, messageIdValue: unknown) {
  const messageId = Number(messageIdValue);
  if (!Number.isSafeInteger(messageId) || messageId <= 0) throw new HttpError(400, "invalid_message_id");
  const { data: targets, error: targetError } = await admin.rpc("web_push_message_targets", {
    p_message_id: messageId,
    p_author: userId,
  });
  if (targetError) throw new HttpError(500, "targets_unavailable");
  if (!Array.isArray(targets) || !targets.length) return { sent: 0, expired: 0, skipped: 0 };

  const recipientIds = [...new Set(targets.map((target: Record<string, unknown>) => String(target.recipient_id)))];
  const { data: profiles, error: profileError } = await admin.from("profiles")
    .select("id,settings")
    .in("id", recipientIds);
  if (profileError) throw new HttpError(500, "recipient_preferences_unavailable");
  const profileById = new Map((profiles ?? []).map((profile: Record<string, unknown>) => [String(profile.id), profile]));
  const { data: subscriptions, error: subscriptionError } = await admin.from("web_push_subscriptions")
    .select("id,user_id,endpoint,p256dh,auth")
    .in("user_id", recipientIds);
  if (subscriptionError) throw new HttpError(500, "subscriptions_unavailable");
  if (!Array.isArray(subscriptions) || !subscriptions.length) return { sent: 0, expired: 0, skipped: targets.length };
  configureVapid();

  let sent = 0, expired = 0, skipped = 0;
  for (const target of targets as Record<string, unknown>[]) {
    const id = String(target.recipient_id);
    const profile = profileById.get(id);
    const prefs = (profile?.settings && typeof profile.settings === "object" ? profile.settings : {}) as Record<string, unknown>;
    if (prefs.n_desktop !== true || (prefs.streamer === true && prefs.s_mute_notif !== false)) {
      skipped++;
      continue;
    }

    const isDm = target.is_dm === true;
    const isRequest = target.is_request === true;
    if (isDm && prefs.dm_scope === "none") { skipped++; continue; }
    if (!isDm) {
      const byServer = (prefs.server_notifications && typeof prefs.server_notifications === "object"
        ? prefs.server_notifications : {}) as Record<string, Record<string, unknown>>;
      const serverPref = byServer[String(target.server_id)] ?? {};
      const level = typeof serverPref.level === "string" ? serverPref.level : "mentions";
      const mention = target.mention === true || target.everyone === true || target.role_mention === true;
      if (level === "none" || (level === "mentions" && !mention)) { skipped++; continue; }
      if (serverPref.suppressEveryone !== false && target.everyone === true) { skipped++; continue; }
      if (serverPref.suppressRoles === true && target.role_mention === true) { skipped++; continue; }
    }

    const recipientSubscriptions = (subscriptions ?? []).filter((sub: Record<string, unknown>) => String(sub.user_id) === id);
    if (!recipientSubscriptions.length) { skipped++; continue; }

    // Claim once per message/recipient. Duplicate dispatches cannot re-notify.
    // Failed or abandoned claims can be retried after failure or a five-minute lease.
    const claimedAt = new Date().toISOString();
    const { error: claimError } = await admin.from("web_push_deliveries").insert({
      message_id: messageId, recipient_id: id, status: "pending", claimed_at: claimedAt,
    });
    if (claimError?.code === "23505") {
      const staleBefore = new Date(Date.now() - 5 * 60_000).toISOString();
      const { data: reclaimed, error: reclaimError } = await admin.from("web_push_deliveries")
        .update({ status: "pending", claimed_at: claimedAt, completed_at: null })
        .eq("message_id", messageId)
        .eq("recipient_id", id)
        .or(`status.eq.failed,and(status.eq.pending,claimed_at.lt.${staleBefore})`)
        .select("message_id")
        .maybeSingle();
      if (reclaimError) throw new HttpError(500, "delivery_claim_failed");
      if (!reclaimed) { skipped++; continue; }
    } else if (claimError) {
      throw new HttpError(500, "delivery_claim_failed");
    }

    const senderName = String(target.sender_name || "Alguém").slice(0, 80);
    const title = isRequest ? "Nova solicitação de mensagem" :
      isDm ? senderName :
      senderName + " em #" + String(target.channel_name || "canal").slice(0, 60);
    const body = isRequest || prefs.n_preview === false
      ? "Você tem uma nova mensagem na Shiqi."
      : safePreview(String(target.message_content || "")) || "Você recebeu uma nova mensagem.";
    const payload = JSON.stringify({
      title, body, icon: "/favicon.svg", badge: "/favicon.svg",
      url: "/app", tag: "shiqi-message-" + messageId, messageId,
    });

    const results = await Promise.allSettled(recipientSubscriptions.map((sub: Record<string, unknown>) =>
      webpush.sendNotification({
        endpoint: String(sub.endpoint),
        keys: { p256dh: String(sub.p256dh), auth: String(sub.auth) },
      }, payload, { TTL: 3600, urgency: "normal" })
    ));
    let recipientSent = 0;
    for (let index = 0; index < results.length; index++) {
      const result = results[index];
      if (result.status === "fulfilled") { sent++; recipientSent++; }
      else {
        const error = result.reason as { statusCode?: number };
        if (error?.statusCode === 404 || error?.statusCode === 410) {
          const expiredSubscription = recipientSubscriptions[index] as Record<string, unknown>;
          await admin.from("web_push_subscriptions").delete().eq("id", expiredSubscription.id);
          expired++;
        } else skipped++;
      }
    }
    const { error: deliveryUpdateError } = await admin.from("web_push_deliveries")
      .update({
        status: recipientSent > 0 ? "sent" : "failed",
        completed_at: new Date().toISOString(),
      })
      .eq("message_id", messageId)
      .eq("recipient_id", id)
      .eq("status", "pending");
    if (deliveryUpdateError) throw new HttpError(500, "delivery_status_update_failed");
  }
  return { sent, expired, skipped };
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (origin && !allowedOrigins.has(origin)) return respond(null, { error: "origin_not_allowed" }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (request.method !== "POST") return respond(origin, { error: "method_not_allowed" }, 405);
  try {
    const user = await currentUser(request);
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const action = body.action;
    if (action === "config") return respond(origin, { configured: configured(), publicKey: configured() ? VAPID_PUBLIC_KEY : null });
    if (action === "subscribe") {
      configureVapid();
      return respond(origin, await saveSubscription(user.id, body.subscription as Record<string, unknown>, request.headers.get("user-agent")));
    }
    if (action === "unsubscribe") return respond(origin, await removeSubscription(user.id, body.endpoint));
    if (action === "dispatch") return respond(origin, await dispatchMessage(user.id, body.message_id));
    throw new HttpError(400, "invalid_action");
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    const code = error instanceof HttpError ? error.code : "internal_error";
    if (status >= 500) console.error("web-push:", code, error instanceof Error ? error.message : "unknown");
    return respond(origin, { error: code }, status);
  }
});
