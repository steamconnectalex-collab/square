const fs = require("node:fs");
const assert = require("node:assert/strict");

const fn = fs.readFileSync("supabase/functions/mercadopago/index.ts", "utf8");
const authFn = fs.readFileSync("supabase/functions/auth/index.ts", "utf8");
const signupOriginSql = fs.readFileSync("supabase/migrations/20261203150000_signup_origin_analytics.sql", "utf8");
const sql = fs.readFileSync("supabase/migrations/20261201090000_mercadopago_billing.sql", "utf8");
const settings = fs.readFileSync("site/settings-pages.js", "utf8");
const shop = fs.readFileSync("site/loja.js", "utf8");
const shopCss = fs.readFileSync("site/loja.css", "utf8");
const smoke = fs.readFileSync("tests/smoke.js", "utf8");
const app = fs.readFileSync("site/app.js", "utf8");
const profile = fs.readFileSync("site/perfil.js", "utf8");
const inventorySql = fs.readFileSync("supabase/migrations/20261201120000_shop_inventory_equipment.sql", "utf8");
const giftingSql = fs.readFileSync("supabase/migrations/20261201140000_shop_gifting.sql", "utf8");
const refundSql = fs.readFileSync("supabase/migrations/20261201150000_shop_refunds.sql", "utf8");
const deliverySql = fs.readFileSync("supabase/migrations/20261201160000_shop_delivery_conflicts.sql", "utf8");
const shopOrdersSql = fs.readFileSync("supabase/migrations/20261201130000_shop_orders.sql", "utf8");
const refundReviewSql = fs.readFileSync("supabase/migrations/20261201170000_subscription_refund_review.sql", "utf8");
const adminPage = fs.readFileSync("site/admin-refunds.js", "utf8");
const adminHtml = app;

const checks = [
  ["catálogo de compra no backend reproduz IDs e preços da loja", /buildShopCatalog\(\)/.test(fn) && /amount: price/.test(fn) && /collection\.id \+ "-k" \+ i/.test(fn)],
  ["preços e quantidades dos pacotes coincidem com o catálogo visual", /const p = \[4999, 7290, 4999, 4099\]\[\(i \+ ci\) % 4\]/.test(shop) && /const amount = \[4999, 7290, 4999, 4099\]\[\(i \+ ci\) % 4\]/.test(fn) && /const k = \[3, 4, 3, 2\]\[i\]/.test(shop) && /const count = \[3, 4, 3, 2\]\[i\]/.test(fn)],
  ["checkout individual usa preço do servidor e preferência Checkout Pro", /body\?\.action === "shop_purchase"/.test(fn) && /api\.mercadopago\.com/.test(fn) && /amount \/ 100/.test(fn) && /checkout\/preferences/.test(fn)],
  ["pagamento da loja só concede inventário após aprovação confirmada", /payment\.status/.test(fn) && /status === "approved"/.test(fn) && /grant_shop_item/.test(fn) && /transaction_amount/.test(fn)],
  ["webhook de pagamentos da loja valida HMAC e consulta API de pagamentos", /"payment"/.test(fn) && /validSignature\(req, resourceId\)/.test(fn) && /\/v1\/payments\//.test(fn)],
  ["pedidos individuais têm RLS e leitura limitada ao proprietário", /create table if not exists public\.shop_orders/.test(fs.readFileSync("supabase/migrations/20261201130000_shop_orders.sql", "utf8")) && /user_id = \(select auth\.uid\(\)\)/.test(fs.readFileSync("supabase/migrations/20261201130000_shop_orders.sql", "utf8"))],
  ["loja oferece checkout para itens com preço monetário", /data-lj="buy"/.test(shop) && /action: "shop_purchase"/.test(shop)],
  ["inventário identifica itens já adquiridos e remove opção de recompra", /shop_inventory/.test(shop) && /shopInventory\.has\(it\.id\)/.test(shop) && /Você já adquiriu este item/.test(shop)],
  ["inventário é isolado por usuário e respostas antigas não contaminam outra sessão", /shopInventoryUser !== currentUser/.test(shop) && /uid\(\) === requestedUser/.test(shop) && /shopInventory = new Set\(\)/.test(shop)],
  ["usuário proprietário só vê opção de presentear no lugar de comprar", /data-lj="giftform"/.test(shop) && /data-lj="sendgift"/.test(shop) && /action: "shop_gift_purchase"/.test(shop)],
  ["backend bloqueia recompra e exige propriedade para presentear", /if \(!giftMode && owned\) return reply\(\{ error: "already_owned"/.test(fn) && /if \(giftMode && !owned\)/.test(fn)],
  ["presente valida usuário exato, não permite auto-presente ou duplicidade", /eq\("username", username\)/.test(fn) && /cannot_gift_self/.test(fn) && /recipient_already_owns/.test(fn)],
  ["checkout pendente é separado por destinatário do presente", /is\("recipient_user_id", recipientUserId\)/.test(fn) && /shop_orders_one_pending_per_item_recipient_idx/.test(fs.readFileSync("supabase/migrations/20261201140000_shop_gifting.sql", "utf8"))],
  ["não permite múltiplos pedidos pendentes para a mesma conta/item", /coalesce\(recipient_user_id, user_id\), item_id/.test(fs.readFileSync("supabase/migrations/20261201140000_shop_gifting.sql", "utf8")) && /item_order_pending/.test(fn)],
  ["webhook concede presente ao destinatário após pagamento aprovado", /p_user_id: order\.recipient_user_id \|\| order\.user_id/.test(fn)],
  ["reembolso e chargeback revogam apenas o item concedido pelo pedido correspondente", /status === "refunded" \|\| status === "charged_back"/.test(fn) && /revoke_shop_item/.test(fn) && /p_source_ref: String\(order\.id\)/.test(fn) && /source_ref = p_source_ref/.test(refundSql)],
  ["função de revogação é exclusiva de service_role", /revoke all on function public\.revoke_shop_item\(uuid, text, text\) from public, anon, authenticated/.test(refundSql) && /grant execute on function public\.revoke_shop_item\(uuid, text, text\) to service_role/.test(refundSql)],
  ["checkout de itens exige link sandbox e não faz fallback para produção", /const checkoutUrl = result\?\.sandbox_init_point;/.test(fn.slice(fn.indexOf("async function createShopPurchase"), fn.indexOf("async function processShopPayment"))) && !/sandbox_init_point \|\| result\?\.init_point/.test(fn.slice(fn.indexOf("async function createShopPurchase"), fn.indexOf("async function processShopPayment")))],
  ["checkout de assinatura exige link sandbox e nunca usa link live como fallback", /const checkoutUrl = result\?\.sandbox_init_point;/.test(fn.slice(fn.indexOf("async function createSubscription"), fn.indexOf("async function handleWebhook"))) && !/sandbox_init_point \|\| result\?\.init_point/.test(fn.slice(fn.indexOf("async function createSubscription"), fn.indexOf("async function handleWebhook")))],
  ["pedidos pendentes concorrentes são limitados por usuário e item", /shop_orders_one_pending_per_item_idx/.test(shopOrdersSql) && /orderError\?\.code === "23505"/.test(fn)],
  ["retorno do checkout não presume aprovação sem webhook", /Estamos confirmando o pagamento/.test(shop) && /Seu pagamento está em processamento/.test(shop)],
  ["erro de checkout mantém tipo da operação sem reler corpo consumido", /let shopRequest = false;/.test(fn) && /shopRequest = \["shop_purchase", "shop_gift_purchase", "shop_inventory"\]\.includes\(body\?\.action\);/.test(fn) && !/const requestBody = await req\.clone\(\)/.test(fn)],
  ["preços oficiais Turbo Basic e Turbo", /turbo_basic:\s*\{\s*month:\s*8\.90,\s*year:\s*89\.90/.test(fn)],
  ["perfil carrega o código do plano a partir de profiles", /profile_updated_at,plan&id=in\.\(/.test(app)],
  ["plano carregado é propagado para o estado autenticado", /w\.plan = w\.me\.plan \|\| 'free'/.test(app) && /plan: \(p && p\.plan\) \|\| 'free'/.test(app)],
  ["preços oficiais Turbo", /turbo:\s*\{\s*month:\s*24\.99,\s*year:\s*249\.99/.test(fn)],
  ["configurações direcionam para a página de planos Turbo", /SET\.acts\.turbo = \(\) => \{ SET\.close\(\); const go = api\(\)\.go; if \(go\) go\('plus'\)/.test(settings)],
  ["página de configurações usa os preços anuais aprovados", /R\$ 89,90\/ano/.test(settings) && /R\$ 249,99\/ano/.test(settings)],
  ["opção de presentear não inicia uma cobrança", /SET\.acts\.gift = \(\) => toast/.test(settings)],
  ["loja não mantém o rótulo antigo da insígnia", !/Insígnia de perfil Plus/.test(shop) && /Insígnia de perfil Turbo/.test(shop)],
  ["smoke test cobre o caminho das Configurações até o checkout Turbo", /Configurações Turbo encaminham para os planos com checkout integrado/.test(smoke)],
  ["checkout exige token de usuário validado", /auth\.getUser\(auth\.slice\(7\)\)/.test(fn)],
  ["planos são validados no backend", /hasOwnProperty\.call\(plans, planCode\)/.test(fn)],
  ["webhook valida assinatura HMAC", /crypto\.subtle\.sign\("HMAC"/.test(fn) && /validSignature\(req, resourceId\)/.test(fn)],
  ["webhook só confirma duplicatas concluídas e pede retry enquanto outra execução mantém a lease", /if \(existing\?\.processed_at\) return reply\(\{ received: true, duplicate: true \}, 200\)/.test(fn) && /status: 503/.test(fn) && /"retry-after": "120"/.test(fn)],
  ["endpoint de teste rejeita evento live", /payload\?\.live_mode === true/.test(fn)],
  ["webhook recebe notificações no endpoint dedicado", /url\.pathname\.endsWith\("\/webhook"\)/.test(fn)],
  ["checkout pendente é solicitado explicitamente", /status:\s*"pending"/.test(fn)],
  ["webhook aceita ts em segundos ou milissegundos e rejeita assinatura fora da janela de cinco minutos", fn.includes("const timestampMs = timestamp < 1_000_000_000_000 ? timestamp * 1000 : timestamp") && fn.includes("Math.abs(Date.now() - timestampMs) > 300_000")],
  ["HMAC usa o data.id da query string oficial", /url\.searchParams\.get\("data\.id"\)/.test(fn)],
  ["webhook permite retry se a assinatura ainda não foi gravada", /if \(!localSub\?\.user_id\) throw new Error/.test(fn)],
  ["pausar assinatura não revoga imediatamente o plano", /\["cancelled", "canceled", "expired", "rejected"\]\.includes\(normalizedStatus\)/.test(fn)],
  ["domínio do checkout é validado no backend", /Mercado Pago não retornou um link de assinatura válido/.test(fn)],
  ["plano só é concedido após pagamento aprovado e valor/moeda conferidos", /finalPaymentStatus === "approved" && amount === Number\(sub\.amount\) && currency === "BRL"/.test(fn)],
  ["tabelas de cobrança têm RLS habilitado", (sql.match(/enable row level security/gi) || []).length === 3],
  ["anon e authenticated não recebem acesso às tabelas de cobrança", (sql.match(/revoke all on public\.billing_/g) || []).length === 3],
  ["migração restringe os códigos de plano", /plan_code in \('turbo_basic','turbo'\)/.test(sql)],
  ["integração não usa credenciais de produção", !/MERCADOPAGO_ACCESS_TOKEN(?!_TEST)|MERCADOPAGO_WEBHOOK_SECRET(?!_TEST)/.test(fn)],
  ["inventário permanente por usuário", /create table if not exists public\.shop_user_inventory/.test(inventorySql) && /unique \(user_id, item_id\)/.test(inventorySql)],
  ["equipamento só referencia item pertencente ao usuário", /foreign key \(user_id, item_id\)[\s\S]*references public\.shop_user_inventory/.test(inventorySql) && /shop_item_not_owned/.test(inventorySql)],
  ["usuários não podem conceder itens a si mesmos", /revoke all on public\.shop_user_inventory from anon, authenticated/.test(inventorySql) && /grant execute on function public\.grant_shop_item[\s\S]*to service_role/.test(inventorySql)],
  ["concessão privilegiada valida claim service_role sem auth.role depreciado", /current_setting\('request\.jwt\.claim\.role', true\)/.test(inventorySql) && !/auth\.role\(\)/.test(inventorySql)],
  ["consulta de inventário é restrita à sessão autenticada", /where i\.user_id = \(select auth\.uid\(\)\)/.test(inventorySql) && /grant execute on function public\.get_my_shop_inventory\(\) to authenticated/.test(inventorySql)],
  ["editor carrega inventário persistente via RPC", /get_my_shop_inventory/.test(profile) && /loadInventory\(\)\.then/.test(profile)],
  ["equipar item chama RPC de propriedade validada", /equip_shop_item/.test(profile) && /inventoryHas\(itemId, kind\)/.test(profile)],
  ["remover equipamento não remove propriedade do item", /unequip_shop_item/.test(profile) && /delete from public\.shop_profile_equipment/.test(inventorySql)],
  ["itens comprados não exigem assinatura para equipar", /Item adquirido\. Você pode equipá-lo permanentemente, sem assinatura\./.test(profile) && !/plan\(\).*equip_shop_item/.test(profile)],
  ["concessão idempotente diferencia o mesmo pedido de posse anterior", /return v_source = 'purchase' and v_source_ref is not distinct from p_source_ref/.test(deliverySql) && /purchase_source_ref_required/.test(deliverySql)],
  ["conflito de entrega dispara reembolso integral idempotente", /granted !== true/.test(fn) && /X-Idempotency-Key/.test(fn) && /provider_refund_id/.test(fn) && /refund\.status/.test(fn)],
  ["painel antifraude permite somente o UUID e e-mail do proprietário", fn.includes("47245b03-dec0-4777-9051-5f691eefe55a") && fn.includes("alexsnowthh22@gmail.com") && fn.includes("Acesso administrativo exclusivo do proprietário")],
  ["todas as rotas administrativas exigem verificação do proprietário", fn.includes("async function adminRefundDashboard") && fn.includes("async function adminRefundDecide") && fn.includes("async function adminRefundProcess") && fn.includes("requireAdmin(req)")],
  ["painel administrativo usa Edge Function Mercado Pago e trata 401/403", adminPage.includes("/functions/v1/mercadopago") && adminPage.includes("status===401") && adminPage.includes("status===403")],
  ["interface administrativa permanece oculta até autorização do backend", adminHtml.includes('id="admin-shell" class="admin-shell" hidden') && adminPage.includes("$(" + "'admin-shell'" + ").hidden=false")],
  ["solicitação de reembolso é criada somente para assinatura Turbo ativa", fn.includes('eq("plan_code", "turbo")') && fn.includes('eq("status", "authorized")') && fn.includes("refund_request_create")],
  ["janela legal é classificada apenas como informação para o administrador", fn.includes("7 * 24 * 60 * 60 * 1000") && fn.includes("legal_withdrawal") && fn.includes("commercial") && fn.includes("Classificação informativa para o administrador")],
  ["não existe opção de fila jurídica separada nem bloqueio de decisão administrativa", !settings.includes("refund-legal") && !settings.includes("legal_withdrawal:") && !fn.includes("legal_withdrawal_requires_separate_legal_review") && !refundReviewSql.includes("legal_withdrawal_requires_separate_legal_review")],
  ["pedidos classificados na janela legal continuam passando pela decisão administrativa", refundReviewSql.includes("admin_decide_subscription_refund") && refundReviewSql.includes("p_decision") && !refundReviewSql.includes("current_request.request_type = 'legal_withdrawal'")],
  ["administrador pode aprovar ou negar pedidos classificados na janela legal", /id="approve"/.test(adminPage) && /id="deny"/.test(adminPage) && !adminPage.includes("não pode ser negado por esta rotina administrativa")],
  ["solicitação e evento inicial são gravados na mesma transação", refundReviewSql.includes("create_subscription_refund_request") && refundReviewSql.includes("'created'")],
  ["tabelas antifraude não são acessíveis por anon ou authenticated", refundReviewSql.includes("enable row level security") && refundReviewSql.includes("revoke all on public.subscription_refund_requests from anon, authenticated") && refundReviewSql.includes("revoke all on public.subscription_refund_review_events from anon, authenticated")],
  ["processamento financeiro exige aprovação, confere valor e usa idempotência", fn.includes("request_not_approved") && fn.includes("providerPayment.status") && fn.includes("shiqi-subscription-refund-")],
  ["usuário pode solicitar análise na área de assinaturas Turbo", settings.includes("refund-request-send") && settings.includes("refund_request_create") && settings.includes("plan() === 'turbo'")],
  ["painel antifraude consulta eventos de auditoria somente das solicitações exibidas", fn.includes(".in(\"request_id\", requests.map((r: any) => r.id))") && !fn.includes(".order(\"created_at\", { ascending: true }).limit(1000)")],
  ["painel disponibiliza histórico cronológico dos pagamentos para análise", fn.includes("payment_history: userPayments.map") && adminPage.includes("Histórico de pagamentos") && adminPage.includes("approved_at||p.created_at")],
  ["painel destaca solicitações com prazo administrativo excedido", adminPage.includes("Prazo excedido") && adminPage.includes("Date.parse(x.review_deadline_at)<Date.now()")],
  ["painel identifica recorrência e tipo de solicitação sem criar fila alternativa", adminPage.includes("Solicitações anteriores") && adminPage.includes("Dentro de 7 dias do pagamento") && !adminPage.includes("fila jurídica")],
  ["painel comunica que todas as decisões cabem exclusivamente ao administrador", adminPage.includes("Toda solicitação é decidida exclusivamente pelo administrador")],
  ["interface administrativa abre em modal dentro do app autenticado", adminHtml.includes("adminModalHTML") && adminHtml.includes('data-act="admin-open"') && adminHtml.includes('aria-modal="true"')],
  ["scripts administrativos são carregados somente junto da aplicação principal", fs.readFileSync("site/index.html", "utf8").includes("/admin-refunds.js") && fs.readFileSync("site/index.html", "utf8").includes("/admin-refunds.css")],
  ["rota independente da administração foi removida e endereços antigos retornam ao app", !fs.existsSync("site/admin-refunds.html") && fs.readFileSync("vercel.json", "utf8").includes('"/admin-refunds"') && fs.readFileSync("vercel.json", "utf8").includes('"/analytics"')],
  ["administração usa painel escuro Shiqi e modal horizontal amplo", fs.readFileSync("site/admin-refunds.css", "utf8").includes("#08090d") && fs.readFileSync("site/admin-refunds.css", "utf8").includes("min(98vw,1840px)") && fs.readFileSync("site/admin-refunds.css", "utf8").includes("Plus Jakarta Sans")],
  ["painel administrativo possui abas de visão geral, antifraude e origem", adminHtml.includes('data-admin-tab="overview"') && adminHtml.includes('data-admin-tab="antifraud"') && adminHtml.includes('data-admin-tab="origins"')],
  ["origem dos cadastros usa país e região opcionais informados pelo usuário", adminHtml.includes("País de cadastro") && app.includes("signup_country: r.country") && app.includes("signup_region: r.region") && authFn.includes("signupCountry") && authFn.includes("signupRegion")],
  ["origem é agregada em contadores sem persistir IP ou identificador de usuário", signupOriginSql.includes("signup_origin_rollups") && signupOriginSql.includes("signup_count") && signupOriginSql.includes("private.signup_origin_pending") && signupOriginSql.includes("delete from private.signup_origin_pending") && !signupOriginSql.toLowerCase().includes("inet")],
  ["tabela agregada de origem está protegida por RLS e sem acesso de anon/authenticated", signupOriginSql.includes("enable row level security") && signupOriginSql.includes("revoke all on table public.signup_origin_rollups from public, anon, authenticated")],
  ["endpoint de origem exige a mesma validação administrativa exclusiva", fn.includes("async function adminSignupOrigins") && fn.includes("const access = await requireAdmin(req)") && fn.includes('body?.action === "admin_signup_origins"')],
  ["mapa consulta apenas o resumo agregado e não carrega perfis individuais", adminPage.includes("call('admin_signup_origins')") && adminPage.includes("signup_count") && !adminPage.includes("profiles?select=id,signup_country") && adminPage.includes("const CENTROIDS=") && adminPage.includes("const WORLD_PATH=") && adminPage.includes("CENTROIDS[c.code]") && adminPage.includes("WORLD_PATH") ]

  ["Marvel Rivals usa o banner recortado da referência enviada", shop.includes("R$ 58,13") && shop.includes("LUXURY BATTLEPASS") && shopCss.includes("marvel-rivals-featured.webp")],
  ["catálogo Marvel Rivals contém os 34 cards exibidos na referência", (shop.slice(shop.indexOf("const GAME_ITEMS = ["), shop.indexOf("function gamePrice")).match(/^\s+\['/gm) || []).length === 34],
  ["cards usam a arte real do atlas e exibem nome e preço sobre a imagem", shop.includes("class=\"jg-card-art\"") && shop.includes("<small>Item no jogo</small>") && shop.includes("<b>\${item.price}</b>") && shopCss.includes("marvel-rivals-cards.webp") && shopCss.includes("background-size:400% 900%")],
  ["grade da loja mantém quatro colunas quadradas em desktop", shopCss.includes("grid-template-columns:repeat(4,minmax(0,1fr))") && shopCss.includes("aspect-ratio:1/1")],
  ["banner mantém a proporção larga da referência e usa o recorte correto", shopCss.includes("aspect-ratio:704/345") && shopCss.includes(".jg-store-shell{width:min(68%,980px)")],
  ["navegação da loja de jogos oferece Marvel Rivals e abas New e Hot sem duplicação", shop.includes("jg-app-label") && shop.includes("data-filter=\"new\"") && shop.includes("data-filter=\"hot\"") && !shop.includes("class=\"jg-game-nav\"")],
  ["cards e banner são servidos como arquivos WebP reais no site", fs.readFileSync("site/assets/shop/marvel-rivals-featured.webp").subarray(0,4).toString() === "RIFF" && fs.readFileSync("site/assets/shop/marvel-rivals-featured.webp").subarray(8,12).toString() === "WEBP" && fs.readFileSync("site/assets/shop/marvel-rivals-cards.webp").subarray(0,4).toString() === "RIFF" && fs.readFileSync("site/assets/shop/marvel-rivals-cards.webp").subarray(8,12).toString() === "WEBP"]

];

let failed = 0;
for (const [name, passed] of checks) {
  console.log((passed ? "PASS" : "FAIL") + " " + name);
  if (!passed) failed++;
}
console.log("\n" + (checks.length - failed) + "/" + checks.length + " verificações passaram.");
if (failed) process.exit(1);
