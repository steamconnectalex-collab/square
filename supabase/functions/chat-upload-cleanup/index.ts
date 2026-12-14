// Delete only expired, exclusively claimed upload reservations belonging to the caller.
// Never accept object paths or user IDs from request bodies.
const base = Deno.env.get("SUPABASE_URL") ?? "";
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const allowed = new Set((Deno.env.get("APP_ORIGINS") ?? "https://shiqi.com.br,https://www.shiqi.com.br").split(",").map(v=>v.trim()).filter(Boolean));
if (base === "https://shmpnhabverirlkgmjat.supabase.co") allowed.add("https://square-chat-git-preview-isolated-paralelo-steamconnectalex-9536.vercel.app");
const adminHeaders = {apikey:service,authorization:"Bearer "+service,"content-type":"application/json"};
async function adminRpc(name: string, body: Record<string,unknown>) {
  const r = await fetch(base+"/rest/v1/rpc/"+name,{method:"POST",headers:adminHeaders,body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  if (!r.ok) throw new Error("cleanup_rpc_failed");
  const text = await r.text(); return text ? JSON.parse(text) : null;
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const headers = new Headers({"content-type":"application/json","cache-control":"no-store","vary":"Origin"});
  if (origin && allowed.has(origin)) {
    headers.set("access-control-allow-origin",origin);
    headers.set("access-control-allow-headers","authorization, apikey, content-type, x-client-info");
    headers.set("access-control-allow-methods","POST, OPTIONS");
  }
  const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if (origin && !allowed.has(origin)) return reply({error:"origin_not_allowed"},403);
  if (req.method==="OPTIONS") return new Response(null,{status:204,headers});
  if (req.method!=="POST") return reply({error:"method_not_allowed"},405);
  if (!base || !service) return reply({error:"not_configured"},503);
  const auth=req.headers.get("authorization") ?? "";
  if (!/^Bearer\s+\S+$/i.test(auth)) return reply({error:"not_authenticated"},401);
  try {
    const userResponse=await fetch(base+"/auth/v1/user",{headers:{apikey:service,authorization:auth},signal:AbortSignal.timeout(15000)});
    if (!userResponse.ok) return reply({error:"not_authenticated"},401);
    const user=await userResponse.json();
    const owner=String(user.id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(owner)) return reply({error:"not_authenticated"},401);
    const rows=await adminRpc("claim_expired_chat_uploads",{p_owner:owner});
    if (!Array.isArray(rows)) throw new Error("invalid_claim_response");
    const paths=rows.map(x=>typeof x==="string"?x:x?.claim_expired_chat_uploads);
    if (paths.some(p=>typeof p!=="string" || !p.startsWith(owner+"/draft-") || !/^[0-9a-f-]{36}\/draft-[0-9a-f-]{36}\.(jpg|gif)$/i.test(p))) throw new Error("invalid_claim_path");
    if (!paths.length) return reply({removed:0});
    const removed=await fetch(base+"/storage/v1/object/attachments",{method:"DELETE",headers:adminHeaders,body:JSON.stringify({prefixes:paths}),signal:AbortSignal.timeout(30000)});
    if (!removed.ok) throw new Error("storage_remove_failed");
    // Storage returns the deleted object list (possibly empty if already absent).
    const result=await removed.json();
    if (!Array.isArray(result)) throw new Error("invalid_storage_response");
    for (const path of paths) await adminRpc("finish_expired_chat_upload",{p_owner:owner,p_path:path});
    return reply({removed:paths.length});
  } catch {
    // Leases expire and failed claims can be retried. Never return sensitive paths.
    return reply({error:"cleanup_retry_later"},503);
  }
});
