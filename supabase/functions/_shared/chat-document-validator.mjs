// Server-only, conservative structural preflight. Not a malware scanner or full PDF/OOXML parser.
// Never render or extract untrusted documents on the server; decompression is bounded and discarded.
const MAX_FILE = 15 * 1024 * 1024;
const MAX_EXPANDED = 60 * 1024 * 1024;
const MAX_ENTRY = 20 * 1024 * 1024;
const MAX_ENTRIES = 1000;
const TYPES = Object.freeze({
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip'
});
const fail = reason => { throw new Error(reason); };
const ascii = (bytes, start, end) => Array.from(bytes.subarray(start,end), x => String.fromCharCode(x)).join('');
const crcTable = Uint32Array.from({length:256},(_,i)=>{
  for(let j=0;j<8;j++) i=(i&1)?(0xedb88320^(i>>>1)):(i>>>1);
  return i>>>0;
});
function crcUpdate(crc, bytes){
  for(const byte of bytes) crc=crcTable[(crc^byte)&255]^(crc>>>8);
  return crc>>>0;
}
function safeName(raw, flags){
  if(!raw.length || raw.length>512) fail('zip_name');
  if(!(flags&2048) && raw.some(x=>x>127)) fail('zip_encoding');
  let name;
  try {name=new TextDecoder('utf-8',{fatal:true}).decode(raw).normalize('NFC');}
  catch {fail('zip_encoding');}
  const parts=name.replace(/\/$/,'').split('/');
  if(parts.some(p=>!p || p==='.' || p==='..' || p.length>180 || /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069<>:"\\|?*]/.test(p) || /[ .]$/.test(p) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p))) fail('zip_name');
  if(/\.(exe|com|bat|cmd|msi|scr|ps1|js|jse|vbs|vbe|hta|html?|svg|jar|lnk|reg|dll|docm|xlsm|pptm|zip|rar|7z|gz|tar|iso|apk|docx|xlsx|pptx)(?:\/|$)/i.test(name)) fail('zip_unsafe_entry');
  return name;
}
function inspectPdf(bytes){
  if(bytes.length<32 || !/^%PDF-[12]\.[0-9][\r\n]/.test(ascii(bytes,0,12))) fail('pdf_header');
  const tailStart=Math.max(0,bytes.length-4096);
  const tail=ascii(bytes,tailStart,bytes.length);
  const end=tail.match(/startxref[\t\r\n ]+(\d{1,10})[\t\r\n ]+%%EOF[\t\r\n ]*$/);
  if(!end) fail('pdf_trailer');
  const xref=Number(end[1]);
  if(xref<9 || xref>=tailStart+end.index) fail('pdf_xref');
  const head=ascii(bytes,xref,Math.min(xref+4096,bytes.length));
  if(!/^xref[\t\r\n ]/.test(head) && !(/^\d+[\t ]+\d+[\t ]+obj\b/.test(head) && /\/Type\s*\/XRef\b/.test(head.split(/\bstream\b/)[0]))) fail('pdf_xref');
}
function inspectZip(bytes, ext){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength), n=bytes.length;
  const bounds=(p,len)=>{if(!Number.isSafeInteger(p)||p<0||len<0||p+len>n) fail('zip_bounds');};
  const u16=p=>{bounds(p,2);return view.getUint16(p,true);};
  const u32=p=>{bounds(p,4);return view.getUint32(p,true);};
  let eocd=-1;
  for(let p=n-22;p>=Math.max(0,n-65557);p--){
    if(u32(p)===0x06054b50 && p+22+u16(p+20)===n){eocd=p;break;}
  }
  if(eocd<0) fail('zip_directory');
  const entries=u16(eocd+10), dirSize=u32(eocd+12), dir=u32(eocd+16);
  if(u16(eocd+4)||u16(eocd+6)||u16(eocd+8)!==entries||entries>MAX_ENTRIES||dir+dirSize!==eocd) fail('zip_directory');
  if(!entries && (ext!=='zip'||dir!==0||dirSize!==0)) fail('zip_empty');
  const names=new Set(), ranges=[], records=[];
  let p=dir,total=0;
  for(let i=0;i<entries;i++){
    if(p+46>eocd||u32(p)!==0x02014b50) fail('zip_directory');
    const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),compressed=u32(p+20),size=u32(p+24);
    const nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),disk=u16(p+34),attrs=u32(p+38),local=u32(p+42);
    if(p+46+nl+xl+cl>eocd || disk || (flags&~0x080e) || ![0,8].includes(method) || (method===0 && compressed!==size)) fail('zip_unsupported');
    const kind=(attrs>>>16)&0xf000;
    if(kind!==0 && kind!==0x8000 && kind!==0x4000) fail('zip_special_entry');
    total+=size;
    if(size>MAX_ENTRY||total>MAX_EXPANDED||size>Math.max(1024*1024,compressed*200)) fail('zip_expansion');
    const nameBytes=bytes.subarray(p+46,p+46+nl),name=safeName(nameBytes,flags),key=name.replace(/\/$/,'').toLowerCase();
    if(names.has(key)) fail('zip_duplicate');
    names.add(key);
    if(ext!=='zip' && /(?:^|\/)(?:activex|embeddings|externallinks)(?:\/|$)|(?:^|\/)vbaproject[^/]*|\.bin$/i.test(name)) fail('office_active_content');
    if(local+30>dir||u32(local)!==0x04034b50||u16(local+6)!==flags||u16(local+8)!==method||u16(local+26)!==nl) fail('zip_local_header');
    const data=local+30+nl+u16(local+28);
    if(data+compressed>dir || nameBytes.some((b,j)=>b!==bytes[local+30+j])) fail('zip_local_header');
    let end=data+compressed;
    if(flags&8){
      if(end+12>dir) fail('zip_descriptor');
      if(u32(end)===0x08074b50) end+=4;
      if(end+12>dir||u32(end)!==crc||u32(end+4)!==compressed||u32(end+8)!==size) fail('zip_descriptor');
      end+=12;
    }else if(u32(local+14)!==crc||u32(local+18)!==compressed||u32(local+22)!==size) fail('zip_local_header');
    if(name.endsWith('/') && (size!==0 || kind===0x8000)) fail('zip_directory_entry');
    ranges.push([local,end]);
    records.push({name,method,crc,compressed,size,data});
    p+=46+nl+xl+cl;
  }
  if(p!==eocd) fail('zip_directory');
  let cursor=0;
  for(const [start,end] of ranges.sort((a,b)=>a[0]-b[0])){
    if(start!==cursor || end<=start) fail('zip_overlap');
    cursor=end;
  }
  if(cursor!==dir) fail('zip_gap');
  if(ext!=='zip'){
    const main={docx:'word/document.xml',xlsx:'xl/workbook.xml',pptx:'ppt/presentation.xml'}[ext];
    const required=['[Content_Types].xml','_rels/.rels',main];
    if(!required.every(name=>records.some(r=>r.name===name&&r.size>0))) fail('office_structure');
  }
  return records;
}
async function verifyEntry(bytes, record){
  let crc=0xffffffff, size=0;
  const data=bytes.subarray(record.data,record.data+record.compressed);
  if(record.method===0){size=data.length;crc=crcUpdate(crc,data);}
  else{
    const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    try{
      for(;;){
        const {done,value}=await reader.read();
        if(done) break;
        size+=value.length;
        if(size>record.size||size>MAX_ENTRY){await reader.cancel();fail('zip_expansion');}
        crc=crcUpdate(crc,value);
      }
    }finally{reader.releaseLock();}
  }
  if(size!==record.size||((crc^0xffffffff)>>>0)!==record.crc) fail('zip_integrity');
}
export async function validateDocumentBytes(bytes, extension){
  if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>MAX_FILE) return {ok:false,reason:'size'};
  if(!Object.hasOwn(TYPES,extension)) return {ok:false,reason:'type'};
  try{
    if(extension==='pdf') inspectPdf(bytes);
    else for(const record of inspectZip(bytes,extension)) await verifyEntry(bytes,record);
    return {ok:true,mime:TYPES[extension],size:bytes.length};
  }catch(error){
    const reason=error instanceof Error&&/^(pdf_|zip_|office_)[a-z_]+$/.test(error.message)?error.message:'invalid_content';
    return {ok:false,reason};
  }
}
