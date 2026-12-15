// Cleanup is bounded and owner-scoped. Only a claimed database record supplies an object path.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createDocumentCleanupHandler({base,service,origins,request=fetch}){
  const admin={apikey:service,authorization:'Bearer '+service,'content-type':'application/json'};
  async function rpc(name,body){
    const response=await request(base+'/rest/v1/rpc/'+name,{method:'POST',headers:admin,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!response.ok) throw Error('cleanup_rpc_failed');
    return await response.json();
  }
  return async req=>{
    const origin=req.headers.get('origin');
    const headers=new Headers({'content-type':'application/json','cache-control':'no-store','vary':'Origin'});
    if(origin&&origins.has(origin)){
      headers.set('access-control-allow-origin',origin);
      headers.set('access-control-allow-methods','POST, OPTIONS');
      headers.set('access-control-allow-headers','authorization, apikey, content-type, x-client-info');
    }
    const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
    if(origin&&!origins.has(origin)) return reply({error:'origin_not_allowed'},403);
    if(req.method==='OPTIONS') return new Response(null,{status:204,headers});
    if(req.method!=='POST') return reply({error:'method_not_allowed'},405);
    if(!base||!service) return reply({error:'not_configured'},503);
    const auth=req.headers.get('authorization')||'';
    if(!/^Bearer\s+\S+$/i.test(auth)) return reply({error:'not_authenticated'},401);
    try{
      const user=await request(base+'/auth/v1/user',{headers:{apikey:service,authorization:auth},redirect:'error',signal:AbortSignal.timeout(10000)});
      if(!user.ok) return reply({error:'not_authenticated'},401);
      const owner=String((await user.json()).id||'');
      if(!UUID.test(owner)) return reply({error:'not_authenticated'},401);
      const claims=await rpc('claim_chat_document_cleanup',{p_owner:owner});
      if(!Array.isArray(claims)||claims.length>20) throw Error('invalid_claims');
      const unique=new Set();
      for(const row of claims){
        if(!row||!UUID.test(row.id)||!UUID.test(row.claim)||typeof row.object_path!=='string'||
          !['pdf','docx','xlsx','pptx','zip'].some(ext=>row.object_path===owner+'/doc-'+row.id+'.'+ext)||
          unique.has(row.id)) throw Error('invalid_claim');
        unique.add(row.id);
      }
      if(!claims.length) return reply({removed:0});
      const removed=await request(base+'/storage/v1/object/chat-documents',{method:'DELETE',headers:admin,body:JSON.stringify({prefixes:claims.map(row=>row.object_path)}),redirect:'error',signal:AbortSignal.timeout(30000)});
      if(!removed.ok||!Array.isArray(await removed.json())) throw Error('cleanup_storage_failed');
      let count=0;
      for(const row of claims){
        if(await rpc('finish_chat_document_cleanup',{p_owner:owner,p_document:row.id,p_claim:row.claim})===true) count++;
      }
      return reply({removed:count,pending:claims.length-count});
    }catch{return reply({error:'cleanup_retry_later'},503);}
  };
}
