// Produção e Preview usam projetos Supabase completamente separados.
(() => {
  'use strict';
  const host = window.location.hostname.toLowerCase();
  const productionHosts = new Set(['shiqi.com.br', 'www.shiqi.com.br']);
  const isAuthorizedPreview = /^(?:square-chat|shiqi-parallel)-[a-z0-9-]+-steamconnectalex-9536\.vercel\.app$/.test(host);

  if (productionHosts.has(host)) {
    window.SQ_CONFIG = {
      SUPABASE_URL: 'https://vjkqyqdabypdylhoupha.supabase.co',
      SUPABASE_KEY: 'sb_publishable_CIp2fqI3eX1NG1vPljxYIw_M-LU2YkA',
      FN: 'https://vjkqyqdabypdylhoupha.supabase.co/functions/v1/auth',
      CORE_API_URL: 'https://shiqi-core-production.up.railway.app',
      CORE_ATTACHMENTS_ENABLED: true,
      ENVIRONMENT: 'production'
    };
    return;
  }

  if (isAuthorizedPreview) {
    window.SQ_CONFIG = {
      SUPABASE_URL: 'https://shmpnhabverirlkgmjat.supabase.co',
      SUPABASE_KEY: 'sb_publishable_hheLtzs5FTCrKYzIneWGog_Vmg24F0W',
      FN: 'https://shmpnhabverirlkgmjat.supabase.co/functions/v1/auth',
      CORE_API_URL: 'https://shiqi-core-development.up.railway.app',
      CORE_ATTACHMENTS_ENABLED: true,
      DOCUMENT_DRAFT_ENABLED: true,
      DOCUMENT_SEND_ENABLED: false, // Enable only after cards, content safety and HTTP verification.
      ENVIRONMENT: 'preview'
    };
    return;
  }

  // Fail closed: hosts desconhecidos nunca recebem configuração de produção.
  window.SQ_CONFIG = {
    ENVIRONMENT_UNCONFIGURED: true,
    CORE_ATTACHMENTS_ENABLED: false
  };
  console.error('[Shiqi] Hostname sem configuração de ambiente autorizada:', host);
})();
