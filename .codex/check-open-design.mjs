import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import {once} from 'node:events';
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
} finally {
  child.stdin.end();
  const [code] = await exited;
  clearTimeout(timer);
  assert.equal(code, 0);
}
