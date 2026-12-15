import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createDocumentDownloadHandler} from '../supabase/functions/chat-document-download/handler.mjs';
const base='https://preview.example.test',origin='https://chat.example.test',owner='10000000-0000-4000-8000-000000000001',id='20000000-0000-4000-8000-000000000002';
const body=new TextEncoder().encode('synthetic document bytes');
const good={id,owner,path:owner+'/doc-'+id+'.pdf',extension:'pdf',mime:'application/pdf',name:'Relatório 2026.pdf',size:body.length,sha256:createHash('sha256').update(body).digest('hex')};
let tests=0;
async function run(options={}){
 const calls=[];let checks=0;
 const handler=createDocumentDownloadHandler({base,service:'server-test-key',origins:new Set([origin]),request:async(url,init)=>{
   const path=new URL(url).pathname,auth=new Headers(init.headers).get('authorization');
   calls.push({path,auth,body:init.body});
   if(path==='/auth/v1/user')return Response.json({id:owner},{status:options.authFail?401:200});
   if(path.endsWith('/authorize_chat_document_download')){
     checks++;
     return Response.json(checks===2&&options.revoke?null:(options.doc===undefined?good:options.doc));
   }
   if(path.startsWith('/storage/v1/object/authenticated/chat-documents/'))return new Response(options.body??body,{status:options.storageFail?404:200,headers:options.storageHeaders});
   throw Error('unexpected request');
 }});
 const req=new Request(base+'/functions/v1/chat-document-download',{method:options.method||'GET',headers:{origin,authorization:'Bearer user-token','x-document-id':id,...options.headers}});
 const result=await handler(req);tests++;
 return {status:result.status,headers:result.headers,body:new Uint8Array(await result.arrayBuffer()),calls};
}
const reads=r=>r.calls.filter(x=>x.path.startsWith('/storage/'));
let r=await run();
assert.equal(r.status,200);assert.deepEqual(r.body,body);
assert.equal(r.headers.get('content-type'),'application/octet-stream');
assert.match(r.headers.get('content-disposition'),/^attachment;/);
assert.match(r.headers.get('content-disposition'),/Relat%C3%B3rio%202026.pdf/);
assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(reads(r)[0].auth,'Bearer server-test-key');
assert.equal(r.calls.filter(x=>x.path.endsWith('/authorize_chat_document_download')&&x.auth==='Bearer user-token').length,2);
for(const [options,status] of [
 [{method:'OPTIONS'},204],[{method:'POST'},405],[{headers:{origin:'https://evil.example'}},403],
 [{headers:{authorization:''}},401],[{headers:{'x-document-id':'../../path'}},400],[{authFail:true},401],
 [{doc:null},404],[{doc:{...good,path:'foreign/path.pdf'}},404],[{doc:{...good,size:15728641}},404],
 [{doc:{...good,name:'bad\r\n.pdf'}},404]
]){
 r=await run(options);assert.equal(r.status,status);assert.equal(reads(r).length,0);
}
r=await run({storageFail:true});assert.equal(r.status,404);
r=await run({storageHeaders:{'content-length':'1'}});assert.equal(r.status,409);
r=await run({body:new Uint8Array(body.length)});assert.equal(r.status,409);
r=await run({body:body.slice(1)});assert.equal(r.status,503);
r=await run({revoke:true});assert.equal(r.status,404);assert.equal(reads(r).length,1);
console.log('Document download handler:',tests,'scenarios passed');
