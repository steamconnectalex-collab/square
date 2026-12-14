const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(require.resolve('../site/app.js'),'utf8');
const fn = source.slice(source.indexOf('async function enterCommunity('),source.indexOf('function afterJoin('));
function scenario(existing, welcome='Olá') {
  const server = {id:'s', guide:{welcome}};
  const ctx = {
    A:{}, SERVERS:existing?[server]:[], curServer:()=>server,
    loadWorld:async()=>{}, afterJoin:()=>{}, render:()=>{}, focusModal:()=>{},
    voiceJoin:async id=>{ctx.called=id;}
  };
  vm.runInNewContext(fn,ctx);
  return ctx;
}
test('convite de voz abre a sala sem modal',async()=>{
  const ctx=scenario(false);
  await ctx.enterCommunity('s',{voice_channel_id:'sala'});
  assert.equal(ctx.called,'sala');
  assert.equal(ctx.A.vpage,'sala');
  assert.ok(!ctx.A.modal);
});
test('entrada comum exibe o cartão apenas para novo membro com mensagem configurada',async()=>{
  const ctx=scenario(false);
  await ctx.enterCommunity('s');
  assert.equal(ctx.A.modal.type,'welcome');
  for(const other of [scenario(true), scenario(false,'')]) {
    await other.enterCommunity('s');
    assert.ok(!other.A.modal);
  }
});
