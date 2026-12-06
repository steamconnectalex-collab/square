// Contratos de privacidade das DMs e pedidos de amizade.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const migration = read('supabase/migrations/20261205200000_enforce_dm_preferences_for_existing_conversations.sql');
const friendshipMigration = read('supabase/migrations/20261123181713_permissoes_de_amizade.sql');
const settingsUI = read('site/settings-pages.js');
const attachmentMigration = read('supabase/migrations/20261129214628_shiqi_private_attachments_production.sql');

function functionSql(name, source = migration) {
  const escaped = name.replaceAll('.', '\\.').replaceAll('(', '\\(').replaceAll(')', '\\)');
  const match = source.match(new RegExp('create or replace function ' + escaped + '[\\s\\S]*?\\$function\\$;', 'i'));
  assert.ok(match, 'função SQL ausente: ' + name);
  return match[0].toLowerCase();
}

const dmAllowed = functionSql('private.dm_allowed(a uuid, b uuid)');
assert.ok(dmAllowed.includes('sender_profile.settings'));
assert.ok(dmAllowed.includes('recipient_profile.settings'));
assert.ok(dmAllowed.includes('sender_member.server_id::text'));
assert.ok(dmAllowed.includes('recipient_member.server_id = sender_member.server_id'));
assert.ok(dmAllowed.includes("status = 'accepted'"));
assert.ok(dmAllowed.includes('public.blocks'));
assert.ok(dmAllowed.includes("set search_path = ''"));
assert.ok(dmAllowed.includes('a is not null'));
assert.ok(dmAllowed.includes('b is not null'));
assert.ok(dmAllowed.includes('a <> b'));

const channelMember = functionSql('private.is_channel_member(p_channel uuid)');
assert.ok(channelMember.includes('join public.dm_members mine'));
assert.ok(channelMember.includes('private.dm_allowed(mine.user_id, other_member.user_id)'));
assert.ok(channelMember.includes('mine.user_id = (select auth.uid())'));

const canPost = functionSql('private.can_post(p_channel uuid)');
assert.ok(canPost.includes('private.dm_allowed(sender_member.user_id, recipient_member.user_id)'));
assert.ok(canPost.includes('sender_member.user_id = (select auth.uid())'));
assert.ok(canPost.includes("recipient_member.state <> 'request'"));
assert.ok(canPost.includes('private.dm_request_recipient_allows(sender_member.user_id, recipient_member.user_id)'));

const attachmentRead = functionSql('private.can_read_attachment(p_path text)', attachmentMigration);
assert.ok(attachmentRead.includes('private.dm_allowed((select auth.uid()), other_member.user_id)'));
assert.ok(attachmentRead.includes("mine.state = 'active'"));
assert.ok(attachmentRead.includes("other_member.state = 'active'"));

const openDm = functionSql('private.aal2_impl__open_dm(p_other uuid)');
assert.ok(openDm.includes('private.dm_allowed(me, p_other)'));
assert.ok(openDm.includes('into mycfg from public.profiles where id = me'));
assert.ok(openDm.includes('q.ea and q.sa and not q.er'));
assert.ok(openDm.includes('if not coalesce(v_allow, false)'));

for (const key of ['fr_all', 'fr_fof', 'fr_server']) {
  assert.ok(friendshipMigration.includes(key), 'backend de amizade precisa respeitar ' + key);
  assert.ok(settingsUI.includes("'" + key + "'"), 'UI precisa expor ' + key);
}
assert.ok(settingsUI.includes("tg('dm_allow'"), 'UI precisa expor a permissão de DMs');
assert.ok(settingsUI.includes("tg('dm_requests'"), 'UI precisa expor solicitações de DMs');

console.log('DM privacy contract: OK');
console.log('Friend request privacy contract: OK');
