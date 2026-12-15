import assert from 'node:assert/strict';
import {createDocumentCleanupHandler} from '../supabase/functions/chat-document-cleanup/handler.mjs';
const base='https://preview.example.test',origin='https://chat.example.test',owner='10000000-0000-4000-8000-000000000001',id='20000000-0000-4000-8000-000000000002',claim='30000000-0000-4000-8000-000000000003';
const good={id,claim,object_path:owner+'/doc-'+id+'.pdf'};
let tests=0;
async function run(options={}){
 const calls=[];
 const handler=createDocumentCleanupHandler({base,service:'test-key',origins:new Set([origin]),request:async(url,init)=>{
   const path=new URL(url).pathname;
   calls.push({path,body:init.body,auth:new Headers(init.headers).get('authorization')});
   if(path==='/auth/v1/user')return Response.json({id:owner},{status:options.authFail?401:200});
   if(path.endsWith('/claim_chat_document_cleanup'))return Response.json(options.claims??[good]);
   if(path==='/storage/v1/object/chat-documents')return Response.json([], {status:options.storageFail?500:200});
   if(path.endsWith('/finish_chat_document_cleanup'))return Response.json(!options.finishFail);
   throw Error('unexpected request');
 }});
 const method=options.method||'POST';
 const req=new Request(base+'/functions/v1/chat-document-cleanup',{method,headers:{origin,authorization:'Bearer user-token',...(options.headers||{})},...(method==='POST'?{body:JSON.stringify({owner:'ignored',path:'ignored'})}:{})});
 const result=await handler(req);tests++;
 return {status:result.status,result:result.status===204?null:await result.json(),calls};
}
const deletes=r=>r.calls.filter(x=>x.path.startsWith('/storage/'));
const finishes=r=>r.calls.filter(x=>x.path.endsWith('/finish_chat_document_cleanup'));
let r=await run();
assert.equal(r.status,200);assert.equal(r.result.removed,1);
assert.deepEqual(JSON.parse(deletes(r)[0].body),{prefixes:[good.object_path]});
assert.deepEqual(JSON.parse(finishes(r)[0].body),{p_owner:owner,p_document:id,p_claim:claim});
for(const [options,status] of [
 [{method:'OPTIONS'},204],[{method:'GET'},405],[{headers:{origin:'https://evil.example'}},403],
 [{headers:{authorization:''}},401],[{authFail:true},401],[{claims:[]},200],
 [{claims:[{...good,object_path:'foreign/doc-'+id+'.pdf'}]},503],
 [{claims:[{...good,claim:'invalid'}]},503],[{claims:[good,good]},503],
 [{claims:[{...good,object_path:owner+'/doc-'+id+'.exe'}]},503]
]){
 r=await run(options);assert.equal(r.status,status);assert.equal(deletes(r).length,0);assert.equal(finishes(r).length,0);
}
r=await run({storageFail:true});assert.equal(r.status,503);assert.equal(finishes(r).length,0);
r=await run({finishFail:true});assert.equal(r.status,200);assert.equal(r.result.removed,0);assert.equal(r.result.pending,1);
console.log('Document cleanup handler:',tests,'scenarios passed');
