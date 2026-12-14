-- PENDENTE: não aplicar sem aprovação. Depende de: Supabase Pro, Rust publicado e bucket atualizado.
-- Guarda nome, tamanho e tipo de arquivos enviados em mensagens (além de imagem).
-- Antes de aplicar: confirmar que a tabela messages aceita INSERT dessas colunas para `authenticated`
-- (grants por coluna, se houver).

alter table public.messages
  add column if not exists attachment_name text
    check (attachment_name is null or char_length(attachment_name) between 1 and 255),
  add column if not exists attachment_size bigint
    check (attachment_size is null or attachment_size >= 0),
  add column if not exists attachment_mime text
    check (attachment_mime is null or char_length(attachment_mime) between 1 and 100);

comment on column public.messages.attachment_name is 'Nome original do arquivo enviado (sem caminho).';
