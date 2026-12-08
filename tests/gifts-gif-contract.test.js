const fs = require("node:fs");
const assert = require("node:assert/strict");

const billing = fs.readFileSync("supabase/functions/mercadopago/index.ts", "utf8");
const gif = fs.readFileSync("supabase/functions/gif-search/index.ts", "utf8");
const settings = fs.readFileSync("site/settings-pages.js", "utf8");
const app = fs.readFileSync("site/app.js", "utf8");
const smoke = fs.readFileSync("tests/smoke.js", "utf8");
const workflow = fs.readFileSync(".github/workflows/site-smoke.yml", "utf8");

const checks = [
  ["caixa de presentes exige JWT validado pelo Supabase Auth", /createShopGiftInbox[\s\S]*auth\.getUser\(auth\.slice\(7\)\)/.test(billing)],
  ["caixa lista somente pedidos aprovados destinados à conta autenticada", /\.eq\("recipient_user_id", userId\)\.eq\("status", "approved"\)/.test(billing)],
  ["caixa limita quantidade e ordena por confirmação do pagamento", /\.order\("approved_at", \{ ascending: false \}\)\.limit\(100\)/.test(billing)],
  ["resposta de presentes inclui apenas identificadores e nome público de quem enviou", /select\("id,username,display_name"\)/.test(billing) && /sender_display_name/.test(billing) && !/sender_email|sender_phone/.test(billing)],
  ["ação de inventário de presentes é roteada e recebe tratamento de erro da Loja", /body\?\.action === "shop_gift_inbox"/.test(billing) && /"shop_gift_inbox"\]\.includes/.test(billing)],
  ["tela consulta a caixa pelo backend e não usa dados locais simulados", /action: 'shop_gift_inbox'/.test(settings) && /api\(\)\.authFetch/.test(settings)],
  ["tela só informa entrega depois de pagamento aprovado e item já no inventário", /Presentes recebidos/.test(settings) && /pagamento é confirmado/.test(settings) && /Adicionado ao seu inventário/.test(settings)],
  ["tela trata estados vazio, carregamento, erro e nova tentativa", /Carregando seus presentes/.test(settings) && /Você ainda não recebeu presentes/.test(settings) && /gift-inbox-retry/.test(settings)],
  ["respostas antigas do inventário não contaminam outra conta", /giftInbox\.owner !== requestedOwner/.test(settings) && /giftInbox = \{ owner, loading: false, loaded: false/.test(settings)],
  ["busca GIF usa chave de servidor e exige bearer token", /GIPHY_API_KEY = Deno\.env\.get\("GIPHY_API_KEY"\)/.test(gif) && /startsWith\("Bearer "\)/.test(gif)],
  ["busca GIPHY usa classificação PG-13 e limite de 24 resultados", /searchParams\.set\("rating", "pg-13"\)/.test(gif) && /searchParams\.set\("limit", "24"\)/.test(gif)],
  ["busca vazia usa tendências e busca com texto usa endpoint search", /const endpoint = query \? "search" : "trending"/.test(gif)],
  ["resposta da GIPHY só aceita URLs HTTPS do CDN e caminho de mídia", /url\.protocol !== "https:"/.test(gif) && /url\.pathname\.startsWith\("\/media\/"\)/.test(gif)],
  ["chave GIPHY nunca é enviada ao navegador", !/GIPHY_API_KEY/.test(app) && !/api_key/.test(app)],
  ["cliente rejeita GIFs de domínios externos e mensagens GIF inválidas", /function safeGiphyUrl/.test(app) && /hostAllowed/.test(app) && /GIF inválido/.test(app)],
  ["seletor permite buscar, escolher e enviar GIFs sem sair do chat", /data-act="gif-open"/.test(app) && /data-act="gif-search"/.test(app) && /data-act="gif-send"/.test(app) && /::gif::/.test(app)],
  ["mensagem GIF respeita a preferência de reprodução animada", /SPV\('play_gifs'\) === false \? still : animated/.test(app)],
  ["smoke cobre caixa de presentes e envio de GIF", /inventário de presentes mostra somente o presente confirmado/.test(smoke) && /GIF do catálogo é enviado e renderizado/.test(smoke)],
  ["CI executa contrato e valida tipos da Edge Function GIF", /node tests\/gifts-gif-contract\.test\.js/.test(workflow) && /deno check supabase\/functions\/gif-search\/index\.ts/.test(workflow)],
  ["CSP permite imagens somente do CDN GIPHY além dos hosts existentes", /img-src[^;]*https:\/\/\*\.giphy\.com/.test(fs.readFileSync("site/vercel.json", "utf8")) && /img-src[^;]*https:\/\/\*\.giphy\.com/.test(fs.readFileSync("vercel.json", "utf8"))],
  ["atalho de presente no chat leva à Loja, sem fingir concluir uma compra", /case 'toast-gift'[\s\S]*window\.SQ_API\.go\('shop'\)/.test(app)],
];

let failed = 0;
for (const [name, passed] of checks) {
  console.log((passed ? "PASS" : "FAIL") + " " + name);
  if (!passed) failed++;
}
console.log(`\n${checks.length - failed}/${checks.length} contratos aprovados.`);
if (failed) process.exit(1);
