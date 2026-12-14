const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../site/app.js'), 'utf8');
const code = source.slice(source.indexOf('function eventNoticeText('),source.indexOf('async function eventNotes('));

function setup(prefs = {}, presence = 'online') {
  const alerts = [], notifications = [];
  const state = {owner:'member', world:'ready', me:{presence}};
  const ctx = {
    A:state, myId:()=> 'member', SPV:(k,d)=>prefs[k] ?? d, document:{hidden:false},
    window:{SQ_SET:{notify:(kind,msg)=>notifications.push([kind,msg])}},
    toast:msg=>alerts.push(msg),
    rpc:async()=>[{id:'1',server_id:'s',title:'Jogos',cancelled:true,starts_at:'2026-12-20T20:00:00Z'}]
  };
  vm.runInNewContext(code,ctx);
  return {ctx,alerts,notifications,poll:()=>ctx.pollEventChanges(state)};
}
test('avisos respeitam silêncio e preferências', async()=>{
  for(const t of [setup({n_event:false}),setup({},'dnd'),setup({server_notifications:{s:{level:'none'}}}),setup({streamer:true,s_mute_notif:true})]){
    await t.poll();
    assert.equal(t.alerts.length+t.notifications.length,0);
  }
});
test('uma vez por sessão mesmo com consultas simultâneas', async()=>{
  const t=setup();
  await Promise.all([t.poll(),t.poll()]);
  await t.poll();
  assert.equal(t.alerts.length,1);
  assert.match(t.alerts[0],/Evento cancelado · Jogos/);
  assert.equal(t.notifications.length,1);
});
test('troca de conta durante a consulta descarta o resultado', async()=>{
  const t=setup();
  const pending=t.poll();
  t.ctx.A={};
  await pending;
  assert.equal(t.alerts.length+t.notifications.length,0);
});
