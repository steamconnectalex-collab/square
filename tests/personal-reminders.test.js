const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../site/app.js'),'utf8');
function setup(){
  const prefs={}, notifications=[], alerts=[], calls=[];
  const event={id:'e',server_id:'s',title:'Jogo',starts_at:'2026-12-14T12:00:00Z'};
  const ctx={A:{owner:'a',world:'ready',me:{}},S:{view:'app'},document:{hidden:false},
    myId:()=> 'a',SPV:(key,fallback)=>prefs[key]??fallback,
    rpc:async name=>{calls.push(name);return [event];},toast:m=>alerts.push(m),
    window:{SQ_SET:{notify:(_,msg)=>notifications.push(msg)}}};
  vm.runInNewContext(source.slice(source.indexOf('async function eventNotes()'),source.indexOf('async function pollFriendProfileNotes()')),ctx);
  return {ctx,prefs,alerts,notifications,calls,event};
}
test('uma chamada por ciclo, sem duplicar e com novo aviso após reagendamento',async()=>{
  const t=setup();
  await Promise.all([t.ctx.eventNotes(),t.ctx.eventNotes()]);
  assert.deepEqual(t.calls,['my_event_reminders']);
  await t.ctx.eventNotes();
  assert.equal(t.notifications.length,1);
  t.event.starts_at='2026-12-14T12:05:00Z';
  await t.ctx.eventNotes();
  assert.equal(t.notifications.length,2);
});
test('resposta pendente respeita a troca de conta e alterações de silêncio',async()=>{
  for(const change of [
    t=>t.ctx.A={...t.ctx.A,owner:'b'},t=>t.ctx.myId=()=> 'b',
    t=>t.prefs.server_notifications={s:{level:'none'}},t=>t.prefs.n_event=false,
    t=>t.ctx.A.me.presence='dnd',t=>t.prefs.streamer=true,t=>t.ctx.document.hidden=true]){
    const t=setup(),pending=t.ctx.eventNotes();
    change(t);
    await pending;
    assert.equal(t.alerts.length+t.notifications.length,0);
  }
});
test('uma falha não impede tentativas posteriores',async()=>{
  const t=setup(),rpc=t.ctx.rpc;
  t.ctx.rpc=async()=>{throw Error('offline')};
  await t.ctx.eventNotes();
  t.ctx.rpc=rpc;
  await t.ctx.eventNotes();
  assert.equal(t.alerts.length,1);
});
test('atualização de reações e tópicos pausa na aba oculta',()=>{
  const calls=[],ctx={S:{view:'app'},A:{world:'ready'},document:{hidden:true},curKey:()=> 'canal',
    loadRx:k=>calls.push('rx '+k),loadTc:k=>calls.push('tc '+k)};
  const start=source.indexOf('function refreshChatDetails()');
  vm.runInNewContext(source.slice(start,source.indexOf('document.addEventListener',start)),ctx);
  for(let i=0;i<15;i++)ctx.refreshChatDetails();
  assert.deepEqual(calls,[]);
  ctx.document.hidden=false;
  ctx.refreshChatDetails();
  assert.deepEqual(calls,['rx canal','tc canal']);
});
