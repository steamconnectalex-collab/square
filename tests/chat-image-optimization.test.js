'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const app = fs.readFileSync(path.join(__dirname,'../site/app.js'),'utf8');
function extract(start,end) {
 const i=app.indexOf(start), j=app.indexOf(end,i);
 assert(i>=0 && j>i);
 return app.slice(i,j);
}
async function main() {
 const compress=extract('async function shrinkMax(','\nfunction clearImageDraft()');
 const makeCompress=new Function('createImageBitmap','document',compress+'\nreturn shrinkMax;');
 for(const sizes of [[100000],[900000,450000],[900000,950000]]) {
  let calls=0, closed=false, canvas={width:0,height:0,getContext:()=>({drawImage(){}}),toBlob(cb,type){cb({type,size:sizes[calls++]});}};
  const fn=makeCompress(async()=>({width:2560,height:1280,close(){closed=true;}}),{createElement:()=>canvas});
  const result=await fn({},1280);
  assert.equal(result.size,Math.min(...sizes));
  assert.equal(calls,sizes.length);
  assert.equal(closed,true);
  assert.equal(canvas.width,1);
 }
 const sign=extract('async function signedAttachmentUrl(','\nasync function hydrateAttachmentImages');
 const makeSign=new Function('sb','C',`let attachmentCacheEpoch=0, owner='u1'; const ATT_URL_CACHE=new Map(),ATT_URL_PENDING=new Map(); const myId=()=>owner; const syncAttachmentCacheScope=()=>{}; ${sign}; return {sign:signedAttachmentUrl, change(){owner='u2';attachmentCacheEpoch++;ATT_URL_CACHE.clear();ATT_URL_PENDING.clear();},size(){return ATT_URL_CACHE.size}};`);
 let calls=0, resolve;
 const api=makeSign(()=>{calls++;return new Promise(r=>{resolve=r;});},{SUPABASE_URL:'https://test.supabase.co'});
 const first=api.sign('u1/a.jpg'), second=api.sign('u1/a.jpg');
 assert.equal(calls,1);
 resolve({signedURL:'/object/sign/a'});
 assert.equal(await first,await second);
 await api.sign('u1/a.jpg'); assert.equal(calls,1);
 const stale=api.sign('u1/b.jpg');
 api.change(); resolve({signedURL:'/object/sign/b'});
 await assert.rejects(stale,/attachment_scope_changed/);
 assert.equal(api.size(),0);
 const bounded=makeSign(async()=>({signedURL:'/object/sign/a'}),{SUPABASE_URL:'https://test.supabase.co'});
 for(let i=0;i<260;i++) await bounded.sign('u1/'+i+'.jpg');
 assert.equal(bounded.size(),256);
 console.log('Chat image optimization: OK');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
