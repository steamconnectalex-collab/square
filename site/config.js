// A configuração de produção é liberada apenas nos domínios oficiais.
// Apenas publishable keys podem aparecer neste arquivo.
(() => {
  'use strict';
  const host = window.location.hostname.toLowerCase();
  const productionHosts = new Set(['shiqi.com.br', 'www.shiqi.com.br']);
  // Previews do projeto Shiqi podem autenticar no Supabase de produção.
  // Não habilita o serviço de voz/mídia de produção nesses ambientes.
  const isAuthorizedPreview = /^(?:square-chat|shiqi-parallel)-[a-z0-9-]+-steamconnectalex-9536\.vercel\.app$/.test(host);

  if (productionHosts.has(host) || isAuthorizedPreview) {
    window.SQ_CONFIG = {
      SUPABASE_URL: 'https://vjkqyqdabypdylhoupha.supabase.co',
      SUPABASE_KEY: 'sb_publishable_CIp2fqI3eX1NG1vPljxYIw_M-LU2YkA',
      FN: 'https://vjkqyqdabypdylhoupha.supabase.co/functions/v1/auth',
      ...(productionHosts.has(host) ? { CORE_API_URL: 'https://shiqi-core-production.up.railway.app' } : {}),
      CORE_ATTACHMENTS_ENABLED: productionHosts.has(host),
      // Arquivos além de imagem (PDF, TXT, XML, vídeo). Ligar só depois de Rust, bucket e Supabase Pro publicados.
      FILE_ATTACHMENTS_ENABLED: false
    };
    return;
  }

  // Fail closed em domínios desconhecidos: não conecta ao banco de produção.
  window.SQ_CONFIG = {
    ENVIRONMENT_UNCONFIGURED: true,
    CORE_ATTACHMENTS_ENABLED: false,
    FILE_ATTACHMENTS_ENABLED: false
  };
  console.error('[Shiqi] Hostname sem configuração de ambiente autorizada:', host);
})();
