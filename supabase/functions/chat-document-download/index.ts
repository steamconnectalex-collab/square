import {createDocumentDownloadHandler} from './handler.mjs';
const base=Deno.env.get('SUPABASE_URL')??'';
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'';
const origins=new Set((Deno.env.get('APP_ORIGINS')??'').split(',').map(v=>v.trim()).filter(Boolean));
if(base==='https://shmpnhabverirlkgmjat.supabase.co') origins.add('https://square-chat-git-preview-isolated-paralelo-steamconnectalex-9536.vercel.app');
Deno.serve(createDocumentDownloadHandler({base,service,origins}));
