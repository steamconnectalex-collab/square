-- 0030: índices de apoio às consultas e à limpeza do registro SFU.
begin;

create index if not exists voice_sfu_sessions_user_id_idx
  on public.voice_sfu_sessions (user_id);

create index if not exists voice_sfu_sessions_channel_updated_idx
  on public.voice_sfu_sessions (channel_id, updated_at desc);

commit;
