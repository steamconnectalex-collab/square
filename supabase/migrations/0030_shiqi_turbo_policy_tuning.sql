-- Shiqi Turbo: policy consolidation and FK indexes.
-- Keep administrative writes separate from reads to avoid overlapping permissive SELECT policies.

drop policy if exists turbo_plans_admin_manage on public.turbo_plans;
create policy turbo_plans_admin_insert on public.turbo_plans
  for insert to authenticated with check (public.is_turbo_admin());
create policy turbo_plans_admin_update on public.turbo_plans
  for update to authenticated using (public.is_turbo_admin()) with check (public.is_turbo_admin());
create policy turbo_plans_admin_delete on public.turbo_plans
  for delete to authenticated using (public.is_turbo_admin());

drop policy if exists turbo_catalog_admin_manage on public.turbo_catalog_items;
create policy turbo_catalog_admin_insert on public.turbo_catalog_items
  for insert to authenticated with check (public.is_turbo_admin());
create policy turbo_catalog_admin_update on public.turbo_catalog_items
  for update to authenticated using (public.is_turbo_admin()) with check (public.is_turbo_admin());
create policy turbo_catalog_admin_delete on public.turbo_catalog_items
  for delete to authenticated using (public.is_turbo_admin());

drop policy if exists turbo_subscriptions_admin_manage on public.turbo_subscriptions;
create policy turbo_subscriptions_admin_insert on public.turbo_subscriptions
  for insert to authenticated with check (public.is_turbo_admin());
create policy turbo_subscriptions_admin_update on public.turbo_subscriptions
  for update to authenticated using (public.is_turbo_admin()) with check (public.is_turbo_admin());
create policy turbo_subscriptions_admin_delete on public.turbo_subscriptions
  for delete to authenticated using (public.is_turbo_admin());

drop policy if exists turbo_purchases_admin_read on public.turbo_purchases;
drop policy if exists turbo_purchases_read_own_when_entitled on public.turbo_purchases;
create policy turbo_purchases_read_own_when_entitled on public.turbo_purchases
  for select to authenticated
  using (
    public.is_turbo_admin()
    or (
      user_id = (select auth.uid())
      and revoked_at is null
      and exists (
        select 1 from public.turbo_catalog_items i
        where i.id = item_id
          and (not i.requires_turbo or public.has_active_turbo())
      )
    )
  );

create index if not exists turbo_admin_audit_actor_id_idx on public.turbo_admin_audit(actor_id);
create index if not exists turbo_payments_subscription_id_idx on public.turbo_payments(subscription_id);
create index if not exists turbo_purchases_item_id_idx on public.turbo_purchases(item_id);
create index if not exists turbo_purchases_payment_id_idx on public.turbo_purchases(payment_id);
create index if not exists turbo_subscriptions_plan_id_idx on public.turbo_subscriptions(plan_id);
