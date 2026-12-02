// A configuração de produção é liberada apenas nos domínios oficiais.
// Apenas publishable keys podem aparecer neste arquivo.
(() => {
  'use strict';
  const host = window.location.hostname.toLowerCase();
  const productionHosts = new Set(['shiqi.com.br', 'www.shiqi.com.br']);

  if (productionHosts.has(host)) {
    window.SQ_CONFIG = {
      SUPABASE_URL: 'https://vjkqyqdabypdylhoupha.supabase.co',
      SUPABASE_KEY: 'sb_publishable_CIp2fqI3eX1NG1vPljxYIw_M-LU2YkA',
      FN: 'https://vjkqyqdabypdylhoupha.supabase.co/functions/v1/auth',
      CORE_API_URL: 'https://shiqi-core-production.up.railway.app',
      CORE_ATTACHMENTS_ENABLED: true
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
