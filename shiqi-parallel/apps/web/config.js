// Configuração pública do ambiente paralelo SHIQI. Nunca incluir service_role aqui.
const shiqiVercelHost = /^shiqi-parallel(?:-[a-z0-9-]+)?\.vercel\.app$/.test(window.location.hostname);
window.SQ_CONFIG = {
  SUPABASE_URL: 'https://ujdosskjycrdkcgsswfa.supabase.co',
  SUPABASE_KEY: 'sb_publishable_UQ7cDdGJCo7g1orsJbaFHg_dwW-xlOE',
  FN: shiqiVercelHost
    ? '/api/shiqi-auth'
    : 'https://ujdosskjycrdkcgsswfa.supabase.co/functions/v1/auth',
  CORE_URL: 'https://shiqi-core-development.up.railway.app'
};
