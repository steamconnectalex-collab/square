import {validateDocumentBytes} from '../_shared/chat-document-validator.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES=Object.freeze({pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',zip:'application/zip'});
const MAX=15*1024*1024;
async function readExact(req, size){
  if(!req.body) throw new Error('document_body_required');
  const reader=req.body.getReader(), bytes=new Uint8Array(size);
  let offset=0,timer,complete=false;
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('document_read_timeout')),20000);});
  try{
    for(;;){
      const {done,value}=await Promise.race([reader.read(),deadline]);
      if(done) break;
      if(offset+value.byteLength>size) throw new Error('document_size_mismatch');
      bytes.set(value,offset);offset+=value.byteLength;
    }
    if(offset!==size) throw new Error('document_size_mismatch');
    complete=true;
    return bytes;
  }finally{clearTimeout(timer);if(!complete) await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export function createDocumentUploadHandler({base,service,origins,request=fetch,validate=validateDocumentBytes}){
  const admin={apikey:service,authorization:'Bearer '+service};
  const call=async(path,options={})=>{
    const response=await request(base+path,{...options,redirect:'error',signal:AbortSignal.timeout(20000)});
    if(!response.ok) throw new Error('backend_request_failed');
    return response;
  };
  const rpc=async(name,body,auth)=>{
    const response=await call('/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,authorization:auth,'content-type':'application/json'},body:JSON.stringify(body)});
    return await response.json();
  };
  return async req=>{
    const origin=req.headers.get('origin');
    const headers=new Headers({'content-type':'application/json','cache-control':'no-store','vary':'Origin','x-content-type-options':'nosniff'});
    if(origin&&origins.has(origin)){
      headers.set('access-control-allow-origin',origin);
      headers.set('access-control-allow-methods','POST, OPTIONS');
      headers.set('access-control-allow-headers','authorization, apikey, content-type, x-document-id, x-client-info');
    }
    const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
    if(origin&&!origins.has(origin)) return reply({error:'origin_not_allowed'},403);
    if(req.method==='OPTIONS') return new Response(null,{status:204,headers});
    if(req.method!=='POST') return reply({error:'method_not_allowed'},405);
    if(!base||!service) return reply({error:'not_configured'},503);
    const auth=req.headers.get('authorization')||'',id=req.headers.get('x-document-id')||'';
    if(!/^Bearer\s+\S+$/i.test(auth)) return reply({error:'not_authenticated'},401);
    if(!UUID.test(id)||req.headers.get('content-type')!=='application/octet-stream') return reply({error:'invalid_document_request'},400);
    const length=req.headers.get('content-length');
    if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX||Number(length)<1)) return reply({error:'document_size'},413);
    try{
      const userResponse=await request(base+'/auth/v1/user',{headers:{apikey:service,authorization:auth},redirect:'error',signal:AbortSignal.timeout(10000)});
      if(!userResponse.ok) return reply({error:'not_authenticated'},401);
      const user=await userResponse.json(),owner=String(user.id||'');
      if(!UUID.test(owner)) return reply({error:'not_authenticated'},401);
      const doc=await rpc('begin_chat_document_upload',{p_document:id},auth);
      if(!doc) return reply({error:'document_unavailable'},409);
      if(doc.id!==id||!Object.hasOwn(TYPES,doc.extension)||!Number.isSafeInteger(doc.size)||doc.size<1||doc.size>MAX||
        doc.path!==owner+'/doc-'+id+'.'+doc.extension||doc.mime!==TYPES[doc.extension]) return reply({error:'invalid_reservation'},409);
      if(length!==null&&Number(length)!==doc.size) return reply({error:'document_size_mismatch'},400);
      let bytes;
      try{bytes=await readExact(req,doc.size);}catch{return reply({error:'document_size_or_read'},400);}
      const checked=await validate(bytes,doc.extension);
      if(!checked.ok||checked.mime!==doc.mime||checked.size!==doc.size) return reply({error:'invalid_document_content'},422);
      if(await rpc('recheck_chat_document_upload',{p_document:id},auth)!==true) return reply({error:'document_forbidden'},403);
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      const hash=Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('');
      const path=doc.path.split('/').map(encodeURIComponent).join('/');
      await call('/storage/v1/object/chat-documents/'+path,{method:'POST',headers:{...admin,'content-type':doc.mime,'x-upsert':'false','cache-control':'no-store'},body:bytes});
      if(await rpc('recheck_chat_document_upload',{p_document:id},auth)!==true) return reply({error:'document_forbidden'},403);
      const confirmed=await rpc('confirm_chat_document_validation',{p_owner:owner,p_document:id,p_size:doc.size,p_mime:doc.mime,p_sha256:hash},admin.authorization);
      if(confirmed!==true) return reply({error:'document_confirmation_failed'},409);
      return reply({id,status:'validated'});
    }catch{
      // No automatic delete on an ambiguous network error: cleanup must claim the abandoned record.
      return reply({error:'document_upload_failed'},503);
    }
  };
}
