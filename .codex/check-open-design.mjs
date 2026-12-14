import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {install} from './open-design-install.mjs';

install();
const child = spawn(process.execPath, ['.codex/open-design.mjs'], {stdio: ['pipe', 'pipe', 'inherit']});
const exited = once(child, 'exit');
const lines = createInterface({input: child.stdout})[Symbol.asyncIterator]();
const timer = setTimeout(() => child.kill(), 90000);
function send(message) {
  child.stdin.write(JSON.stringify({jsonrpc: '2.0', ...message}) + '\n');
}
async function request(id, method, params) {
  send({id, method, params});
  for (;;) {
    const line = await lines.next();
    assert(!line.done, 'OpenDesign encerrou sem responder');
    const response = JSON.parse(line.value);
    if (response.id !== id) continue;
    assert(!response.error, response.error?.message);
    return response.result;
  }
}
try {
  const info = await request(1, 'initialize', {
    protocolVersion: '2025-06-18', capabilities: {}, clientInfo: {name: 'shiqi-check', version: '1'}
  });
  assert.equal(info.serverInfo.name, 'open-design');
  send({method: 'notifications/initialized'});
  const {tools} = await request(2, 'tools/list', {});
  assert(tools.length > 0);
  const projects = await request(3, 'tools/call', {name: 'list_projects', arguments: {}});
  assert(!projects.isError, 'Falha ao consultar projetos do OpenDesign');
  console.log(tools.map(tool => tool.name).join(', '));
  console.log('Ferramentas disponíveis:', tools.length);
  // CI-only review workspace: synthetic data and actual viewer markup, no user media.
  if (process.env.GITHUB_ACTIONS === 'true') {
    const project = 'shiqi-review-' + process.env.GITHUB_RUN_ID + '-' + process.env.GITHUB_RUN_ATTEMPT;
    assert(/^shiqi-review-\d+-\d+$/.test(project));
    const call = async (id, name, args) => {
      const result = await request(id, 'tools/call', {name, arguments: args});
      assert(!result.isError, name + ': ' + JSON.stringify(result.content).slice(0,500));
      return result;
    };
    await call(4, 'create_project', {name:'Shiqi Preview — revisão de anexos', id:project});
    const app = readFileSync('site/app.js','utf8');
    const start=app.indexOf('function imageViewerHTML()');
    const end=app.indexOf('function imageZoom(',start);
    assert(start>=0 && end>start);
    const css=readFileSync('site/style.css','utf8').split(/\r?\n/).filter(line=>/img-lb|img-lightbox/.test(line)).join('\n');
    assert(css.includes('.img-lb-nav'));
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="720" viewBox="0 0 1200 720"><rect width="1200" height="720" fill="#37334c"/><circle cx="830" cy="180" r="72" fill="#c4b5fd"/><path d="M0 650L320 240 650 590 850 365 1200 720H0Z" fill="#766a9c"/></svg>';
    const viewer={zoom:1,index:2,items:Array.from({length:5},()=>({})),src:'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64'),alt:'Imagem sintética para revisão'};
    const escape=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
    const closeIcon=()=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    const html=new Function('IMAGE_VIEWER','esc','ic','D',app.slice(start,end)+'\nreturn imageViewerHTML();')(viewer,escape,closeIcon,{close:''});
    const artifact='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shiqi — visualizador</title><style>*{box-sizing:border-box}body{margin:0;background:#17151f;font:14px Inter,system-ui,sans-serif}'+css+'</style><body>'+html+'</body></html>';
    await call(5,'create_artifact',{project,name:'visualizador.html',content:artifact});
    const readback=await call(6,'get_file',{project,path:'visualizador.html'});
    assert(JSON.stringify(readback).includes('img-lb-count') && JSON.stringify(readback).includes('3/5'),'Artefato do visualizador não conferido');
    mkdirSync('tests/out/opendesign',{recursive:true});
    writeFileSync('tests/out/opendesign/visualizador.html',artifact);
    console.log('OpenDesign: projeto de revisão criado e artefato do visualizador conferido por leitura.');
    console.log('Artefato isolado; não substitui inspeção visual ou sessão autenticada.');
  }
} finally {
  child.stdin.end();
  const [code] = await exited;
  clearTimeout(timer);
  assert.equal(code, 0);
}
