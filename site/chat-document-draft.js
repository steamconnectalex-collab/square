// Reusable local draft: no upload, object URL, rendering of file contents, or persistence.
(function(root){
'use strict';
function createDocumentDraft(policy){
  const items=[];let epoch=0,scope=null,adding=false,serial=0;
  function clear(){epoch++;adding=false;items.length=0;}
  function setScope(owner,channel){const next=owner&&channel?JSON.stringify([owner,channel]):null;if(next!==scope){clear();scope=next;}}
  async function add(files){
    if(!scope||adding)return {accepted:0,rejected:['busy']};
    const generation=epoch,rejected=[];let accepted=0;adding=true;
    try{
      for(const file of Array.from(files||[])){
        if(generation!==epoch)break;
        if(items.length>=5){rejected.push('limit');break;}
        const result=await policy.inspect(file);
        if(generation!==epoch)break;
        if(!result.ok){rejected.push(result.reason);continue;}
        items.push({id:++serial,file,name:result.name,extension:result.extension,mime:result.mime,size:result.size});accepted++;
      }
      return {accepted:generation===epoch?accepted:0,rejected};
    }finally{if(generation===epoch)adding=false;}
  }
  function remove(id){if(adding)return false;const i=items.findIndex(item=>item.id===id);if(i<0)return false;items.splice(i,1);return true;}
  return {setScope,clear,add,remove,snapshot:()=>items.map(item=>({...item})),get busy(){return adding;}};
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function formatSize(n){return n<1024?n+' B':n<1048576?(n/1024).toLocaleString('pt-BR',{maximumFractionDigits:1})+' KiB':(n/1048576).toLocaleString('pt-BR',{maximumFractionDigits:1})+' MiB';}
function renderDocumentDraft(items,busy=false){
  if(!items.length&&!busy)return '';
  return '<section class="doc-draft" aria-label="Documentos anexados"><header class="doc-draft-head"><b>Documentos · '+items.length+'/5</b><span role="status">'+(busy?'Verificando arquivos…':'Prontos para enviar')+'</span></header><ul class="doc-draft-list">'+items.map(item=>'<li class="doc-draft-item"><span class="doc-draft-icon" aria-hidden="true">'+esc(item.extension.toUpperCase())+'</span><div class="doc-draft-info"><b dir="auto" title="'+esc(item.name)+'">'+esc(item.name)+'</b><small>'+esc(formatSize(item.size))+'</small></div><button type="button" class="doc-draft-remove" data-remove-document="'+esc(item.id)+'" aria-label="Remover '+esc(item.name)+'" '+(busy?'disabled':'')+'>×</button></li>').join('')+'</ul></section>';
}
const api={createDocumentDraft,renderDocumentDraft,formatSize};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SQ_DOCUMENT_DRAFT=api;
})(typeof window!=='undefined'?window:globalThis);
