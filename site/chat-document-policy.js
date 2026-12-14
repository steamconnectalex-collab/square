// Local document preflight only. Do not authorize uploads with this module.
// Server-side validation and private storage authorization are required before activation.
(function(root){
  'use strict';
  const MAX_BYTES=15*1024*1024;
  const TYPES=Object.freeze({
    pdf:Object.freeze(['application/pdf']),
    docx:Object.freeze(['application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
    xlsx:Object.freeze(['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']),
    pptx:Object.freeze(['application/vnd.openxmlformats-officedocument.presentationml.presentation']),
    zip:Object.freeze(['application/zip','application/x-zip-compressed'])
  });
  const ARCHIVE_MIMES=new Set(['application/zip','application/x-zip-compressed']);
  const GENERIC_MIMES=new Set(['','application/octet-stream']);
  function metadata(file){
    if(!file || typeof file.name!=='string') return {ok:false,reason:'name'};
    const name=file.name.normalize('NFC').trim();
    if(!name || name.length>180 || /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]/.test(name) || name.startsWith('.') || name.endsWith('.') || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) return {ok:false,reason:'name'};
    const ext=name.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
    if(!ext || !Object.hasOwn(TYPES,ext)) return {ok:false,reason:'type'};
    // A misleading executable/script suffix before the final extension is rejected.
    if(/\.(exe|com|bat|cmd|msi|scr|ps1|js|jse|vbs|vbe|hta|html?|svg|jar|lnk|reg|dll|docm|xlsm|pptm)\./i.test(name)) return {ok:false,reason:'name'};
    if(!Number.isSafeInteger(file.size) || file.size<=0 || file.size>MAX_BYTES) return {ok:false,reason:'size'};
    const mime=typeof file.type==='string'?file.type.toLowerCase():'';
    if(!TYPES[ext].includes(mime) && !GENERIC_MIMES.has(mime) && !(ext!=='pdf' && ARCHIVE_MIMES.has(mime))) return {ok:false,reason:'type'};
    return {ok:true,name,extension:ext,mime:TYPES[ext][0],size:file.size};
  }
  async function inspect(file){
    const info=metadata(file);
    if(!info.ok) return info;
    try{
      const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());
      const starts=(signature)=>signature.every((value,index)=>bytes[index]===value);
      const pdf=starts([0x25,0x50,0x44,0x46,0x2d]) && bytes.length>=8 && /^[12]\.[0-9]$/.test(String.fromCharCode(...bytes.slice(5,8)));
      const zip=starts([0x50,0x4b,0x03,0x04]);
      const emptyZip=starts([0x50,0x4b,0x05,0x06]);
      if(info.extension==='pdf'?!pdf:!(zip||(info.extension==='zip'&&emptyZip))) return {ok:false,reason:'signature'};
      return info;
    }catch{ return {ok:false,reason:'read'}; }
  }
  const policy=Object.freeze({MAX_BYTES,TYPES,metadata,inspect});
  if(typeof module!=='undefined' && module.exports) module.exports=policy;
  else root.SQ_DOCUMENT_POLICY=policy;
})(typeof window!=='undefined'?window:globalThis);
