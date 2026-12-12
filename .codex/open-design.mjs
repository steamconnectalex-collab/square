import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {join} from 'node:path';
import {install, home, cli} from './open-design-install.mjs';

install();
const env = {...process.env, OD_DATA_DIR: join(home, 'data')};
const launch = (args, stdio) => spawn(process.execPath, [cli, ...args], {cwd: home, env, stdio});
const daemon = launch(['daemon', 'start', '--headless', '--no-open', '--host', '127.0.0.1', '--port', '0'], ['ignore', 'pipe', 'inherit']);
let server;
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  server?.kill();
  daemon.kill();
  process.stdin.unref?.();
  setTimeout(() => {
    if (server && server.exitCode === null) server.kill('SIGKILL');
    if (daemon.exitCode === null) daemon.kill('SIGKILL');
  }, 5000).unref();
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop(0));
daemon.on('error', () => stop(1));
daemon.on('exit', () => stop(1));
const deadline = setTimeout(() => stop(1), 60000).unref();
createInterface({input: daemon.stdout}).on('line', line => {
  const url = line.match(/^\[od\] listening on (http:\/\/127\.0\.0\.1:\d+) /)?.[1];
  if (!url || server || stopping) return;
  clearTimeout(deadline);
  server = launch(['mcp', '--daemon-url', url], ['pipe', 'inherit', 'inherit']);
  server.on('error', () => stop(1));
  server.on('exit', code => stop(code ?? 1));
  server.stdin.on('error', () => stop(1));
  process.stdin.pipe(server.stdin);
  process.stdin.on('end', () => stop(0));
});
