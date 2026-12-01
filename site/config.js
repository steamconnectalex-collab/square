// Seleção explícita por hostname: preview isolado e produção original.
// Apenas publishable keys podem aparecer neste arquivo.
(() => {
  'use strict';
  const host = window.location.hostname.toLowerCase();
  const localDevHost = host === 'localhost' || host === '127.0.0.1';
  const previewHosts = new Set([
    'square-chat-git-shiqi-integration-steamconnectalex-9536.vercel.app',
    'square-chat-qllxqk98g-steamconnectalex-9536.vercel.app',
    'shiqi-parallel-git-shiqi-integration-steamconnectalex-9536.vercel.app'
  ]);
  const productionHosts = new Set(['shiqi.com.br', 'www.shiqi.com.br']);

  const shiqiPreviewHost = /^shiqi-parallel-(?:git-shiqi-integration|[a-z0-9]+)-steamconnectalex-9536\.vercel\.app$/.test(host);
  const squarePreviewHost = /^square-chat-(?:git-shiqi-integration|[a-z0-9]+)-steamconnectalex-9536\.vercel\.app$/.test(host);

  if (localDevHost) {
    window.SQ_CONFIG = {
      SUPABASE_URL: 'https://ujdosskjycrdkcgsswfa.supabase.co',
      SUPABASE_KEY: 'sb_publishable_UQ7cDdGJCo7g1orsJbaFHg_dwW-xlOE',
      FN: 'https://ujdosskjycrdkcgsswfa.supabase.co/functions/v1/auth',
      TURBO_STORE_API_URL: 'https://ujdosskjycrdkcgsswfa.supabase.co/functions/v1/shiqi-store',
      CORE_ATTACHMENTS_ENABLED: false
    };
    return;
  }

  if (previewHosts.has(host) || shiqiPreviewHost || squarePreviewHost) {
    window.SQ_CONFIG = {
      SUPABASE_URL: 'https://ujdosskjycrdkcgsswfa.supabase.co',
      SUPABASE_KEY: 'sb_publishable_UQ7cDdGJCo7g1orsJbaFHg_dwW-xlOE',
      FN: 'https://ujdosskjycrdkcgsswfa.supabase.co/functions/v1/auth',
      TURBO_STORE_API_URL: 'https://ujdosskjycrdkcgsswfa.supabase.co/functions/v1/shiqi-store',
      CORE_API_URL: 'https://shiqi-core-development.up.railway.app',
      CORE_ATTACHMENTS_ENABLED: true
    };
    return;
  }

  if (productionHosts.has(host)) {
    window.SQ_CONFIG = {
      SUPABASE_URL: 'https://vjkqyqdabypdylhoupha.supabase.co',
      SUPABASE_KEY: 'sb_publishable_CIp2fqI3eX1NG1vPljxYIw_M-LU2YkA',
      FN: 'https://vjkqyqdabypdylhoupha.supabase.co/functions/v1/auth',
      CORE_ATTACHMENTS_ENABLED: false
    };
    return;
  }

  // Fail closed em domínios desconhecidos: não conecta ao banco de produção.
  window.SQ_CONFIG = {
    ENVIRONMENT_UNCONFIGURED: true,
    CORE_ATTACHMENTS_ENABLED: false
  };
  console.error('[Shiqi] Hostname sem configuração de ambiente autorizada:', host);
})();
