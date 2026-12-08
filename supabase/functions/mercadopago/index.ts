import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MP_TOKEN = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN_TEST") || "";
const MP_WEBHOOK_SECRET = Deno.env.get("MERCADOPAGO_WEBHOOK_SECRET_TEST") || "";
// No Sandbox, o pagador também precisa ser uma conta de teste do Mercado Pago.
const MP_TEST_PAYER_EMAIL = Deno.env.get("MERCADOPAGO_TEST_PAYER_EMAIL") || "";
const SITE_URL = (Deno.env.get("SITE_URL") || "https://shiqi.com.br").replace(/\/+$/, "");
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

type ShopItem = { id: string; title: string; item_type: string; amount: number };
const SHOP_COLLECTIONS = [
  { id: "neo", names: ["Sakura Néon", "Pulso Elétrico", "Garota do Metrô", "Robô Gentil", "Chuva Rosa", "Ciberlua"] },
  { id: "duelo", names: ["Máscara Escarlate", "Garra Dourada", "Capa Rubra", "Lâmina Gêmea", "Escudo Solar", "Herói Anônimo"] },
  { id: "noite", names: ["Lua Negra", "Teias de Sangue", "Corvos da Lua", "A Entidade", "Ganchos Rubros", "Névoa de Outono"] },
  { id: "festa", names: ["Oferenda", "Papel Picado", "Caveirinha", "Alebrije", "Pétalas Douradas", "Velas de Mel"] },
  { id: "inverno", names: ["Rei Abóbora", "Poção da Sally", "Guardião Fantasma", "Cão de Neve", "Lanterna Azul", "Coroa de Gelo"] },
  { id: "lofi", names: ["Vibrações de Plantas", "Chromawave", "Gato Aconchegante", "Oásis", "Chá da Tarde", "Vinil Sonolento"] },
] as const;
function buildShopCatalog(): Map<string, ShopItem> {
  const catalog = new Map<string, ShopItem>();
  SHOP_COLLECTIONS.forEach((collection, ci) => collection.names.forEach((name, i) => {
    if (i < 4) {
      const count = [3, 4, 3, 2][i];
      const amount = [4999, 7290, 4999, 4099][(i + ci) % 4];
      const id = collection.id + "-k" + i;
      catalog.set(id, { id, title: count + "x Pacote " + name, item_type: "pack", amount });
    }
    for (const [suffix, itemType, price] of [["d", "decor", 2899], ["e", "effect", 2899], ["f", "frame", 2899], ["p", "plate", 1900]] as const) {
      const id = collection.id + "-" + suffix + i;
      catalog.set(id, { id, title: name, item_type: itemType, amount: price });
    }
  }));
  return catalog;
}
const SHOP_CATALOG = buildShopCatalog();

async function createShopInventory(req: Request) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return reply({ error: "unauthorized" }, 401);
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
  const { data, error } = await userClient.auth.getUser(auth.slice(7));
  if (error || !data?.user?.id) return reply({ error: "unauthorized" }, 401);
  const { data: items, error: inventoryError } = await admin.from("shop_user_inventory").select("item_id,item_type").eq("user_id", data.user.id);
  if (inventoryError) throw inventoryError;
  return reply({ items: items || [] });
}

async function createShopGiftInbox(req: Request) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return reply({ error: "unauthorized" }, 401);
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false }, global: { headers: { Authorization: auth } },
  });
  const { data, error } = await userClient.auth.getUser(auth.slice(7));
  const userId = data?.user?.id;
  if (error || !userId) return reply({ error: "unauthorized" }, 401);

  // Só pedidos aprovados aparecem na caixa de presentes: o webhook já concedeu o item
  // ao destinatário e a função grant_shop_item mantém a entrega idempotente.
  const { data: orders, error: ordersError } = await admin.from("shop_orders")
    .select("id,item_id,item_type,item_title,user_id,approved_at,created_at")
    .eq("recipient_user_id", userId).eq("status", "approved")
    .order("approved_at", { ascending: false }).limit(100);
  if (ordersError) throw ordersError;

  const senderIds = [...new Set((orders || []).map((order) => order.user_id).filter(Boolean))];
  let senders = new Map<string, { username: string; display_name: string }>();
  if (senderIds.length) {
    const { data: profiles, error: profilesError } = await admin.from("profiles")
      .select("id,username,display_name").in("id", senderIds);
    if (profilesError) throw profilesError;
    senders = new Map((profiles || []).map((profile) => [profile.id, {
      username: String(profile.username || ""),
      display_name: String(profile.display_name || profile.username || "Usuário Shiqi"),
    }]));
  }

  return reply({
    gifts: (orders || []).map((order) => {
      const sender = senders.get(order.user_id) || { username: "", display_name: "Usuário Shiqi" };
      return {
        id: order.id, item_id: order.item_id, item_type: order.item_type,
        item_title: order.item_title, approved_at: order.approved_at,
        created_at: order.created_at, sender_username: sender.username,
        sender_display_name: sender.display_name,
      };
    }),
  });
}

async function createShopPurchase(req: Request, giftMode = false) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return reply({ error: "unauthorized" }, 401);
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false }, global: { headers: { Authorization: auth } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser(auth.slice(7));
  const user = userData?.user;
  if (userError || !user?.id || !user.email) return reply({ error: "unauthorized" }, 401);
  const body = await req.json().catch(() => ({}));
  const itemId = String(body?.item_id || "");
  const item = SHOP_CATALOG.get(itemId);
  if (!item) return reply({ error: "invalid_shop_item" }, 400);

  const { data: owned, error: ownedError } = await admin.from("shop_user_inventory")
    .select("id").eq("user_id", user.id).eq("item_id", item.id).maybeSingle();
  if (ownedError) throw ownedError;
  if (giftMode && !owned) return reply({ error: "gift_requires_ownership", message: "Você precisa adquirir este item antes de enviá-lo como presente." }, 409);
  if (!giftMode && owned) return reply({ error: "already_owned", message: "Você já possui este item. Use a opção de presentear outro usuário." }, 409);

  let recipientUserId: string | null = null;
  if (giftMode) {
    const username = String(body?.recipient_username || "").replace(/^@/, "").trim();
    if (!/^[A-Za-z0-9._]{3,20}$/.test(username)) return reply({ error: "invalid_recipient", message: "Informe o nome de usuário exato." }, 400);
    const { data: recipient, error: recipientError } = await admin.from("profiles").select("id").eq("username", username).is("deactivated_at", null).maybeSingle();
    if (recipientError) throw recipientError;
    if (!recipient?.id) return reply({ error: "recipient_not_found", message: "Não encontramos esse usuário." }, 404);
    if (recipient.id === user.id) return reply({ error: "cannot_gift_self", message: "Você não pode presentear a própria conta." }, 400);
    const { data: recipientOwns, error: recipientOwnsError } = await admin.from("shop_user_inventory").select("id").eq("user_id", recipient.id).eq("item_id", item.id).maybeSingle();
    if (recipientOwnsError) throw recipientOwnsError;
    if (recipientOwns) return reply({ error: "recipient_already_owns", message: "Esse usuário já possui este item." }, 409);
    recipientUserId = recipient.id;
  }

  const { data: pending, error: pendingError } = await admin.from("shop_orders")
    .select("id,checkout_url").eq("user_id", user.id).eq("item_id", item.id).eq("status", "pending").is("recipient_user_id", recipientUserId).maybeSingle();
  if (pendingError) throw pendingError;
  if (pending?.checkout_url) return reply({ checkout_url: pending.checkout_url, order_id: pending.id, reused: true });

  const { data: order, error: orderError } = await admin.from("shop_orders").insert({
    user_id: user.id, recipient_user_id: recipientUserId, item_id: item.id, item_type: item.item_type, item_title: item.title,
    amount_cents: item.amount, currency: "BRL", status: "pending",
  }).select("id").single();
  if (orderError?.code === "23505") {
    const { data: racedOrder, error: racedError } = await admin.from("shop_orders")
      .select("id,checkout_url").eq("user_id", user.id).eq("item_id", item.id).eq("status", "pending").is("recipient_user_id", recipientUserId).maybeSingle();
    if (racedError) throw racedError;
    if (racedOrder?.checkout_url) return reply({ checkout_url: racedOrder.checkout_url, order_id: racedOrder.id, reused: true });
    return reply({ error: "item_order_pending", message: "Já existe um pedido pendente deste item para essa conta. Aguarde a conclusão antes de tentar novamente." }, 409);
  }
  if (orderError) throw orderError;

  try {
    const result = await mp("/checkout/preferences", {
      method: "POST",
      body: JSON.stringify({
        external_reference: String(order.id),
        metadata: { shiqi_order_id: String(order.id), shiqi_user_id: user.id, shiqi_item_id: item.id },
        items: [{ id: item.id, title: item.title, quantity: 1, currency_id: "BRL", unit_price: item.amount / 100 }],
        back_urls: {
          success: SITE_URL + "/loja?purchase=success",
          pending: SITE_URL + "/loja?purchase=pending",
          failure: SITE_URL + "/loja?purchase=failure",
        },
        auto_return: "approved",
        notification_url: SUPABASE_URL + "/functions/v1/mercadopago/webhook",
      }),
    });
    // Checkout de itens permanece estritamente em sandbox; nunca use init_point live como fallback.
    const checkoutUrl = result?.sandbox_init_point;
    if (!result?.id || typeof checkoutUrl !== "string" ||
        !/^https:\/\/([a-z0-9-]+\.)*mercadopago\.(com\.br|com)(\/|$)/i.test(checkoutUrl)) {
      throw new Error("Mercado Pago não retornou um link de checkout válido.");
    }
    const { error: updateError } = await admin.from("shop_orders").update({
      provider_preference_id: String(result.id), checkout_url: checkoutUrl, updated_at: new Date().toISOString(),
    }).eq("id", order.id);
    if (updateError) throw updateError;
    return reply({ checkout_url: checkoutUrl, order_id: order.id });
  } catch (error) {
    await admin.from("shop_orders").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", order.id);
    throw error;
  }
}

async function processShopPayment(req: Request, resourceId: string, payload: Record<string, unknown>) {
  const payment = await mp("/v1/payments/" + encodeURIComponent(resourceId));
  const orderId = String(payment.external_reference || payment.metadata?.shiqi_order_id || "");
  if (!orderId) throw new Error("Pagamento sem referência de pedido Shiqi.");
  const { data: order, error: orderError } = await admin.from("shop_orders")
    .select("*").eq("id", orderId).maybeSingle();
  if (orderError || !order) throw orderError || new Error("Pedido da loja não localizado.");
  if (String(payment.external_reference || "") !== String(order.id)) throw new Error("Referência do pedido não confere.");
  if (String(payment.metadata?.shiqi_user_id || "") && String(payment.metadata.shiqi_user_id) !== String(order.user_id)) {
    throw new Error("Titular do pagamento não confere.");
  }
  if (String(payment.metadata?.shiqi_item_id || "") && String(payment.metadata.shiqi_item_id) !== String(order.item_id)) {
    throw new Error("Item do pagamento não confere.");
  }
  const amount = Math.round(Number(payment.transaction_amount || 0) * 100);
  const currency = String(payment.currency_id || "");
  const providerStatus = String(payment.status || "unknown");
  const status = providerStatus === "approved" ? "approved"
    : providerStatus === "rejected" ? "rejected"
    : providerStatus === "cancelled" ? "cancelled"
    : providerStatus === "refunded" ? "refunded"
    : providerStatus === "charged_back" ? "charged_back"
    : "pending";
  if (payload?.live_mode === true || payment.live_mode === true) throw new Error("Pagamento live rejeitado pelo endpoint de testes.");
  if (amount !== Number(order.amount_cents) || currency !== "BRL") throw new Error("Valor ou moeda do pagamento não confere.");
  if (status === "approved") {
    const paymentId = String(payment.id || resourceId);
    const { data: granted, error: grantError } = await admin.rpc("grant_shop_item", {
      p_user_id: order.recipient_user_id || order.user_id, p_item_id: order.item_id, p_item_type: order.item_type,
      p_source: "purchase", p_source_ref: String(order.id),
    });
    if (grantError) throw grantError;
    if (granted !== true) {
      // A conta destinatária adquiriu o item por outra via enquanto o checkout estava pendente.
      // Não cobramos por uma entrega duplicada: solicitamos reembolso integral com chave idempotente.
      const refund = await mp("/v1/payments/" + encodeURIComponent(paymentId) + "/refunds", {
        method: "POST",
        headers: { "X-Idempotency-Key": String(order.id) },
        body: JSON.stringify({}),
      });
      if (String(refund.payment_id || "") !== paymentId || String(refund.status || "") !== "approved") {
        throw new Error("Reembolso automático ainda não foi confirmado pelo Mercado Pago.");
      }
      const { error: refundUpdateError } = await admin.from("shop_orders").update({
        status: "refunded", provider_status: "refunded", provider_payment_id: paymentId,
        provider_refund_id: String(refund.id || ""), updated_at: new Date().toISOString(),
      }).eq("id", order.id);
      if (refundUpdateError) throw refundUpdateError;
      return "refunded";
    }
  }
  if (status === "refunded" || status === "charged_back") {
    const { error: revokeError } = await admin.rpc("revoke_shop_item", {
      p_user_id: order.recipient_user_id || order.user_id, p_item_id: order.item_id, p_source_ref: String(order.id),
    });
    if (revokeError) throw revokeError;
  }
  const { error: updateError } = await admin.from("shop_orders").update({
    status, provider_status: providerStatus, provider_payment_id: String(payment.id || resourceId),
    approved_at: status === "approved" ? (payment.date_approved || new Date().toISOString()) : null,
    updated_at: new Date().toISOString(),
  }).eq("id", order.id);
  if (updateError) throw updateError;
  return status;
}

const plans = {
  turbo_basic: { month: 8.90, year: 89.90, label: "Turbo Basic" },
  turbo: { month: 24.99, year: 249.99, label: "Turbo" },
} as const;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const cors = { "access-control-allow-origin": "https://shiqi.com.br", "access-control-allow-headers": "authorization, apikey, content-type, x-request-id, x-signature", "access-control-allow-methods": "POST, OPTIONS" };
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "content-type": "application/json", "cache-control": "no-store" } });
const enc = new TextEncoder();
const hex = (b: Uint8Array) => [...b].map(v => v.toString(16).padStart(2, "0")).join("");
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function validSignature(req: Request, dataId: string) {
  const signature = req.headers.get("x-signature") || "";
  const requestId = req.headers.get("x-request-id") || "";
  const parts = Object.fromEntries(signature.split(",").map(p => p.trim().split("=", 2) as [string,string]));
  if (!parts.ts || !parts.v1 || !requestId || !dataId || !MP_WEBHOOK_SECRET) return false;
  // O Mercado Pago pode enviar ts em segundos ou milissegundos, conforme o produto.
  // Normalizamos apenas para comparar a janela; o manifesto HMAC mantém o ts original.
  const timestamp = Number(parts.ts);
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) return false;
  const timestampMs = timestamp < 1_000_000_000_000 ? timestamp * 1000 : timestamp;
  if (!Number.isSafeInteger(timestampMs) || Math.abs(Date.now() - timestampMs) > 300_000) return false;
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${parts.ts};`;
  const key = await crypto.subtle.importKey("raw", enc.encode(MP_WEBHOOK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(manifest))));
  return safeEqual(digest, parts.v1.toLowerCase());
}
async function mp(path: string, init: RequestInit = {}) {
  if (!MP_TOKEN) throw new Error("MERCADOPAGO_ACCESS_TOKEN_TEST ausente");
  const r = await fetch("https://api.mercadopago.com" + path, {
    ...init, headers: { authorization: "Bearer " + MP_TOKEN, "content-type": "application/json", ...(init.headers || {}) },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Mercado Pago API " + r.status + ": " + JSON.stringify(body).slice(0, 500));
  return body;
}
async function createSubscription(req: Request) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return reply({ error: "unauthorized" }, 401);
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false }, global: { headers: { Authorization: auth } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser(auth.slice(7));
  const user = userData?.user;
  if (userError || !user?.id || !user.email) return reply({ error: "unauthorized" }, 401);
  const body = await req.json().catch(() => ({}));
  const planCode = body?.plan_code as keyof typeof plans;
  const period = body?.billing_period as "month" | "year";
  if (!planCode || !Object.prototype.hasOwnProperty.call(plans, planCode) || !["month", "year"].includes(period)) return reply({ error: "invalid_plan" }, 400);
  const { data: existingSubscriptions, error: existingError } = await admin.from("billing_subscriptions")
    .select("id").eq("user_id", user.id).in("status", ["pending", "authorized", "paused"]).limit(1);
  if (existingError) throw existingError;
  if (existingSubscriptions?.length) return reply({ error: "subscription_exists", message: "Você já tem uma assinatura pendente ou ativa. Gerencie essa assinatura antes de iniciar outra." }, 409);
  let testPayerEmail = MP_TEST_PAYER_EMAIL;
  if (!testPayerEmail) {
    const { data: savedBuyer, error: savedBuyerError } = await admin.from("billing_test_accounts")
      .select("email").eq("provider", "mercadopago").maybeSingle();
    if (savedBuyerError) throw savedBuyerError;
    testPayerEmail = String(savedBuyer?.email || "");
    if (!testPayerEmail) {
      // Cria automaticamente um comprador Sandbox brasileiro. A senha retornada pelo MP nunca é persistida.
      const createdBuyer = await mp("/users/test", {
        method: "POST",
        body: JSON.stringify({ site_id: "MLB", description: "Shiqi Sandbox Buyer" }),
      });
      const generatedEmail = String(createdBuyer?.email || "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(generatedEmail)) {
        throw new Error("Mercado Pago não retornou um e-mail válido para o comprador Sandbox.");
      }
      const { data: storedBuyer, error: storeBuyerError } = await admin.from("billing_test_accounts")
        .insert({ provider: "mercadopago", provider_user_id: String(createdBuyer.id || ""), email: generatedEmail })
        .select("email").single();
      if (storeBuyerError?.code === "23505") {
        const { data: racedBuyer, error: racedBuyerError } = await admin.from("billing_test_accounts")
          .select("email").eq("provider", "mercadopago").single();
        if (racedBuyerError) throw racedBuyerError;
        testPayerEmail = String(racedBuyer.email);
      } else if (storeBuyerError) throw storeBuyerError;
      else testPayerEmail = String(storedBuyer.email);
    }
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testPayerEmail)) {
    throw new Error("E-mail do comprador Sandbox inválido.");
  }
  const plan = plans[planCode];
  const amount = plan[period];
  const externalReference = `shiqi:${user.id}:${planCode}:${period}:${crypto.randomUUID()}`;
  const result = await mp("/preapproval", {
    method: "POST",
    body: JSON.stringify({
      reason: `Assinatura Shiqi ${plan.label}`,
      external_reference: externalReference,
      payer_email: testPayerEmail,
      // Checkout sem meio de pagamento pré-associado: o usuário conclui a autorização no MP.
      status: "pending",
      auto_recurring: { frequency: period === "month" ? 1 : 12, frequency_type: "months", transaction_amount: amount, currency_id: "BRL" },
      back_url: SITE_URL + "/app?billing=return",
    }),
  });
  // A API de preapproval retorna init_point mesmo usando credenciais de teste.
  // O token usado acima é exclusivamente MERCADOPAGO_ACCESS_TOKEN_TEST; não há fallback live.
  const checkoutUrl = result?.init_point;
  let parsedCheckoutUrl: URL | null = null;
  try {
    if (typeof checkoutUrl === "string") parsedCheckoutUrl = new URL(checkoutUrl);
  } catch {
    // A validação abaixo recusa qualquer endereço que não possa ser analisado.
  }
  const checkoutHostAllowed = !!parsedCheckoutUrl &&
    /^(?:[a-z0-9-]+\.)*mercadopago\.(?:com\.br|com)$/i.test(parsedCheckoutUrl.hostname);
  if (!result?.id || !parsedCheckoutUrl || parsedCheckoutUrl.protocol !== "https:" ||
      parsedCheckoutUrl.username !== "" || parsedCheckoutUrl.password !== "" || parsedCheckoutUrl.port !== "" ||
      !checkoutHostAllowed || parsedCheckoutUrl.pathname !== "/subscriptions/checkout" ||
      parsedCheckoutUrl.searchParams.get("preapproval_id") !== String(result.id)) {
    throw new Error("Mercado Pago não retornou um link de assinatura válido.");
  }
  const validatedCheckoutUrl = parsedCheckoutUrl.toString();
  const { error: dbError } = await admin.from("billing_subscriptions").insert({
    user_id: user.id, provider_preapproval_id: String(result.id), external_reference: externalReference,
    plan_code: planCode, billing_period: period, amount, currency: "BRL",
    status: result.status === "authorized" ? "authorized" : "pending", checkout_url: validatedCheckoutUrl,
    next_payment_date: result.next_payment_date || null,
  });
  if (dbError) throw dbError;
  return reply({ checkout_url: validatedCheckoutUrl, status: result.status || "pending" });
}
async function handleWebhook(req: Request) {
  if (!MP_WEBHOOK_SECRET || !MP_TOKEN) return reply({ error: "webhook_not_configured" }, 503);
  const url = new URL(req.url);
  const payload = await req.json().catch(() => ({}));
  const type = String(payload?.type || payload?.topic || url.searchParams.get("type") || "");
  // O data.id da query string é o identificador usado no manifesto HMAC oficial.
  const resourceId = String(url.searchParams.get("data.id") || "");
  if (!resourceId || !await validSignature(req, resourceId)) return reply({ error: "invalid_signature" }, 401);
  if (!["subscription_preapproval", "subscription_authorized_payment", "payment"].includes(type)) return reply({ received: true, ignored: true });
  // Esta versão usa credenciais TEST; nunca aceite notificações de produção aqui.
  if (payload?.live_mode === true) return reply({ received: true, ignored: true, reason: "test_endpoint" }, 202);
  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();
  // O ID da notificação distingue atualizações legítimas do mesmo recurso e deduplica retries.
  const eventKey = String(payload?.id || (type + ":" + resourceId + ":" + requestId));
  // Registra somente a primeira cópia; uma repetição nunca sobrescreve o payload original.
  const { error: inboxError } = await admin.from("billing_webhook_events").upsert({
    event_key: eventKey, event_type: type, resource_id: resourceId, payload,
  }, { onConflict: "event_key", ignoreDuplicates: true });
  if (inboxError) throw inboxError;
  // Claim atômico no Postgres: apenas uma execução obtém a lease por vez.
  // Uma execução interrompida pode ser retomada após 120s.
  const { data: claimed, error: claimError } = await admin.rpc("claim_billing_webhook_event", {
    p_event_key: eventKey, p_lease_seconds: 120,
  });
  if (claimError) throw claimError;
  if (claimed !== true) {
    const { data: existing, error: existingError } = await admin.from("billing_webhook_events")
      .select("processed_at").eq("event_key", eventKey).maybeSingle();
    if (existingError) throw existingError;
    if (existing?.processed_at) return reply({ received: true, duplicate: true }, 200);
    // Não confirme uma entrega ainda em processamento: se o worker atual cair,
    // o Mercado Pago precisa reenviar a notificação para recuperar a lease expirada.
    return new Response(JSON.stringify({ received: false, in_progress: true, retry_after_seconds: 120 }), {
      status: 503,
      headers: { ...cors, "content-type": "application/json", "cache-control": "no-store", "retry-after": "120" },
    });
  }
  let keepPending = false;
  try {
    if (type === "payment") {
      const paymentStatus = await processShopPayment(req, resourceId, payload);
      keepPending = !["approved", "rejected", "cancelled", "refunded", "charged_back"].includes(paymentStatus);
    } else if (type === "subscription_preapproval") {
      const sub = await mp("/preapproval/" + encodeURIComponent(resourceId));
      const normalizedStatus = ["authorized","paused","cancelled","canceled","pending","expired","rejected"].includes(String(sub.status))
        ? String(sub.status) : "pending";
      const { data: localSub, error: localLookupError } = await admin.from("billing_subscriptions")
        .select("user_id").eq("provider_preapproval_id", String(sub.id)).maybeSingle();
      if (localLookupError) throw localLookupError;
      // O MP pode notificar antes de o INSERT local terminar; responder erro força retry.
      if (!localSub?.user_id) throw new Error("Assinatura ainda não registrada localmente; aguarde nova tentativa do webhook.");
      const { error } = await admin.from("billing_subscriptions").update({
        status: normalizedStatus,
        next_payment_date: sub.next_payment_date || null, updated_at: new Date().toISOString(),
      }).eq("provider_preapproval_id", String(sub.id));
      if (error) throw error;
      if (localSub.user_id && ["cancelled", "canceled", "expired", "rejected"].includes(normalizedStatus)) {
        const { data: otherActive, error: otherError } = await admin.from("billing_subscriptions")
          .select("plan_code").eq("user_id", localSub.user_id).eq("status", "authorized")
          .neq("provider_preapproval_id", String(sub.id)).limit(1);
        if (otherError) throw otherError;
        const nextPlan = otherActive?.[0]?.plan_code || "free";
        const { error: profileError } = await admin.from("profiles").update({ plan: nextPlan }).eq("id", localSub.user_id);
        if (profileError) throw profileError;
      }
    } else {
      const payment = await mp("/authorized_payments/" + encodeURIComponent(resourceId));
      const preapprovalId = String(payment.preapproval_id || payment.preapproval?.id || "");
      if (!preapprovalId) throw new Error("Pagamento sem referência de assinatura.");
      const { data: sub, error: subError } = await admin.from("billing_subscriptions")
        .select("*").eq("provider_preapproval_id", preapprovalId).maybeSingle();
      if (subError || !sub) throw subError || new Error("Assinatura não localizada.");
      const amount = Number(payment.transaction_amount ?? payment.amount ?? 0);
      const currency = String(payment.currency_id || "BRL");
      const finalPaymentStatus = String(payment.payment?.status || payment.status || "unknown");
      const invoiceId = String(payment.id || resourceId);
      const transactionId = payment.payment?.id ? String(payment.payment.id) : null;
      const approved = finalPaymentStatus === "approved" && amount === Number(sub.amount) && currency === "BRL";
      keepPending = !["approved", "rejected", "cancelled", "refunded", "charged_back"].includes(finalPaymentStatus);
      const { error: payError } = await admin.from("billing_payments").upsert({
        subscription_id: sub.id, user_id: sub.user_id, provider_invoice_id: invoiceId, provider_transaction_id: transactionId,
        status: finalPaymentStatus, amount, currency,
        approved_at: approved ? (payment.payment?.date_approved || payment.date_approved || new Date().toISOString()) : null,
      }, { onConflict: "provider_invoice_id" });
      if (payError) throw payError;
      if (approved) {
        const planValue = sub.plan_code === "turbo" ? "turbo" : "turbo_basic";
        const { error: profileError } = await admin.from("profiles").update({ plan: planValue }).eq("id", sub.user_id);
        if (profileError) throw profileError;
        const { error: subUpdateError } = await admin.from("billing_subscriptions").update({
          status: "authorized", updated_at: new Date().toISOString(),
        }).eq("id", sub.id);
        if (subUpdateError) throw subUpdateError;
      }
    }
    if (!keepPending) {
      const { error: doneError } = await admin.from("billing_webhook_events").update({
        processed_at: new Date().toISOString(), processing_started_at: null, last_error: null,
      }).eq("event_key", eventKey);
      if (doneError) throw doneError;
    } else {
      // Estado ainda transitório no provedor: libera a lease para uma próxima notificação/retry.
      const { error: releaseError } = await admin.from("billing_webhook_events")
        .update({ processing_started_at: null }).eq("event_key", eventKey);
      if (releaseError) throw releaseError;
    }
    return reply({ received: true });
  } catch (error) {
    const message = String(error);
    // O simulador oficial do Mercado Pago usa IDs fictícios (ex.: 123456).
    // Um 404 definitivo do recurso não deve gerar retry infinito nem 500.
    // A assinatura já foi validada e o evento fica auditado como encerrado sem efeito financeiro.
    if (message.includes("Mercado Pago API 404:")) {
      const { error: ignoredError } = await admin.from("billing_webhook_events").update({
        processed_at: new Date().toISOString(), processing_started_at: null,
        last_error: "ignored: Mercado Pago returned HTTP 404; no payment or entitlement was applied.",
      }).eq("event_key", eventKey);
      if (ignoredError) throw ignoredError;
      return reply({ received: true, ignored: true, reason: "resource_not_found" }, 200);
    }
    await admin.from("billing_webhook_events").update({
      last_error: message.slice(0, 1000), processing_started_at: null,
    }).eq("event_key", eventKey);
    throw error;
  }
}

async function requireAdmin(req: Request) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return { error: reply({ error: "unauthorized" }, 401) };
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false }, global: { headers: { Authorization: auth } },
  });
  const { data, error } = await client.auth.getUser(auth.slice(7));
  const user = data?.user;
  if (error || !user?.id) return { error: reply({ error: "unauthorized" }, 401) };
  // Exclusividade por identidade imutável: somente a conta principal do proprietário.
  // O e-mail é conferido junto ao UUID para impedir acesso por qualquer outra conta.
  if (user.id !== "47245b03-dec0-4777-9051-5f691eefe55a" ||
      (user.email || "").toLowerCase() !== "alexsnowthh22@gmail.com") {
    return { error: reply({ error: "forbidden", message: "Acesso administrativo exclusivo do proprietário." }, 403) };
  }
  return { user };
}
async function adminSignupOrigins(req: Request) {
  const access = await requireAdmin(req);
  if (access.error) return access.error;
  const { data, error } = await admin.from("signup_origin_rollups")
    .select("country_code,region_name,signup_count,updated_at")
    .order("signup_count", { ascending: false })
    .limit(1000);
  if (error) throw error;
  const origins = data || [];
  return reply({
    origins,
    total_signups: origins.reduce((sum: number, row: any) => sum + Number(row.signup_count || 0), 0),
  }, 200);
}
async function adminRefundDashboard(req: Request) {
  const access = await requireAdmin(req);
  if (access.error) return access.error;
  const { data: all, error } = await admin.from("subscription_refund_requests").select("*")
    .order("requested_at", { ascending: false }).limit(250);
  if (error) throw error;
  const requests = all || [];
  const userIds = [...new Set(requests.map((r: any) => r.user_id))];
  const subIds = [...new Set(requests.map((r: any) => r.subscription_id))];
  const [profilesResult, subscriptionsResult, paymentsResult, eventsResult, historyResult] = await Promise.all([
    userIds.length ? admin.from("profiles").select("id,username,display_name,created_at").in("id", userIds) : Promise.resolve({ data: [], error: null }),
    subIds.length ? admin.from("billing_subscriptions").select("id,created_at,status,next_payment_date,plan_code,billing_period,amount").in("id", subIds) : Promise.resolve({ data: [], error: null }),
    userIds.length ? admin.from("billing_payments").select("id,user_id,subscription_id,status,amount,approved_at,created_at").in("user_id", userIds) : Promise.resolve({ data: [], error: null }),
    requests.length ? admin.from("subscription_refund_review_events").select("request_id,event_type,reason,details,created_at,actor_user_id").in("request_id", requests.map((r: any) => r.id)).order("created_at", { ascending: true }) : Promise.resolve({ data: [], error: null }),
    userIds.length ? admin.from("subscription_refund_requests").select("id,user_id,status,amount,requested_at,reason,decision_reason").in("user_id", userIds).order("requested_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
  ]);
  for (const result of [profilesResult, subscriptionsResult, paymentsResult, eventsResult, historyResult]) if (result.error) throw result.error;
  const profiles = new Map((profilesResult.data || []).map((x: any) => [x.id, x]));
  const subscriptions = new Map((subscriptionsResult.data || []).map((x: any) => [x.id, x]));
  const payments = paymentsResult.data || [];
  const historyByUser = new Map<string, any[]>();
  for (const row of (historyResult.data || [])) {
    const list = historyByUser.get(row.user_id) || [];
    list.push(row); historyByUser.set(row.user_id, list);
  }
  const eventsByRequest = new Map<string, any[]>();
  for (const event of (eventsResult.data || [])) {
    const list = eventsByRequest.get(event.request_id) || [];
    list.push(event); eventsByRequest.set(event.request_id, list);
  }
  const result = requests.map((row: any) => {
    const history = historyByUser.get(row.user_id) || [];
    const userPayments = payments.filter((p: any) => p.user_id === row.user_id);
    const approvedPayments = userPayments.filter((p: any) => ["approved", "refunded"].includes(p.status));
    const sub = subscriptions.get(row.subscription_id) || {};
    const profile: any = profiles.get(row.user_id) || {};
    return {
      ...row, username: profile.username || null, display_name: profile.display_name || null,
      account_created_at: profile.created_at || null, subscription_created_at: sub.created_at || null,
      user_request_count: history.length, prior_request_count: history.filter((h: any) => h.id !== row.id).length,
      prior_approved_count: history.filter((h: any) => h.id !== row.id && ["approved","processing","refunded"].includes(h.status)).length,
      prior_denied_count: history.filter((h: any) => h.id !== row.id && h.status === "denied").length,
      approved_payment_count: approvedPayments.length,
      approved_payment_total: approvedPayments.reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0),
      payment_history: userPayments.map((p: any) => ({
        id: p.id, status: p.status, amount: p.amount, approved_at: p.approved_at, created_at: p.created_at,
      })).sort((a: any, b: any) => Date.parse(b.approved_at || b.created_at || "") - Date.parse(a.approved_at || a.created_at || "")),
      history: history.filter((h: any) => h.id !== row.id).map((h: any) => ({
        id: h.id, status: h.status, amount: h.amount, requested_at: h.requested_at,
        reason: h.reason, decision_reason: h.decision_reason,
      })),
      audit_events: (eventsByRequest.get(row.id) || []).map((event: any) => ({
        event_type: event.event_type, reason: event.reason, created_at: event.created_at,
        actor_user_id: event.actor_user_id, details: event.details || {},
      })),
    };
  });
  return reply({ requests: result, generated_at: new Date().toISOString() });
}
async function adminRefundDecide(req: Request) {
  const access = await requireAdmin(req);
  if (access.error) return access.error;
  const body = await req.json().catch(() => ({}));
  const requestId = String(body?.request_id || "");
  const decision = String(body?.decision || "");
  const reason = String(body?.decision_reason || "").trim();
  if (!requestId || !["approved","denied"].includes(decision) || (decision === "denied" && reason.length < 5)) {
    return reply({ error: "invalid_decision", message: "Decisão inválida ou motivo da negativa ausente." }, 400);
  }
  const { data, error } = await admin.rpc("admin_decide_subscription_refund", {
    p_request_id: requestId, p_admin_user_id: access.user.id,
    p_decision: decision, p_reason: reason || null,
  });
  if (error) {
    const code = String(error.message || "");
    if (code.includes("request_not_pending")) return reply({ error: "request_not_pending", message: "A solicitação já foi analisada ou não existe." }, 409);
    throw error;
  }
  return reply({ request: data?.[0] || null, message: "Decisão registrada na trilha de auditoria. O processamento financeiro permanece separado desta etapa." });
}

async function createRefundRequest(req: Request) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return reply({ error: "unauthorized" }, 401);
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false }, global: { headers: { Authorization: auth } },
  });
  const { data, error } = await client.auth.getUser(auth.slice(7));
  const user = data?.user;
  if (error || !user?.id) return reply({ error: "unauthorized" }, 401);
  const body = await req.json().catch(() => ({}));
  const reason = String(body?.reason || "").trim();
  if (reason.length < 5 || reason.length > 2000) return reply({ error: "invalid_reason", message: "Explique o motivo em pelo menos 5 caracteres." }, 400);

  const { data: subscription, error: subscriptionError } = await admin.from("billing_subscriptions")
    .select("id,user_id,plan_code,billing_period,amount,status,created_at")
    .eq("user_id", user.id).eq("plan_code", "turbo").eq("status", "authorized")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (subscriptionError) throw subscriptionError;
  if (!subscription) return reply({ error: "subscription_not_found", message: "Não encontramos uma assinatura Turbo ativa para esta conta." }, 404);

  const { data: payment, error: paymentError } = await admin.from("billing_payments")
    .select("id,amount,currency,status,approved_at,created_at,provider_invoice_id")
    .eq("subscription_id", subscription.id).eq("user_id", user.id).eq("status", "approved")
    .order("approved_at", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
  if (paymentError) throw paymentError;
  if (!payment) return reply({ error: "approved_payment_not_found", message: "Ainda não há pagamento aprovado vinculado a essa assinatura." }, 409);

  const referenceDate = Date.parse(payment.approved_at || payment.created_at || subscription.created_at);
  const elapsedSincePayment = Date.now() - referenceDate;
  const legalWindow = Number.isFinite(referenceDate) && elapsedSincePayment >= 0 && elapsedSincePayment <= 7 * 24 * 60 * 60 * 1000;
  // Classificação informativa para o administrador; não cria fila nem fluxo decisório separado.
  const requestType = legalWindow ? "legal_withdrawal" : "commercial";
  const { data: created, error: createError } = await admin.rpc("create_subscription_refund_request", {
    p_user_id: user.id, p_subscription_id: subscription.id, p_payment_id: payment.id,
    p_request_type: requestType, p_reason: reason,
  });
  if (createError) {
    if (createError.code === "23505") return reply({ error: "refund_request_exists", message: "Já existe uma solicitação em análise para esta assinatura." }, 409);
    if (String(createError.message || "").includes("eligible_payment_not_found")) return reply({ error: "payment_not_eligible", message: "O pagamento selecionado não está elegível para análise." }, 409);
    throw createError;
  }
  const request = Array.isArray(created) ? created[0] : created;
  return reply({ ok: true, request, message: "Sua solicitação foi enviada ao administrador do Shiqi. O prazo administrativo estimado é de até 48 horas." });
}

async function adminRefundProcess(req: Request) {
  const access = await requireAdmin(req);
  if (access.error) return access.error;
  const body = await req.json().catch(() => ({}));
  const requestId = String(body?.request_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) return reply({ error: "invalid_request", message: "Solicitação inválida." }, 400);

  const { data: request, error: requestError } = await admin.from("subscription_refund_requests")
    .select("*").eq("id", requestId).maybeSingle();
  if (requestError) throw requestError;
  if (!request) return reply({ error: "request_not_found" }, 404);
  if (request.status === "refunded") return reply({ ok: true, already_refunded: true, refund_id: request.provider_refund_id });
  if (!["approved", "failed", "processing"].includes(request.status)) {
    return reply({ error: "request_not_approved", message: "A solicitação precisa estar aprovada antes do processamento financeiro." }, 409);
  }

  const { data: payment, error: paymentError } = await admin.from("billing_payments")
    .select("id,user_id,subscription_id,provider_invoice_id,status,amount,currency")
    .eq("id", request.payment_id).eq("user_id", request.user_id).eq("subscription_id", request.subscription_id).maybeSingle();
  if (paymentError) throw paymentError;
  if (!payment || !["approved", "refunded"].includes(payment.status) || payment.currency !== "BRL" ||
      Number(payment.amount) !== Number(request.amount) || !/^\d+$/.test(String(payment.provider_invoice_id || ""))) {
    return reply({ error: "payment_validation_failed", message: "Não foi possível validar o pagamento original para reembolso." }, 409);
  }

  const paymentId = String(payment.provider_invoice_id);
  const providerPayment = await mp("/v1/payments/" + encodeURIComponent(paymentId));
  if (String(providerPayment.id || "") !== paymentId || !["approved", "refunded"].includes(String(providerPayment.status || "")) ||
      String(providerPayment.currency_id || "") !== "BRL" ||
      Number(providerPayment.transaction_amount) !== Number(request.amount)) {
    return reply({ error: "provider_payment_mismatch", message: "O Mercado Pago não confirmou o pagamento original com os mesmos dados e valor." }, 409);
  }

  await admin.from("subscription_refund_requests").update({
    status: "processing", updated_at: new Date().toISOString(),
  }).eq("id", request.id).in("status", ["approved", "failed", "processing"]);
  await admin.from("subscription_refund_review_events").insert({
    request_id: request.id, actor_user_id: access.user.id, event_type: "processing",
    reason: "Processamento financeiro iniciado no Mercado Pago.",
    details: { payment_id: paymentId },
  });

  let refund: any;
  try {
    refund = await mp("/v1/payments/" + encodeURIComponent(paymentId) + "/refunds", {
      method: "POST",
      headers: { "X-Idempotency-Key": "shiqi-subscription-refund-" + request.id },
      body: JSON.stringify({}),
    });
  } catch (error) {
    await admin.from("subscription_refund_requests").update({
      status: "failed", provider_refund_status: "error", updated_at: new Date().toISOString(),
    }).eq("id", request.id);
    await admin.from("subscription_refund_review_events").insert({
      request_id: request.id, actor_user_id: access.user.id, event_type: "failed",
      reason: "Falha ao solicitar o reembolso no Mercado Pago.",
      details: { error: String(error).slice(0, 500), payment_id: paymentId },
    });
    throw error;
  }

  const refundStatus = String(refund.status || "pending");
  const finalStatus = refundStatus === "approved" ? "refunded" : "processing";
  const refundId = refund.id == null ? null : String(refund.id);

  if (finalStatus === "refunded") {
    const { data: subscription, error: subscriptionError } = await admin.from("billing_subscriptions")
      .select("id,provider_preapproval_id").eq("id", request.subscription_id).maybeSingle();
    if (subscriptionError) throw subscriptionError;
    let providerSubscriptionCancelled = false;
    if (subscription?.provider_preapproval_id) {
      try {
        const cancelled = await mp("/preapproval/" + encodeURIComponent(subscription.provider_preapproval_id), {
          method: "PUT", body: JSON.stringify({ status: "cancelled" }),
        });
        providerSubscriptionCancelled = ["cancelled", "canceled"].includes(String(cancelled.status || "").toLowerCase());
        if (!providerSubscriptionCancelled) throw new Error("Mercado Pago não confirmou o cancelamento da assinatura.");
      } catch (cancelError) {
        await admin.from("subscription_refund_review_events").insert({
          request_id: request.id, actor_user_id: access.user.id, event_type: "note",
          reason: "Reembolso confirmado; cancelamento da renovação requer conferência.",
          details: { subscription_cancel_error: String(cancelError).slice(0, 500) },
        });
      }
    } else {
      await admin.from("subscription_refund_review_events").insert({
        request_id: request.id, actor_user_id: access.user.id, event_type: "note",
        reason: "Reembolso confirmado; assinatura sem identificador de cancelamento do provedor.",
        details: {},
      });
    }
    if (providerSubscriptionCancelled) {
      await admin.from("billing_subscriptions").update({
        status: "cancelled", updated_at: new Date().toISOString(),
      }).eq("id", request.subscription_id);
      await admin.from("profiles").update({ plan: "free" }).eq("id", request.user_id);
    }
    await admin.from("billing_payments").update({ status: "refunded" }).eq("id", request.payment_id);
  }

  const { error: updateError } = await admin.from("subscription_refund_requests").update({
    status: finalStatus, provider_refund_id: refundId, provider_refund_status: refundStatus,
    updated_at: new Date().toISOString(),
  }).eq("id", request.id);
  if (updateError) throw updateError;
  await admin.from("subscription_refund_review_events").insert({
    request_id: request.id, actor_user_id: access.user.id,
    event_type: finalStatus === "refunded" ? "refunded" : "processing",
    reason: "Resposta do Mercado Pago: " + refundStatus,
    details: { provider_refund_id: refundId, provider_status: refundStatus, payment_id: paymentId },
  });
  return reply({ ok: true, status: finalStatus, refund_id: refundId, provider_status: refundStatus });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  let shopRequest = false;
  try {
    const url = new URL(req.url);
    if (url.pathname.endsWith("/webhook")) return await handleWebhook(req);
    const body = await req.clone().json().catch(() => ({}));
    if (body?.action === "admin_refund_dashboard") return await adminRefundDashboard(req);
    if (body?.action === "admin_signup_origins") return await adminSignupOrigins(req);
    if (body?.action === "admin_refund_decide") return await adminRefundDecide(req);
    if (body?.action === "admin_refund_process") return await adminRefundProcess(req);
    if (body?.action === "refund_request_create") return await createRefundRequest(req);
    shopRequest = ["shop_purchase", "shop_gift_purchase", "shop_inventory", "shop_gift_inbox"].includes(body?.action);
    if (body?.action === "shop_inventory") return await createShopInventory(req);
    if (body?.action === "shop_gift_inbox") return await createShopGiftInbox(req);
    if (body?.action === "shop_gift_purchase") return await createShopPurchase(req, true);
    if (body?.action === "shop_purchase") return await createShopPurchase(req);
    return await createSubscription(req);
  } catch (error) {
    console.error("mercadopago:", error instanceof Error ? error.message : error);
    return reply({
      error: shopRequest ? "shop_purchase_unavailable" : "billing_unavailable",
      message: shopRequest ? "Não foi possível concluir a operação da loja. Tente novamente." : "Não foi possível iniciar a assinatura. Tente novamente.",
    }, 500);
  }
});
