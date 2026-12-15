// Authenticated download proxy. Never sign public URLs or trust a client-supplied object path.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES=Object.freeze({pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',zip:'application/zip'});
const MAX=15*1024*1024;
async function readExact(response,size){
  if(!response.body) throw Error('missing_document');
  const reader=response.body.getReader(), bytes=new Uint8Array(size);
  let offset=0,complete=false;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done) break;
      if(offset+value.byteLength>size) throw Error('size_mismatch');
      bytes.set(value,offset);offset+=value.byteLength;
    }
    if(offset!==size) throw Error('size_mismatch');
    complete=true;
    return bytes;
  }finally{if(!complete) await reader.cancel().catch(()=>{});reader.releaseLock();}
}
function valid(doc,id){
  return doc&&doc.id===id&&UUID.test(doc.owner)&&Object.hasOwn(TYPES,doc.extension)&&doc.mime===TYPES[doc.extension]
    &&doc.path===doc.owner+'/doc-'+id+'.'+doc.extension&&Number.isSafeInteger(doc.size)&&doc.size>=1&&doc.size<=MAX
    &&typeof doc.sha256==='string'&&/^[0-9a-f]{64}$/.test(doc.sha256)&&typeof doc.name==='string'&&doc.name.length<=180
    &&doc.name.toLowerCase().endsWith('.'+doc.extension)&&!/[\u0000-\u001f\u007f/\\]/.test(doc.name);
}
export function createDocumentDownloadHandler({base,service,origins,request=fetch}){
  const admin={apikey:service,authorization:'Bearer '+service};
  async function authorize(id,auth){
    const response=await request(base+'/rest/v1/rpc/authorize_chat_document_download',{method:'POST',headers:{apikey:service,authorization:auth,'content-type':'application/json'},body:JSON.stringify({p_document:id}),redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!response.ok) throw Error('authorization_failed');
    return await response.json();
  }
  return async req=>{
    const origin=req.headers.get('origin');
    const headers=new Headers({'cache-control':'no-store','vary':'Origin','x-content-type-options':'nosniff','content-type':'application/json'});
    if(origin&&origins.has(origin)){
      headers.set('access-control-allow-origin',origin);
      headers.set('access-control-allow-methods','GET, OPTIONS');
      headers.set('access-control-allow-headers','authorization, apikey, x-document-id, x-client-info');
      headers.set('access-control-expose-headers','content-disposition, content-length');
    }
    const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
    if(origin&&!origins.has(origin)) return reply({error:'origin_not_allowed'},403);
    if(req.method==='OPTIONS') return new Response(null,{status:204,headers});
    if(req.method!=='GET') return reply({error:'method_not_allowed'},405);
    if(!base||!service) return reply({error:'not_configured'},503);
    const auth=req.headers.get('authorization')||'',id=req.headers.get('x-document-id')||'';
    if(!/^Bearer\s+\S+$/i.test(auth)) return reply({error:'not_authenticated'},401);
    if(!UUID.test(id)) return reply({error:'invalid_document_request'},400);
    try{
      const user=await request(base+'/auth/v1/user',{headers:{apikey:service,authorization:auth},redirect:'error',signal:AbortSignal.timeout(10000)});
      if(!user.ok||!UUID.test(String((await user.json()).id||''))) return reply({error:'not_authenticated'},401);
      const doc=await authorize(id,auth);
      if(!valid(doc,id)) return reply({error:'document_unavailable'},404);
      const path=doc.path.split('/').map(encodeURIComponent).join('/');
      const object=await request(base+'/storage/v1/object/authenticated/chat-documents/'+path,{headers:admin,redirect:'error',signal:AbortSignal.timeout(30000)});
      if(!object.ok) return reply({error:'document_unavailable'},404);
      const len=object.headers.get('content-length');
      if(len!==null&&(!/^\d+$/.test(len)||Number(len)!==doc.size)) return reply({error:'document_integrity'},409);
      const bytes=await readExact(object,doc.size);
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
      if(hash!==doc.sha256) return reply({error:'document_integrity'},409);
      const fresh=await authorize(id,auth);
      if(!valid(fresh,id)||fresh.path!==doc.path||fresh.sha256!==doc.sha256||fresh.size!==doc.size||fresh.name!==doc.name||fresh.mime!==doc.mime) return reply({error:'document_unavailable'},404);
      // Force save, never inline rendering. No storage URL or secret is returned.
      const encoded=encodeURIComponent(doc.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
      headers.set('content-type','application/octet-stream');
      headers.set('content-disposition','attachment; filename="shiqi-document.'+doc.extension+'"; filename*=UTF-8\'\''+encoded);
      headers.set('content-length',String(bytes.byteLength));
      headers.set('content-security-policy',"default-src 'none'; sandbox");
      return new Response(bytes,{status:200,headers});
    }catch{return reply({error:'document_download_failed'},503);}
  };
}
