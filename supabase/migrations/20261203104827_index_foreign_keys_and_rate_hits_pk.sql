-- Cover foreign-key lookups identified by Supabase performance advisors.
create index if not exists billing_payments_subscription_id_idx on public.billing_payments (subscription_id);
create index if not exists blocks_blocked_idx on public.blocks (blocked);
create index if not exists event_interest_user_id_idx on public.event_interest (user_id);
create index if not exists message_reactions_user_id_idx on public.message_reactions (user_id);
create index if not exists server_bans_user_id_idx on public.server_bans (user_id);
create index if not exists server_events_creator_id_idx on public.server_events (creator_id);
create index if not exists server_pins_server_id_idx on public.server_pins (server_id);
create index if not exists shop_profile_equipment_owned_item_idx on public.shop_profile_equipment (user_id, item_id);
create index if not exists subscription_refund_requests_decided_by_idx on public.subscription_refund_requests (decided_by);
create index if not exists subscription_refund_requests_payment_id_idx on public.subscription_refund_requests (payment_id);
create index if not exists subscription_refund_review_events_actor_user_id_idx on public.subscription_refund_review_events (actor_user_id);

-- rate_hits stores multiple events per key; a generated surrogate key preserves that model.
alter table public.rate_hits
  add column if not exists id bigint generated always as identity;
alter table public.rate_hits
  add constraint rate_hits_pkey primary key (id);
