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

test('convite com regras pendentes aguarda aceite e retoma a sala indicada',async()=>{
  const ctx=scenario(false);
  const server=ctx.curServer();
  server.policy={pending:true,version:'v1'};
  server.voice=[{id:'sala'}];
  ctx.toast=()=>{};
  ctx.rpc=async(name,args)=>{
    assert.equal(name,'accept_server_rules');
    assert.equal(args.p_version,'v1');
    return {version:'v1',pending:false};
  };
  vm.runInNewContext(source.slice(source.indexOf('function showRules('),source.indexOf('function communityHTML(')),ctx);
  await ctx.enterCommunity('s',{voice_channel_id:'sala'});
  assert.equal(ctx.A.modal.type,'rules');
  assert.ok(!ctx.called);
  await ctx.rulesAction(ctx.A.modal,'rules-accept');
  assert.equal(ctx.called,'sala');
  assert.ok(!ctx.A.modal);
});
test('aceite no primeiro ingresso continua para as boas-vindas',async()=>{
  const ctx=scenario(false);
  ctx.curServer().policy={pending:true,version:'v1'};
  ctx.toast=()=>{};
  ctx.rpc=async()=>({version:'v1',pending:false});
  vm.runInNewContext(source.slice(source.indexOf('function showRules('),source.indexOf('function communityHTML(')),ctx);
  await ctx.enterCommunity('s');
  await ctx.rulesAction(ctx.A.modal,'rules-accept');
  assert.equal(ctx.A.modal.type,'welcome');
});
test('verificação conserva o destino de voz ou as boas-vindas após liberação',async()=>{
  for(const voiceId of [null,'sala']) {
    const ctx=scenario(false);
    const server=ctx.curServer();
    server.verification={level:3,pending:true,membership:true};
    server.voice=[{id:'sala'}];
    ctx.toast=()=>{};
    ctx.rpc=async()=>({s:server.verification});
    vm.runInNewContext(source.slice(source.indexOf('function showRules('),source.indexOf('function communityHTML(')),ctx);
    await ctx.enterCommunity('s',{voice_channel_id:voiceId});
    assert.equal(ctx.A.modal.type,'verification');
    await ctx.verificationAction(ctx.A.modal,false);
    assert.ok(!ctx.called);
    assert.equal(ctx.A.modal.type,'verification');
    ctx.rpc=async()=>({s:{level:3,pending:false}});
    await ctx.verificationAction(ctx.A.modal,false);
    if (voiceId) assert.equal(ctx.called,voiceId);
    else assert.equal(ctx.A.modal.type,'welcome');
  }
});
