import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createDocumentUploadHandler} from '../supabase/functions/chat-document-upload/handler.mjs';
const base='https://preview.example.test',origin='https://chat.example.test',owner='10000000-0000-4000-8000-000000000001',id='20000000-0000-4000-8000-000000000002';
const prefix='%PDF-1.4\n1 0 obj\n<<>>\nendobj\n';
const body=new TextEncoder().encode(prefix+'xref\n0 1\n0000000000 65535 f\ntrailer\n<< /Size 1 >>\nstartxref\n'+prefix.length+'\n%%EOF\n');
const good={id,path:owner+'/doc-'+id+'.pdf',extension:'pdf',mime:'application/pdf',size:body.length};
let tests=0;
async function run(options={}){
 const calls=[],doc=options.doc===undefined?good:options.doc;let checks=0;
 const handler=createDocumentUploadHandler({base,service:'server-test-key',origins:new Set([origin]),request:async(url,init)=>{
   const path=new URL(url).pathname,auth=new Headers(init.headers).get('authorization');
   calls.push({path,auth,body:init.body,headers:new Headers(init.headers)});
   if(path==='/auth/v1/user')return Response.json({id:owner},{status:options.authFail?401:200});
   if(path.endsWith('/begin_chat_document_upload'))return Response.json(doc);
   if(path.endsWith('/recheck_chat_document_upload'))return Response.json(++checks!==options.revokeAt);
   if(path.startsWith('/storage/v1/object/chat-documents/'))return Response.json({}, {status:options.storageFail?500:200});
   if(path.endsWith('/confirm_chat_document_validation'))return Response.json(!options.confirmFail);
   throw new Error('Unexpected request '+path);
 }});
 const headers={origin,authorization:'Bearer user-test-token','x-document-id':id,'content-type':'application/octet-stream',...(options.headers||{})};
 const request=new Request(base+'/functions/v1/chat-document-upload',{method:options.method||'POST',headers,...(options.method==='OPTIONS'||options.method==='GET'?{}:{body:options.body??body})});
 const result=await handler(request);tests++;
 return {status:result.status,result:result.status===204?null:await result.json(),calls};
}
const stored=r=>r.calls.filter(x=>x.path.startsWith('/storage/v1/object/'));
const confirmed=r=>r.calls.filter(x=>x.path.endsWith('/confirm_chat_document_validation'));
let r=await run();
assert.equal(r.status,200);assert.equal(r.result.status,'validated');assert.equal(stored(r).length,1);assert.equal(stored(r)[0].auth,'Bearer server-test-key');
assert.equal(stored(r)[0].headers.get('x-upsert'),'false');
assert.deepEqual(stored(r)[0].body,body);
assert.equal(confirmed(r).length,1);
assert.equal(JSON.parse(confirmed(r)[0].body).p_sha256,createHash('sha256').update(body).digest('hex'));
assert.equal(r.calls.find(x=>x.path.endsWith('/begin_chat_document_upload')).auth,'Bearer user-test-token');
for(const [options,status] of [
 [{method:'OPTIONS'},204],[{method:'GET'},405],
 [{headers:{origin:'https://wrong.example'}},403],
 [{headers:{authorization:''}},401],
 [{headers:{'x-document-id':'../../other'}},400],
 [{headers:{'content-length':'15728641'}},413],
 [{authFail:true},401],[{doc:null},409],
 [{doc:{...good,path:'other/foreign.pdf'}},409],
 [{headers:{'content-length':'1'}},400],
 [{body:body.slice(1)},400],[{body:new Uint8Array(body.length+1)},400],
 [{body:new Uint8Array(body.length)},422],
 [{revokeAt:1},403]
]){
 r=await run(options);assert.equal(r.status,status,JSON.stringify(options));assert.equal(stored(r).length,0);assert.equal(confirmed(r).length,0);
}
r=await run({revokeAt:2});assert.equal(r.status,403);assert.equal(stored(r).length,1);assert.equal(confirmed(r).length,0);
r=await run({storageFail:true});assert.equal(r.status,503);assert.equal(confirmed(r).length,0);
r=await run({confirmFail:true});assert.equal(r.status,409);assert.equal(stored(r).length,1);
console.log('Document upload handler:',tests,'scenarios passed');
