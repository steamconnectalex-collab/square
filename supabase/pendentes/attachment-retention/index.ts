// PENDENTE: rascunho, NÃO publicado. Para publicar: mover para supabase/functions/attachment-retention/
// e cadastrar o segredo RETENTION_SECRET (valor aleatório longo) no Supabase.
// Chamada agendada com "Authorization: Bearer <RETENTION_SECRET>". Sem o segredo, recusa tudo.
// Ordem por lote: lista vencidos -> remove arquivos do Storage -> apaga as linhas dos arquivos removidos.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const RETENTION_SECRET = Deno.env.get('RETENTION_SECRET') ?? '';
const BATCH = 200;
const MAX_BATCHES = 20; // limite por execução, para não estourar o tempo da função

function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function rpc<T>(name: string, body: unknown): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, authorization: `Bearer ${SERVICE_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${name}_failed_${res.status}`);
  return (await res.json()) as T;
}

// Remove do bucket privado "attachments" e devolve os caminhos que falharam.
async function removeFiles(paths: string[]): Promise<string[]> {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/attachments`, {
    method: 'DELETE',
    headers: { apikey: SERVICE_KEY, authorization: `Bearer ${SERVICE_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ prefixes: paths }),
  });
  if (!res.ok) return paths; // falhou tudo: nenhuma linha é apagada neste lote
  return [];
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method_not_allowed', { status: 405 });
  if (!RETENTION_SECRET || !SUPABASE_URL || !SERVICE_KEY) return new Response('not_configured', { status: 503 });
  const auth = req.headers.get('authorization') ?? '';
  if (!sameSecret(auth, `Bearer ${RETENTION_SECRET}`)) return new Response('unauthorized', { status: 401 });

  let removed = 0, deleted = 0, failed = 0;
  for (let i = 0; i < MAX_BATCHES; i++) {
    const rows = await rpc<{ id: number; attachment_path: string }[]>('retention_expired_batch', { p_limit: BATCH });
    if (!rows.length) break;
    const failedPaths = new Set(await removeFiles(rows.map((r) => r.attachment_path)));
    const okIds = rows.filter((r) => !failedPaths.has(r.attachment_path)).map((r) => r.id);
    failed += rows.length - okIds.length;
    removed += okIds.length;
    if (okIds.length) deleted += await rpc<number>('retention_delete_batch', { p_ids: okIds });
    if (failedPaths.size === rows.length) break; // Storage fora do ar: para e tenta na próxima execução
  }
  return Response.json({ removed, deleted, failed });
});
