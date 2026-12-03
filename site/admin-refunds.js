(function(){
'use strict';
let adminRoot=null, boundRoot=null;const $=id=>adminRoot&&adminRoot.querySelector('#'+id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let rows=[], selected=null;
function token(){try{return JSON.parse(localStorage.getItem('sq.session')||'{}').access_token||''}catch(_){return ''}}
async function call(action,extra={}){const c=window.SQ_CONFIG||{},t=token();if(!c.SUPABASE_URL||!c.SUPABASE_KEY)throw Error('Configuração da API não encontrada.');if(!t){window.location.replace('/');throw Error('Entre na sua conta para continuar.')}const r=await fetch(c.SUPABASE_URL+'/functions/v1/mercadopago',{method:'POST',headers:{'content-type':'application/json',apikey:c.SUPABASE_KEY,authorization:'Bearer '+t},body:JSON.stringify({action,...extra}),cache:'no-store'});const d=await r.json().catch(()=>({}));if(r.status===401)throw Error('Sua sessão expirou. Entre novamente para continuar.');if(r.status===403)throw Error('Acesso administrativo não autorizado para esta conta.');if(!r.ok)throw Error(d.message||d.error||'Falha ao consultar o servidor.');return d}
function showError(m){$('error').hidden=!m;$('error').textContent=m||''}
function date(v){return v?new Date(v).toLocaleString('pt-BR'):'—'}
function money(v){return Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}
function statusLabel(s){return ({pending_review:'Aguardando análise',approved:'Aprovado',denied:'Negado',processing:'Em processamento',refunded:'Reembolsado',failed:'Falha'})[s]||s}
function renderStats(){
 const pending=rows.filter(x=>x.status==='pending_review').length,
 approved=rows.filter(x=>['approved','processing','refunded'].includes(x.status)).length,
 denied=rows.filter(x=>x.status==='denied').length,
 repeat=rows.filter(x=>x.user_request_count>1).length,
 overdue=rows.filter(x=>x.status==='pending_review'&&Date.parse(x.review_deadline_at)<Date.now()).length;
 $('stats').innerHTML=[['Na fila',pending],['Aprovados / em andamento',approved],['Negados',denied],['Prazo excedido',overdue],['Com solicitações repetidas',repeat]].map(x=>'<div class="stat"><span>'+x[0]+'</span><strong>'+x[1]+'</strong></div>').join('');
 if($('overview-open'))$('overview-open').textContent=pending;
 if($('overview-approved'))$('overview-approved').textContent=approved;
 if($('overview-denied'))$('overview-denied').textContent=denied;
 const total=Math.max(1,pending+approved+denied);
 const bars=$('overview-bars');
 if(bars)bars.innerHTML=Array.from({length:7},(_,i)=>{const v=[pending,approved,denied][i%3];const h=Math.max(8,Math.round(v/total*100));return '<span style="height:'+h+'%;opacity:'+(0.45+i*.07)+'"></span>'}).join('');
}

function filtered(){const q=$('search').value.trim().toLowerCase(),s=$('status').value;return rows.filter(x=>(s==='all'||x.status===s)&&(!q||[x.username,x.display_name,x.id,x.reason].join(' ').toLowerCase().includes(q)))}
function render(){renderStats();const data=filtered();$('queue').innerHTML=data.length?data.map(x=>'<article class="request"><div><h3>'+esc(x.display_name||x.username||'Conta Shiqi')+' <span class="chip">'+esc(x.username||'sem usuário')+'</span></h3><p>'+esc(x.reason)+'</p><div class="meta"><span class="chip">'+esc(statusLabel(x.status))+'</span><span class="chip">'+esc(x.plan_code==='turbo'?'Turbo':'Plano não identificado')+' · '+esc(x.billing_period==='year'?'Anual':'Mensal')+' · '+money(x.amount)+'</span><span class="chip">'+esc(x.request_type==='legal_withdrawal'?'Dentro de 7 dias do pagamento':'Solicitação comercial')+'</span><span class="chip">'+x.user_request_count+' solicitações no histórico</span><span class="chip '+(x.user_request_count>1?'warn':'')+'">'+x.prior_approved_count+' aprovadas / '+x.prior_denied_count+' negadas</span></div><p>Solicitado: '+date(x.requested_at)+' · Prazo de análise: '+date(x.review_deadline_at)+'</p></div><div class="actions"><button class="button secondary" data-open="'+x.id+'">Analisar</button></div></article>').join(''):'<div class="empty">Nenhuma solicitação encontrada.</div>'}
function detail(x){
  selected=x;
  const legal=x.request_type==='legal_withdrawal';
  const actions=x.status==='pending_review'
    ? '<button class="button primary" id="approve">Aprovar</button><button class="button secondary" id="deny">Negar</button>'
    : (['approved','failed'].includes(x.status)?'<button class="button primary" id="process-refund">Processar reembolso</button>':'');
  $('detail').hidden=false;
  $('detail').innerHTML='<div class="detail-head"><div><h2>Análise da solicitação</h2><p class="muted">'+esc(x.id)+'</p></div><button class="close" id="close">×</button></div>'+
  '<dl><div><dt>Usuário</dt><dd>'+esc(x.display_name||'—')+' (@'+esc(x.username||'—')+')</dd></div>'+
  '<div><dt>Conta criada</dt><dd>'+date(x.account_created_at)+'</dd></div>'+
  '<div><dt>Plano / valor</dt><dd>Turbo · '+esc(x.billing_period==='year'?'Anual':'Mensal')+' · '+money(x.amount)+'</dd></div>'+
  '<div><dt>Assinatura</dt><dd>'+date(x.subscription_created_at)+'</dd></div>'+
  '<div><dt>Pagamento original</dt><dd>'+esc(x.payment_id||'—')+'</dd></div>'+
  '<div><dt>Tipo de solicitação</dt><dd>'+(legal?'Prazo legal de arrependimento':'Comercial')+'</dd></div>'+
  '<div><dt>Solicitações anteriores</dt><dd>'+x.prior_request_count+'</dd></div>'+
  '<div><dt>Decisões anteriores</dt><dd>'+x.prior_approved_count+' aprovadas · '+x.prior_denied_count+' negadas</dd></div>'+
  '<div><dt>Pagamentos aprovados</dt><dd>'+x.approved_payment_count+'</dd></div>'+
  '<div><dt>Valor aprovado histórico</dt><dd>'+money(x.approved_payment_total)+'</dd></div></dl>'+
  '<h3>Justificativa do usuário</h3><p>'+esc(x.reason)+'</p><h3>Histórico de pagamentos</h3>'+
  ((x.payment_history||[]).map(p=>'<div class="history"><b>'+esc(p.status)+'</b><p>'+date(p.approved_at||p.created_at)+' · '+money(p.amount)+'</p><p class="muted">ID: '+esc(p.id)+'</p></div>').join('')||'<p class="muted">Nenhum pagamento localizado.</p>')+'<h3>Solicitações anteriores</h3>'+
  (x.history||[]).map(h=>'<div class="history"><b>'+esc(statusLabel(h.status))+'</b><p>'+date(h.requested_at)+' · '+money(h.amount)+'</p><p>'+esc(h.decision_reason||h.reason||'')+'</p></div>').join('')+
  '<h3>Eventos de auditoria</h3>'+
  ((x.audit_events||[]).map(h=>'<div class="history"><b>'+esc(h.event_type)+'</b><p>'+date(h.created_at)+' · '+esc(h.actor_user_id||'Sistema')+'</p><p>'+esc(h.reason||'')+'</p><p class="muted">'+esc(JSON.stringify(h.details||{}))+'</p></div>').join('')||'<p class="muted">Nenhum evento registrado.</p>')+
  '<h3>Motivo da decisão administrativa</h3><textarea id="decision-reason" placeholder="Obrigatório para negar; registre a análise e os fatos considerados."></textarea>'+
  '<div class="actions">'+actions+'</div>'+
  '<p class="muted">Toda solicitação é decidida exclusivamente pelo administrador. A decisão é registrada na auditoria. O reembolso financeiro é uma etapa posterior e só pode ser iniciado após aprovação.</p>';
  $('close').onclick=()=>$('detail').hidden=true;
  if($('approve'))$('approve').onclick=()=>decide('approved');
  if($('deny'))$('deny').onclick=()=>decide('denied');
  if($('process-refund'))$('process-refund').onclick=processRefund;
}
async function decide(decision){const reason=$('decision-reason').value.trim();if(decision==='denied'&&reason.length<5){alert('Informe o motivo da negativa.');return}if(!confirm(decision==='approved'?'Registrar aprovação desta solicitação?':'Registrar negativa desta solicitação?'))return;try{await call('admin_refund_decide',{request_id:selected.id,decision,decision_reason:reason});$('detail').hidden=true;await load()}catch(e){showError(e.message)}}
async function processRefund(){if(!confirm('Enviar a solicitação de reembolso aprovada ao Mercado Pago?'))return;try{const result=await call('admin_refund_process',{request_id:selected.id});$('detail').hidden=true;await load();showError(result.status==='refunded'?'Reembolso confirmado pelo Mercado Pago.':'Reembolso enviado; aguardando confirmação do Mercado Pago.')}catch(e){showError(e.message)}}
const COUNTRY={
 BR:['Brasil','🇧🇷',[355,322]],PT:['Portugal','🇵🇹',[493,177]],US:['Estados Unidos','🇺🇸',[220,155]],CA:['Canadá','🇨🇦',[225,100]],
 AR:['Argentina','🇦🇷',[338,380]],CL:['Chile','🇨🇱',[322,365]],MX:['México','🇲🇽',[270,225]],GB:['Reino Unido','🇬🇧',[488,143]],
 ES:['Espanha','🇪🇸',[494,188]],FR:['França','🇫🇷',[508,166]],DE:['Alemanha','🇩🇪',[526,151]],IT:['Itália','🇮🇹',[530,180]],
 AO:['Angola','🇦🇴',[520,300]],MZ:['Moçambique','🇲🇿',[562,337]],IN:['Índia','🇮🇳',[682,242]],JP:['Japão','🇯🇵',[810,194]],
 ZZ:['Outros países','🌐',null]
};
function switchTab(name){
 ['overview','antifraud','origins'].forEach(k=>{const view=$('admin-view-'+k);if(view)view.hidden=k!==name;});
 adminRoot.querySelectorAll('[data-admin-tab].admin-tab').forEach(b=>b.classList.toggle('active',b.dataset.adminTab===name));
 if(name==='origins'&&!originsLoaded)loadOrigins();
}
let originsLoaded=false,originsLoading=false;
async function loadOrigins(){
 if(originsLoading)return;originsLoading=true;
 const map=$('origin-map'),list=$('origin-list');
 if(map)map.innerHTML='<div class="origin-map-empty">Carregando distribuição…</div>';
 try{
  const d=await call('admin_signup_origins'), data=d.origins||[], byCountry=new Map();
  data.forEach(r=>{const code=String(r.country_code||'').toUpperCase();if(!code)return;const cur=byCountry.get(code)||{code,total:0,regions:[]};cur.total+=Number(r.signup_count||0);if(r.region_name)cur.regions.push({name:r.region_name,count:Number(r.signup_count||0)});byCountry.set(code,cur);});
  const countries=[...byCountry.values()].sort((a,b)=>b.total-a.total), total=countries.reduce((n,c)=>n+c.total,0);
  if($('origin-total'))$('origin-total').textContent=total.toLocaleString('pt-BR');
  if($('overview-origins'))$('overview-origins').textContent=total.toLocaleString('pt-BR');
  if($('overview-origin-countries'))$('overview-origin-countries').textContent=countries.length;
  if($('origin-updated'))$('origin-updated').textContent=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  if(list)list.innerHTML=countries.length?countries.map(c=>{const info=COUNTRY[c.code]||[c.code,'🌐',null],regions=c.regions.sort((a,b)=>b.count-a.count).slice(0,2).map(x=>esc(x.name)+' ('+x.count+')').join(' · ');return '<div class="origin-row"><span class="origin-flag">'+info[1]+'</span><div><strong>'+esc(info[0])+'</strong><small>'+ (regions||'Região não informada')+'</small></div><b>'+c.total.toLocaleString('pt-BR')+'</b></div>'}).join(''):'<div class="origin-map-empty">Ainda não há cadastros com origem informada. Os novos registros aparecerão aqui.</div>';
  const points=countries.filter(c=>COUNTRY[c.code]&&COUNTRY[c.code][2]), max=Math.max(1,...points.map(c=>c.total));
  const shapes='<path class="land" d="M91 91l38-33 72-9 37 24 12 35-18 24-33 4-18 29-34 3-13 29-29-13-11-32-27-17z M221 216l34 9 23 34-3 39-22 34-14 50-21-19-6-50-20-37 7-38z M425 92l44-26 67 8 23 25-12 21-41 2-20 24-34-5-20-21z M466 165l34-17 40 11 19 30-14 20-30-2-20 21-22-17z M515 220l38-20 57 13 20 28-14 27-38 8-13 34-28 10-17-32-20-23z M650 107l62-22 90 18 42 39-15 35-51 6-28 30-44-7-29-36-34-18z M758 253l42-15 46 20 18 33-29 20-53-6-29-24z M850 337l24-9 18 16-14 19-26-5z"/>';
  const grid='<path class="graticule" d="M35 120H965M35 190H965M35 260H965M35 330H965M150 45V415M300 45V415M450 45V415M600 45V415M750 45V415M900 45V415"/>';
  const dots=points.map(c=>{const [x,y]=COUNTRY[c.code][2],r=4+Math.min(9,Math.sqrt(c.total/max)*9);return '<circle class="map-glow" cx="'+x+'" cy="'+y+'" r="'+(r*2.7)+'"/><circle class="map-point" cx="'+x+'" cy="'+y+'" r="'+r+'"><title>'+esc(COUNTRY[c.code][0])+': '+c.total+'</title></circle>'}).join('');
  if(map)map.innerHTML='<svg viewBox="0 0 1000 460" role="img" aria-label="Mapa de origem dos cadastros por país">'+grid+shapes+dots+'</svg>';
  originsLoaded=true;
 }catch(e){if(map)map.innerHTML='<div class="origin-map-empty">Não foi possível carregar a origem dos cadastros.</div>';if(list)list.innerHTML='<div class="origin-map-empty">'+esc(e.message)+'</div>';originsLoaded=false;}finally{originsLoading=false;}
}
async function load(){if(!$('queue'))return;showError('');$('access').hidden=true;$('queue').innerHTML='<div class="empty">Carregando…</div>';try{const d=await call('admin_refund_dashboard');$('admin-modal-loading').hidden=true;$('admin-shell').hidden=false;rows=d.requests||[];render();loadOrigins()}catch(e){$('admin-modal-loading').hidden=true;$('admin-shell').hidden=false;if(/admin|forbidden|unauthorized/i.test(e.message))$('access').hidden=false;showError(e.message);$('queue').innerHTML='<div class="empty">Não foi possível carregar a fila.</div>'}}
function bind(){if(boundRoot===adminRoot)return;boundRoot=adminRoot;$('refresh').onclick=load;$('search').oninput=render;$('status').onchange=render;$('queue').onclick=e=>{const b=e.target.closest('[data-open]');if(b){const x=rows.find(r=>r.id===b.dataset.open);if(x)detail(x)}};adminRoot.addEventListener('click',e=>{const b=e.target.closest('[data-admin-tab]');if(b)switchTab(b.dataset.adminTab)})}
window.SQ_ADMIN={open(){adminRoot=document.getElementById('admin-modal-root');if(!adminRoot)return;originsLoaded=false;const loading=$('admin-modal-loading');if(loading)loading.hidden=false;bind();switchTab('overview');load()},close(){adminRoot=null;boundRoot=null}};
})();