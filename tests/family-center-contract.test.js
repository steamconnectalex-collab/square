// Contratos da Central da Família: consentimento bilateral e privacidade.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const migration = read('supabase/migrations/20261206160000_family_center.sql').toLowerCase();
const settings = read('site/settings-pages.js');

function fn(name) {
  const start = migration.indexOf('create or replace function ' + name.toLowerCase());
  assert.ok(start >= 0, 'função SQL ausente: ' + name);
  const first = migration.indexOf('$function$', start);
  const second = migration.indexOf('$function$', first + 10);
  assert.ok(first >= 0 && second >= 0, 'corpo SQL incompleto: ' + name);
  return migration.slice(start, second + 10);
}
assert.ok(migration.includes('alter table public.family_invites enable row level security'));
assert.ok(migration.includes('alter table public.family_links enable row level security'));
assert.ok(migration.includes('revoke all on public.family_invites, public.family_links from public, anon, authenticated'));
assert.ok(migration.includes('extensions.digest(convert_to(code,'));
assert.ok(migration.includes('extensions.gen_random_bytes(16)'));
assert.ok(migration.includes("interval '20 minutes'"));
assert.ok(migration.includes("interval '1 hour'"));
assert.ok(migration.includes('family_links_open_pair_uq'));
assert.ok(migration.includes('family_links_revoke_on_block'));
assert.ok(migration.includes('private.revoke_family_links_on_block'));
const blockTrigger = fn('private.revoke_family_links_on_block()');
assert.ok(blockTrigger.includes('security definer'));
assert.ok(blockTrigger.includes('new.blocker'));
assert.ok(blockTrigger.includes('new.blocked'));
assert.ok(blockTrigger.includes("set status = 'revoked'"));
assert.ok(migration.includes('grant execute on function private.revoke_family_links_on_block() to authenticated, service_role'));

const create = fn('private.aal2_impl__family_invite_create()');
assert.ok(create.includes('auth.uid()'));
assert.ok(create.includes('family_age_unknown'));
assert.ok(create.includes('family_minimum_age'));
assert.ok(create.includes('family_invite_rate_limited'));

const claim = fn('private.aal2_impl__family_invite_claim(p_code text)');
assert.ok(claim.includes('for update'));
assert.ok(claim.includes('i.consumed_at is null'));
assert.ok(claim.includes('i.expires_at > now()'));
assert.ok(claim.includes("!~ '^[0-9a-f]{32}$' then"));
assert.ok(claim.includes('family_requires_adult_and_teen'));
assert.ok(claim.includes('public.blocks'));
assert.ok(claim.includes('family_blocked'));
assert.ok(claim.includes('guardian := invite.creator_id'));
assert.ok(claim.includes('teen := me'));
assert.ok(claim.includes("values (guardian, teen, 'pending')"));
assert.ok(claim.includes('update public.family_invites set consumed_at = now()'));

const respond = fn('private.aal2_impl__family_link_respond(p_link uuid, p_accept boolean)');
assert.ok(respond.includes('teen_id = me'));
assert.ok(respond.includes("then 'active' else 'declined'"));
assert.ok(respond.includes("status = 'pending'"));

const revoke = fn('private.aal2_impl__family_link_revoke(p_link uuid)');
assert.ok(revoke.includes('(guardian_id = me or teen_id = me)'));
assert.ok(revoke.includes("status in ('pending', 'active')"));

const list = fn('private.aal2_impl__family_list()');
assert.ok(list.includes('l.guardian_id = (select auth.uid())'));
assert.ok(list.includes('l.teen_id = (select auth.uid())'));
assert.ok(list.includes("l.status in ('pending', 'active')"));
assert.ok(!migration.includes('from public.messages'));
assert.ok(!migration.includes('from public.dm_members'));
assert.ok(!migration.includes('from storage.objects'));

for (const name of [
  'public.family_invite_create()',
  'public.family_invite_claim(p_code text)',
  'public.family_link_respond(p_link uuid, p_accept boolean)',
  'public.family_link_revoke(p_link uuid)',
  'public.family_list()'
]) {
  const wrapper = fn(name);
  assert.ok(wrapper.includes('private.assert_aal2()'), 'AAL2 ausente em ' + name);
}

assert.ok(settings.includes("family: () => familyOpen()"));
assert.ok(settings.includes("api().rpc('family_invite_create')"));
assert.ok(settings.includes("api().rpc('family_invite_claim'"));
assert.ok(settings.includes("api().rpc('family_link_respond'"));
assert.ok(settings.includes("api().rpc('family_link_revoke'"));
assert.ok(settings.includes('aprovação explícita do adolescente'));
assert.ok(settings.includes('não pode ler mensagens, DMs, anexos'));
assert.ok(!settings.includes("family: () => toast(SOON)"));

console.log('Family Center consent contract: OK');
console.log('Family Center privacy contract: OK');
 then"));
assert.ok(claim.includes('family_requires_adult_and_teen'));
assert.ok(claim.includes('public.blocks'));
assert.ok(claim.includes('family_blocked'));
assert.ok(claim.includes('guardian := invite.creator_id'));
assert.ok(claim.includes('teen := me'));
assert.ok(claim.includes("values (guardian, teen, 'pending')"));
assert.ok(claim.includes('update public.family_invites set consumed_at = now()'));

const respond = fn('private.aal2_impl__family_link_respond(p_link uuid, p_accept boolean)');
assert.ok(respond.includes('teen_id = me'));
assert.ok(respond.includes("then 'active' else 'declined'"));
assert.ok(respond.includes("status = 'pending'"));

const revoke = fn('private.aal2_impl__family_link_revoke(p_link uuid)');
assert.ok(revoke.includes('(guardian_id = me or teen_id = me)'));
assert.ok(revoke.includes("status in ('pending', 'active')"));

const list = fn('private.aal2_impl__family_list()');
assert.ok(list.includes('l.guardian_id = (select auth.uid())'));
assert.ok(list.includes('l.teen_id = (select auth.uid())'));
assert.ok(list.includes("l.status in ('pending', 'active')"));
assert.ok(!migration.includes('from public.messages'));
assert.ok(!migration.includes('from public.dm_members'));
assert.ok(!migration.includes('from storage.objects'));

for (const name of [
  'public.family_invite_create()',
  'public.family_invite_claim(p_code text)',
  'public.family_link_respond(p_link uuid, p_accept boolean)',
  'public.family_link_revoke(p_link uuid)',
  'public.family_list()'
]) {
  const wrapper = fn(name);
  assert.ok(wrapper.includes('private.assert_aal2()'), 'AAL2 ausente em ' + name);
}

assert.ok(settings.includes("family: () => familyOpen()"));
assert.ok(settings.includes("api().rpc('family_invite_create')"));
assert.ok(settings.includes("api().rpc('family_invite_claim'"));
assert.ok(settings.includes("api().rpc('family_link_respond'"));
assert.ok(settings.includes("api().rpc('family_link_revoke'"));
assert.ok(settings.includes('aprovação explícita do adolescente'));
assert.ok(settings.includes('não pode ler mensagens, DMs, anexos'));
assert.ok(!settings.includes("family: () => toast(SOON)"));

console.log('Family Center consent contract: OK');
console.log('Family Center privacy contract: OK');
