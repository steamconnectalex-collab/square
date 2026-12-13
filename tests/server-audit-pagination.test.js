const assert = require('node:assert/strict');
const source = require('node:fs').readFileSync('site/app.js','utf8');
const calls = [];
const model = {serverId:'s', auditActor:'u1', auditFrom:'2026-12-13', auditUntil:'2026-12-13',auditSearch:'Equipe'};
let allowed = true;
const context = {
  A:{modal:model}, curServer:()=>({id:'s'}), serverCan:()=>allowed, render:()=>{},
  rpc:async (name,args)=>{
    calls.push(args);
    return Array.from({length:51},(_,i)=>({id:String(i),created_at:'2026-12-13T15:00:00Z'}));
  }
};
const loadPage = require('node:vm').runInNewContext(
  source.slice(source.indexOf('function auditBoundary'),source.indexOf('function serverAuditDate'))+
  source.slice(source.indexOf('async function loadServerAuditLog'),source.indexOf('async function loadEvents'))+
  'loadServerAuditLog',context);
(async()=>{
  await loadPage(model,true);
  assert.equal(calls[0].p_from,new Date(2026,11,13).toISOString());
  assert.equal(calls[0].p_until,new Date(2026,11,14).toISOString());
  model.auditSearch='outro';
  model.auditActor='u2';
  await loadPage(model,false);
  assert.equal(calls[1].p_query,'Equipe');
  assert.equal(calls[1].p_actor,'u1');
  assert.equal(calls[1].p_before_id,'49');
  await loadPage(model,true);
  assert.equal(calls[2].p_actor,'u2');
  assert.equal(calls[2].p_before_id,null);
  allowed=false;
  await loadPage(model,false);
  assert.equal(calls.length,3);
  assert.equal(model.items.length,0);
})().catch(e=>{console.error(e);process.exitCode=1;});
