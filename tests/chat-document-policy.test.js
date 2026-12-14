'use strict';
const assert=require('node:assert/strict');
const policy=require('../site/chat-document-policy.js');
async function run(){
  const file=(name,type,header,size=header.length)=>({
    name,type,size,slice:()=>({arrayBuffer:async()=>Uint8Array.from(header).buffer})
  });
  const pdf=Array.from(Buffer.from('%PDF-1.7'));
  const zip=[80,75,3,4,0,0,0,0];
  const empty=[80,75,5,6,0,0,0,0];
  for(const ext of Object.keys(policy.TYPES)){
    const header=ext==='pdf'?pdf:zip;
    const result=await policy.inspect(file('Relatório.'+ext,policy.TYPES[ext][0],header));
    assert.equal(result.ok,true,ext);
    assert.equal(result.extension,ext);
    assert.equal(result.name,'Relatório.'+ext);
  }
  assert.equal((await policy.inspect(file('relatorio.PDF','',pdf))).ok,true);
  assert.equal((await policy.inspect(file('relatorio.pdf','application/octet-stream',pdf))).ok,true);
  assert.equal((await policy.inspect(file('documento.docx','application/zip',zip))).ok,true);
  assert.equal((await policy.inspect(file('arquivo.zip','application/zip',empty))).ok,true);
  assert.equal((await policy.inspect(file('documento.docx','application/zip',empty))).reason,'signature');
  assert.equal((await policy.inspect(file('arquivo.pdf','application/pdf',zip))).reason,'signature');
  assert.equal((await policy.inspect(file('arquivo.zip','application/zip',[77,90,0,0]))).reason,'signature');
  assert.equal((await policy.inspect(file('arquivo.pdf','application/pdf',[37,80,68,70,45]))).reason,'signature');
  for(const name of ['arquivo.exe','arquivo.docm','arquivo.html','arquivo.svg','arquivo.pdf.exe','arquivo.rar','arquivo.7z']){
    assert.equal(policy.metadata(file(name,'',pdf)).reason,'type',name);
  }
  for(const name of ['../arquivo.pdf','a\\b.pdf','a.exe.pdf','a.svg.pdf','.oculto.pdf','CON.pdf','a\u202e.pdf','a\x00.pdf','a'.repeat(181)+'.pdf']){
    assert.equal(policy.metadata(file(name,'',pdf)).reason,'name',name);
  }
  for(const size of [0,-1,NaN,1.5,policy.MAX_BYTES+1]){
    assert.equal(policy.metadata(file('a.pdf','',pdf,size)).reason,'size');
  }
  assert.equal(policy.metadata(file('a.pdf','',pdf,policy.MAX_BYTES)).ok,true);
  assert.equal(policy.metadata(file('a.pdf','text/html',pdf)).reason,'type');
  assert.equal(policy.metadata(file('a.zip','application/pdf',zip)).reason,'type');
  assert.equal((await policy.inspect({name:'a.pdf',type:'application/pdf',size:8,slice(){throw Error('read');}})).reason,'read');
  console.log('Chat document policy: OK');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
