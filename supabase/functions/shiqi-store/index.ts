import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const MP_TOKEN = Deno.env.get("MERCADO_PAGO_ACCESS_TOKEN") ?? "";
const MP_WEBHOOK_SECRET = Deno.env.get("MERCADO_PAGO_WEBHOOK_SECRET") ?? "";
const SITE_URL = (Deno.env.get("SITE_URL") ?? "https://shiqi.com.br").replace(/\/+$/, "");
const RETURN_URL = (Deno.env.get("SHIQI_TURBO_RETURN_URL") ?? SUPABASE_URL.replace(/\/+$/, "") + "/functions/v1/shiqi-store/return").replace(/\/+$/, "");
const WEBHOOK_URL = SUPABASE_URL.replace(/\/+$/, "") + "/functions/v1/shiqi-store";
const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const enc = new TextEncoder();

class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const allowedOrigins = new Set([
  SITE_URL,
  "https://shiqi.com.br",
  "https://www.shiqi.com.br",
  "http://localhost:3100",
  "http://127.0.0.1:3100",
  ...(Deno.env.get("EXTRA_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
]);
function allowedOrigin(origin: string) {
  if (allowedOrigins.has(origin)) return origin;
  if (/^https:\/\/(?:square-chat|shiqi-parallel)-[a-z0-9-]+-steamconnectalex-9536\.vercel\.app$/.test(origin)) return origin;
  return SITE_URL;
}
function cors(req: Request) {
  return {
    "access-control-allow-origin": allowedOrigin(req.headers.get("origin") ?? ""),
    "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, x-signature, x-request-id",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-max-age": "86400",
    "vary": "origin",
  };
}
function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}
function requireMp() {
  if (!MP_TOKEN || !MP_WEBHOOK_SECRET) throw new HttpError(503, "payment_provider_unconfigured", "O pagamento ainda não está configurado no ambiente de testes.");
}
async function requireUser(req: Request) {
  const token = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) throw new HttpError(401, "unauthorized", "Entre na sua conta para continuar.");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "unauthorized", "Sua sessão expirou. Entre novamente.");
  return data.user;
}
async function mpRequest(path: string, init: RequestInit = {}) {
  requireMp();
  const headers = new Headers(init.headers);
  headers.set("authorization", "Bearer " + MP_TOKEN);
  headers.set("content-type", "application/json");
  const response = await fetch("https://api.mercadopago.com" + path, {
    ...init, headers, signal: AbortSignal.timeout(12_000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Mercado Pago API error", response.status, JSON.stringify(body).slice(0, 500));
    throw new HttpError(502, "payment_provider_error", "Não foi possível comunicar com o Mercado Pago.");
  }
  return body as Record<string, unknown>;
}
function validSku(sku: unknown): sku is string {
  return typeof sku === "string" && sku.length > 0 && sku.length <= 100 && /^[a-zA-Z0-9._-]+$/.test(sku);
}
function slotFor(item: Record<string, unknown>) {
  const type = String(item.item_type ?? "");
  const storeType = String((item.metadata as Record<string, unknown> | null)?.store_type ?? "");
  if (type === "profile_badge") return "profile_badge";
  if (type === "profile_effect") return "profile_effect";
  if (type === "theme") return "profile_theme";
  if (type === "sticker") return "avatar_decoration";
  if (type === "other" && storeType === "plate") return "nameplate";
  return null;
}

async function catalog() {
  const { data, error } = await admin.from("turbo_catalog_items")
    .select("sku,name,description,item_type,price_cents,currency,metadata")
    .eq("is_active", true).not("price_cents", "is", null).order("sku");
  if (error) throw error;
  return json({ ok: true, items: data ?? [] });
}
async function inventory(userId: string) {
  const [purchases, equipped] = await Promise.all([
    admin.from("turbo_purchases")
      .select("id,item_id,purchased_at,paid_amount_cents,currency,turbo_catalog_items(sku,name,item_type,metadata)")
      .eq("user_id", userId).is("revoked_at", null).order("purchased_at", { ascending: false }),
    admin.from("turbo_equipped_items")
      .select("slot,item_id,equipped_at,turbo_catalog_items(sku,name)")
      .eq("user_id", userId),
  ]);
  if (purchases.error) throw purchases.error;
  if (equipped.error) throw equipped.error;
  return json({ ok: true, items: purchases.data ?? [], equipped: equipped.data ?? [] });
}
async function equip(userId: string, body: Record<string, unknown>) {
  if (!validSku(body.sku)) throw new HttpError(400, "invalid_item", "Item inválido.");
  const { data: item, error: ie } = await admin.from("turbo_catalog_items")
    .select("id,sku,item_type,metadata").eq("sku", body.sku).maybeSingle();
  if (ie) throw ie;
  if (!item) throw new HttpError(404, "item_not_available", "Item não encontrado.");
  const { data: owned, error: oe } = await admin.from("turbo_purchases").select("id")
    .eq("user_id", userId).eq("item_id", item.id).is("revoked_at", null).maybeSingle();
  if (oe) throw oe;
  if (!owned) throw new HttpError(403, "item_not_owned", "Você ainda não possui este item.");
  const slot = slotFor(item);
  if (!slot) throw new HttpError(400, "item_not_equippable", "Este pacote não pode ser equipado diretamente.");
  const { error } = await admin.from("turbo_equipped_items")
    .upsert({ user_id: userId, item_id: item.id, slot }, { onConflict: "user_id,slot" });
  if (error) throw error;
  return json({ ok: true, sku: item.sku, slot });
}
async function unequip(userId: string, body: Record<string, unknown>) {
  const slot = String(body.slot ?? "");
  if (!["profile_badge", "profile_effect", "profile_theme", "avatar_decoration", "nameplate"].includes(slot)) {
    throw new HttpError(400, "invalid_equipment_slot", "Espaço de equipamento inválido.");
  }
  const { error } = await admin.from("turbo_equipped_items").delete().eq("user_id", userId).eq("slot", slot);
  if (error) throw error;
  return json({ ok: true, slot });
}
async function checkout(user: { id: string; email?: string | null }, body: Record<string, unknown>) {
  requireMp();
  if (!validSku(body.sku)) throw new HttpError(400, "invalid_item", "Item inválido.");
  const { data: item, error: ie } = await admin.from("turbo_catalog_items")
    .select("id,sku,name,description,price_cents,currency,is_active")
    .eq("sku", body.sku).eq("is_active", true).maybeSingle();
  if (ie) throw ie;
  if (!item) throw new HttpError(404, "item_not_available", "Este item não está mais disponível.");
  const price = Number(item.price_cents);
  const currency = String(item.currency ?? "BRL");
  if (!Number.isSafeInteger(price) || price <= 0) throw new HttpError(409, "item_price_not_configured", "O preço deste item ainda não foi configurado.");
  if (currency !== "BRL") throw new HttpError(409, "unsupported_item_currency", "Moeda não suportada.");
  if (!user.email || !user.email.includes("@")) throw new HttpError(400, "email_required", "Adicione um e-mail válido à sua conta.");
  const { data: owned, error: oe } = await admin.from("turbo_purchases").select("id")
    .eq("user_id", user.id).eq("item_id", item.id).is("revoked_at", null).maybeSingle();
  if (oe) throw oe;
  if (owned) throw new HttpError(409, "item_already_owned", "Você já possui este item.");
  const { data: pending, error: pe } = await admin.from("turbo_store_orders")
    .select("id,provider_preference_id,amount_cents,currency")
    .eq("user_id", user.id).eq("item_id", item.id).eq("status", "pending")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (pe) throw pe;
  if (pending) {
    if (!pending.provider_preference_id) throw new HttpError(409, "store_checkout_initializing", "Estamos preparando seu pagamento. Aguarde alguns segundos e tente novamente.");
    const preference = await mpRequest("/checkout/preferences/" + encodeURIComponent(pending.provider_preference_id));
    const url = typeof preference.init_point === "string" ? preference.init_point : "";
    if (!/^https:\/\/(?:www\.)?mercadopago\.com(?:\.br)?\//i.test(url)) {
      throw new HttpError(502, "existing_checkout_url_missing", "O link do pagamento anterior não está disponível.");
    }
    return json({ ok: true, checkout_url: url, order_id: pending.id, item_name: item.name, amount_cents: pending.amount_cents, currency: pending.currency, reused: true });
  }
  const { data: order, error: orderError } = await admin.from("turbo_store_orders").insert({
    user_id: user.id, item_id: item.id, sku: item.sku, status: "pending",
    provider: "mercadopago", amount_cents: price, currency,
  }).select("id").single();
  if (orderError) {
    if (orderError.code === "23505") throw new HttpError(409, "store_checkout_initializing", "Estamos preparando seu pagamento. Aguarde alguns segundos e tente novamente.");
    throw orderError;
  }
  let preference: Record<string, unknown>;
  try {
    preference = await mpRequest("/checkout/preferences", {
      method: "POST",
      body: JSON.stringify({
        items: [{
          id: item.sku, title: item.name,
          description: item.description || "Item digital Shiqi",
          quantity: 1, unit_price: price / 100, currency_id: currency,
        }],
        external_reference: order.id,
        payer: { email: user.email },
        back_urls: { success: RETURN_URL, pending: RETURN_URL, failure: RETURN_URL },
        auto_return: "approved",
        notification_url: WEBHOOK_URL + "/webhook",
        metadata: { kind: "shiqi_store_item", order_id: order.id, user_id: user.id },
      }),
    });
  } catch (e) {
    await admin.from("turbo_store_orders").update({ status: "canceled" }).eq("id", order.id);
    throw e;
  }
  const preferenceId = typeof preference.id === "string" ? preference.id : "";
  const url = typeof preference.init_point === "string" ? preference.init_point : "";
  if (!preferenceId || !/^https:\/\/(?:www\.)?mercadopago\.com(?:\.br)?\//i.test(url)) {
    await admin.from("turbo_store_orders").update({ status: "canceled" }).eq("id", order.id);
    throw new HttpError(502, "provider_missing_checkout_url", "O Mercado Pago não retornou um link de pagamento válido.");
  }
  const { error: linkError } = await admin.from("turbo_store_orders")
    .update({ provider_preference_id: preferenceId }).eq("id", order.id);
  if (linkError) {
    await admin.from("turbo_store_orders").update({ status: "canceled" }).eq("id", order.id);
    throw linkError;
  }
  return json({ ok: true, checkout_url: url, order_id: order.id, item_name: item.name, amount_cents: price, currency });
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function verifySignature(signature: string, requestId: string, dataId: string) {
  if (!MP_WEBHOOK_SECRET || !signature || !requestId || !dataId) return false;
  let ts = "", supplied = "";
  for (const part of signature.split(",")) {
    const [key, ...rest] = part.trim().split("=");
    const value = rest.join("=");
    if (key === "ts") ts = value;
    if (key === "v1") supplied = value;
  }
  if (!ts || !/^[a-f0-9]{64}$/i.test(supplied)) return false;
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  const key = await crypto.subtle.importKey("raw", enc.encode(MP_WEBHOOK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(manifest)));
  const expected = [...digest].map((x) => x.toString(16).padStart(2, "0")).join("");
  return safeEqual(expected, supplied.toLowerCase());
}
async function processPayment(paymentId: string) {
  if (!/^\d+$/.test(paymentId)) throw new HttpError(400, "invalid_payment_id", "Identificador de pagamento inválido.");
  const payment = await mpRequest("/v1/payments/" + paymentId);
  const orderId = String(payment.external_reference ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) return json({ ok: true, ignored: true });
  const { data: order, error: oe } = await admin.from("turbo_store_orders")
    .select("id,user_id,item_id,status,amount_cents,currency")
    .eq("id", orderId).eq("provider", "mercadopago").maybeSingle();
  if (oe) throw oe;
  if (!order) return json({ ok: true, ignored: true });
  const providerStatus = String(payment.status ?? "pending");
  const mapped = providerStatus === "approved" ? "approved"
    : ["rejected", "cancelled"].includes(providerStatus) ? "failed"
    : providerStatus === "refunded" ? "refunded"
    : providerStatus === "charged_back" ? "chargeback" : "pending";
  const amountCents = Math.round(Number(payment.transaction_amount ?? 0) * 100);
  const currency = String(payment.currency_id ?? "BRL");
  if (mapped === "approved" && (amountCents !== Number(order.amount_cents) || currency !== order.currency)) {
    throw new HttpError(409, "payment_amount_mismatch", "O valor confirmado pelo provedor não corresponde ao pedido.");
  }
  const providerPaymentId = String(payment.id ?? paymentId);
  const { data: paymentRow, error: paymentError } = await admin.from("turbo_payments").upsert({
    user_id: order.user_id, subscription_id: null, provider: "mercadopago",
    provider_event_id: "store-" + providerPaymentId, provider_payment_id: providerPaymentId,
    amount_cents: amountCents, currency, status: mapped, raw_event: payment,
    ...(mapped === "approved" && payment.date_approved ? { paid_at: payment.date_approved } : {}),
  }, { onConflict: "provider,provider_event_id" }).select("id").single();
  if (paymentError) throw paymentError;

  if (mapped === "approved") {
    const { data: existing, error: existingError } = await admin.from("turbo_purchases")
      .select("id,revoked_at").eq("user_id", order.user_id).eq("item_id", order.item_id).maybeSingle();
    if (existingError) throw existingError;
    if (existing) {
      if (existing.revoked_at) {
        const { error } = await admin.from("turbo_purchases").update({
          payment_id: paymentRow.id, paid_amount_cents: amountCents, currency,
          purchased_at: payment.date_approved ?? new Date().toISOString(), revoked_at: null,
        }).eq("id", existing.id);
        if (error) throw error;
      }
    } else {
      const { error } = await admin.from("turbo_purchases").insert({
        user_id: order.user_id, item_id: order.item_id, payment_id: paymentRow.id,
        paid_amount_cents: amountCents, currency,
      });
      if (error && error.code !== "23505") throw error;
    }
    const { error } = await admin.from("turbo_store_orders").update({
      status: "paid", provider_payment_id: providerPaymentId, payment_id: paymentRow.id,
    }).eq("id", order.id);
    if (error) throw error;
  } else if (mapped === "refunded" || mapped === "chargeback") {
    const revokedAt = String(payment.date_last_updated ?? payment.date_created ?? new Date().toISOString());
    const { error: revokeError } = await admin.from("turbo_purchases").update({ revoked_at: revokedAt })
      .eq("user_id", order.user_id).eq("item_id", order.item_id).eq("payment_id", paymentRow.id);
    if (revokeError) throw revokeError;
    const { error } = await admin.from("turbo_store_orders").update({ status: mapped, provider_payment_id: providerPaymentId, payment_id: paymentRow.id }).eq("id", order.id);
    if (error) throw error;
  } else if (mapped === "failed") {
    const { error } = await admin.from("turbo_store_orders").update({ status: "failed" }).eq("id", order.id);
    if (error) throw error;
  }
  return json({ ok: true });
}
async function webhook(req: Request, url: URL) {
  const type = url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "";
  const dataId = url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "";
  if (type !== "payment") return json({ ok: true, ignored: true });
  const signature = req.headers.get("x-signature") ?? "";
  const requestId = req.headers.get("x-request-id") ?? "";
  if (!await verifySignature(signature, requestId, dataId)) throw new HttpError(401, "invalid_webhook_signature", "Assinatura do webhook inválida.");
  return await processPayment(dataId);
}

Deno.serve(async (req: Request) => {
  const headers = cors(req);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  const url = new URL(req.url);
  const route = url.pathname.replace(/\/+$/, "").split("/").pop() ?? "";
  try {
    if (req.method === "GET" && route === "health") {
      return json({ ok: true, payment_provider_configured: !!MP_TOKEN, webhook_configured: !!MP_WEBHOOK_SECRET }, 200, headers);
    }
    if (req.method === "GET" && route === "return") {
      const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pagamento · Shiqi</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#111116;color:#f4f2fa;font:16px system-ui,sans-serif}.card{max-width:520px;margin:24px;padding:32px;border:1px solid #383541;border-radius:20px;background:#1b1921}h1{font-size:25px;margin:0 0 12px}p{line-height:1.6;color:#c7c2d1}</style><main class="card"><h1>Retorno do pagamento recebido</h1><p>O Mercado Pago está enviando a confirmação segura para a Shiqi. O item só entra no seu inventário depois que essa confirmação for validada.</p><p>Volte para a aba da Shiqi onde iniciou a compra e atualize a Loja para conferir seu inventário.</p></main></html>`;
      return new Response(html, { status: 200, headers: { ...headers, "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    }

    if (req.method === "POST" && route === "webhook") {
      return await webhook(req, url).then((r) => {
        const h = new Headers(r.headers); Object.entries(headers).forEach(([k, v]) => h.set(k, v));
        return new Response(r.body, { status: r.status, headers: h });
      });
    }
    const user = await requireUser(req);
    if (req.method === "GET" && route === "catalog") return await catalog().then((r) => {
      const h = new Headers(r.headers); Object.entries(headers).forEach(([k, v]) => h.set(k, v));
      return new Response(r.body, { status: r.status, headers: h });
    });
    if (req.method === "GET" && route === "inventory") return await inventory(user.id).then((r) => {
      const h = new Headers(r.headers); Object.entries(headers).forEach(([k, v]) => h.set(k, v));
      return new Response(r.body, { status: r.status, headers: h });
    });
    if (req.method !== "POST") throw new HttpError(405, "method_not_allowed", "Método não permitido.");
    const raw = await req.text();
    if (raw.length > 10_000) throw new HttpError(413, "too_large", "Requisição muito grande.");
    const body = raw ? JSON.parse(raw) as Record<string, unknown> : {};
    let response: Response;
    if (route === "checkout") response = await checkout(user, body);
    else if (route === "equip") response = await equip(user.id, body);
    else if (route === "unequip") response = await unequip(user.id, body);
    else throw new HttpError(404, "not_found", "Rota não encontrada.");
    const h = new Headers(response.headers); Object.entries(headers).forEach(([k, v]) => h.set(k, v));
    return new Response(response.body, { status: response.status, headers: h });
  } catch (e) {
    if (e instanceof HttpError) return json({ ok: false, error: e.code, message: e.message }, e.status, headers);
    console.error("shiqi-store error:", e instanceof Error ? e.message : String(e));
    return json({ ok: false, error: "server_error", message: "Não foi possível concluir a operação agora." }, 500, headers);
  }
});
