// Session-scoped document publication. A retry after ambiguous publication reuses
// the exact same document set and caption, so it cannot duplicate the message.
(function(root){
'use strict';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function createDocumentSender({reserve,upload,publish}){
 let epoch=0,busy=false,pending=null;const uploaded=new Map();
 function clear(){epoch++;busy=false;pending=null;uploaded.clear();}
 function remove(id){if(busy||pending)return false;uploaded.delete(id);return true;}
 async function send({channel,items,caption,current=()=>true,onProgress=()=>{}}){
  if(busy||!UUID.test(channel)||!Array.isArray(items)||!items.length||items.length>5)throw Error('invalid_document_batch');
  if(new Set(items.map(x=>x.id)).size!==items.length)throw Error('invalid_document_batch');
  const generation=epoch,alive=()=>generation===epoch&&current();
  const assertCurrent=()=>{if(!alive())throw Error('document_scope_changed');};
  busy=true;
  try{
   assertCurrent();
   if(!pending){
    const ids=[];
    for(const [i,item] of items.entries()){
     assertCurrent();
     onProgress('Enviando documento '+(i+1)+' de '+items.length+'…');
     let id=uploaded.get(item.id);
     if(!id){
      id=await reserve({p_channel:channel,p_name:item.name,p_extension:item.extension,p_mime:item.mime,p_size:item.size});
      assertCurrent();
      if(!UUID.test(id))throw Error('invalid_document_reservation');
      const result=await upload(id,item.file);
      assertCurrent();
      if(result?.id!==id||result?.status!=='validated')throw Error('document_upload_unconfirmed');
      uploaded.set(item.id,id);
     }
     ids.push(id);
    }
    pending={channel,ids,caption:String(caption||'').trim().slice(0,2000),localIds:items.map(x=>x.id)};
   }else if(pending.channel!==channel||pending.localIds.length!==items.length||pending.localIds.some((id,i)=>id!==items[i].id))throw Error('document_pending_publication');
   assertCurrent();onProgress('Publicando mensagem…');
   const result=await publish({p_channel:pending.channel,p_documents:pending.ids.slice(),p_content:pending.caption});
   assertCurrent();
   if(!/^[1-9]\d*$/.test(String(result)))throw Error('document_publication_unconfirmed');
   const sent={id:String(result),caption:pending.caption};
   clear();return sent;
  }finally{if(generation===epoch)busy=false;}
 }
 return {send,clear,remove,get busy(){return busy;},get pending(){return !!pending;}};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createDocumentSender;else root.createDocumentSender=createDocumentSender;
})(typeof window!=='undefined'?window:globalThis);
