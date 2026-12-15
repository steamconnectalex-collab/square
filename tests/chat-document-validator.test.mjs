import assert from 'node:assert/strict';
import {deflateRawSync} from 'node:zlib';
import {validateDocumentBytes as check} from '../supabase/functions/_shared/chat-document-validator.mjs';
const enc=s=>Uint8Array.from(Array.from(s,x=>x.charCodeAt(0)));
function crc32(bytes){
 let crc=0xffffffff;
 for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc&1)?0xedb88320^(crc>>>1):crc>>>1;}
 return (crc^0xffffffff)>>>0;
}
function zip(entries){
 const locals=[],central=[];let offset=0;
 for(const e of entries){
  const name=enc(e.name),data=enc(e.text??'sample'),method=e.method??0,compressed=method===8?new Uint8Array(deflateRawSync(data)):data;
  const crc=e.badCRC?0:crc32(data),size=e.size??data.length,flags=e.flags??0,attr=e.attr??0;
  const local=new Uint8Array(30+name.length+compressed.length),l=new DataView(local.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,flags,true);l.setUint16(8,method,true);
  l.setUint32(14,crc,true);l.setUint32(18,compressed.length,true);l.setUint32(22,size,true);l.setUint16(26,name.length,true);
  local.set(name,30);local.set(compressed,30+name.length);locals.push(local);
  const dir=new Uint8Array(46+name.length),d=new DataView(dir.buffer);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,flags,true);d.setUint16(10,method,true);d.setUint32(16,crc,true);d.setUint32(20,compressed.length,true);d.setUint32(24,size,true);d.setUint16(28,name.length,true);d.setUint32(38,attr,true);d.setUint32(42,offset,true);dir.set(name,46);central.push(dir);offset+=local.length;
 }
 const dirSize=central.reduce((sum,b)=>sum+b.length,0),end=new Uint8Array(22),v=new DataView(end.buffer);
 v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,dirSize,true);v.setUint32(16,offset,true);
 const result=new Uint8Array(offset+dirSize+22);let p=0;
 for(const part of [...locals,...central,end]){result.set(part,p);p+=part.length;}
 return result;
}
const prefix='%PDF-1.4\n1 0 obj\n<<>>\nendobj\n';
const pdf=enc(prefix+'xref\n0 1\n0000000000 65535 f\ntrailer\n<< /Size 1 >>\nstartxref\n'+prefix.length+'\n%%EOF\n');
const office=main=>[{name:'[Content_Types].xml',text:'<Types/>'},{name:'_rels/.rels',text:'<Relationships/>'},{name:main,text:'<document/>'}];
let n=0;
async function expect(bytes,ext,reason){
 const result=await check(bytes,ext);n++;
 assert.equal(result.ok,!reason,ext+': '+JSON.stringify(result));
 if(reason)assert.equal(result.reason,reason);
}
await expect(pdf,'pdf');
await expect(enc('%PDF-1.4\n'+ 'x'.repeat(60)),'pdf','pdf_trailer');
await expect(enc(prefix+'startxref\n1\n%%EOF\n'),'pdf','pdf_xref');
await expect(zip([]),'zip');
await expect(zip([{name:'folder/test.txt'}]),'zip');
if(!process.env.SKIP_DEFLATE_TEST) await expect(zip([{name:'test.txt',method:8,text:'content '.repeat(100)}]),'zip');
await expect(zip(office('word/document.xml')),'docx');
await expect(zip(office('xl/workbook.xml')),'xlsx');
await expect(zip(office('ppt/presentation.xml')),'pptx');
await expect(zip(office('word/document.xml')),'xlsx','office_structure');
await expect(zip([{name:'../file.txt'}]),'zip','zip_name');
await expect(zip([{name:'C:/file.txt'}]),'zip','zip_name');
await expect(zip([{name:'test.exe'}]),'zip','zip_unsafe_entry');
await expect(zip([{name:'nested.zip'}]),'zip','zip_unsafe_entry');
await expect(zip([{name:'same.txt'},{name:'SAME.txt'}]),'zip','zip_duplicate');
await expect(zip([{name:'test.txt',flags:1}]),'zip','zip_unsupported');
await expect(zip([{name:'test.txt',attr:0xa0000000}]),'zip','zip_special_entry');
await expect(zip([{name:'test.txt',badCRC:true}]),'zip','zip_integrity');
if(!process.env.SKIP_DEFLATE_TEST) await expect(zip([{name:'test.txt',method:8,size:21*1024*1024}]),'zip','zip_expansion');
await expect(zip([...office('word/document.xml'),{name:'word/vbaProject.bin'}]),'docx','office_active_content');
await expect(zip([{name:'test.txt'}]).slice(0,-1),'zip','zip_directory');
await expect(new Uint8Array(15*1024*1024+1),'pdf','size');
await expect(new Uint8Array(1),'exe','type');
await expect(new Uint8Array(0),'zip','size');
console.log('Document byte validation:',n,'scenarios passed');
