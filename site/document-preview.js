(()=>{'use strict';
const draft=window.SQ_DOCUMENT_DRAFT.createDocumentDraft(window.SQ_DOCUMENT_POLICY);
draft.setScope('local-review','example-channel');
const by=id=>document.getElementById(id), slot=by('document-draft'), input=by('document-files'), caption=by('document-caption'), status=by('review-status'), send=by('review-send'), reset=by('review-reset');
function render(){
 slot.innerHTML=window.SQ_DOCUMENT_DRAFT.renderDocumentDraft(draft.snapshot(),draft.busy);
 send.disabled=draft.busy||!draft.snapshot().length;
 input.disabled=draft.busy;reset.disabled=draft.busy;
}
input.addEventListener('change',async()=>{
 const pending=draft.add(input.files);input.value='';render();
 try{
  const result=await pending;
  const reasons={limit:'Limite de cinco documentos.',size:'Tamanho inválido: até 15 MiB.',type:'Formato não permitido.',name:'Nome de arquivo inválido.',signature:'Conteúdo incompatível com a extensão.',read:'Não foi possível ler o arquivo.'};
  status.textContent=[result.accepted?result.accepted+' documento(s) selecionado(s).':'',...Array.from(new Set(result.rejected)).map(reason=>reasons[reason]||'Não foi possível anexar.')].filter(Boolean).join(' ');
 }catch{status.textContent='Não foi possível verificar o arquivo.';}finally{render();}
});
slot.addEventListener('click',event=>{
 const button=event.target.closest('[data-remove-document]');
 if(!button||!draft.remove(Number(button.dataset.removeDocument)))return;
 status.textContent='Documento removido.';render();(slot.querySelector('[data-remove-document]')||input).focus();
});
reset.addEventListener('click',()=>{draft.clear();caption.value='';input.value='';status.textContent='Anexos removidos.';render();input.focus();});
send.addEventListener('click',()=>{
 const count=draft.snapshot().length;if(!count||draft.busy)return;
 status.textContent='Simulação concluída: '+count+' documento(s)'+(caption.value.trim()?' com legenda.':'.')+' Nenhum arquivo foi enviado.';
 draft.clear();caption.value='';render();input.focus();
});
render();
})();