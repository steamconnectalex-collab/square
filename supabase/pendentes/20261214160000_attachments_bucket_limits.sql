-- Bucket 'attachments': aceita PDF, texto, XML e vídeo, e sobe o teto para 500 MB.
-- Só muda as regras do bucket. As policies de acesso (RLS) não são alteradas.
--
-- Status: PENDENTE. Fica fora de supabase/migrations/ de propósito: não é aplicado
-- por nenhum processo automático. Antes de aplicar:
--   1. o projeto Supabase precisa estar no plano Pro: no Free o limite global de
--      arquivo é 50 MB e o bucket não aceita tamanhos maiores na prática;
--   2. o serviço Rust (services/core) com a validação nova precisa estar publicado
--      (senão uploads de PDF/vídeo passam pelo Rust com regra antiga);
--   3. aprovação explícita da pessoa responsável;
--   4. depois de aplicar, aplicar também a migration de limites por plano
--      (supabase/pendentes/20261214120000_plan_entitlements.sql).
--
-- Teto de 500 MB = limite do plano Turbo. Os limites de 25 MB (gratuito) e
-- 100 MB (Turbo Basic) são aplicados pelo servidor, com base na tabela de planos.

update storage.buckets
set
  file_size_limit = 524288000,  -- 500 MB
  allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/pdf',
    'text/plain',
    'application/xml',
    'text/xml',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
where id = 'attachments';
