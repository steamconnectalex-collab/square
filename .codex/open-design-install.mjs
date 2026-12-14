import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, realpathSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const revision = '5898d2fe6b4fe3696dac5b813a52a2ddeabbff45';
export const home = join(homedir(), '.shiqi', 'open-design');
// pnpm creates absolute Windows junctions. Build in the final directory, never relocate it.
const root = join(home, revision + '-' + process.platform + '-' + process.arch + '-' + process.versions.modules + '-layout2');
const ready = join(root, '.install-complete');
const entry = 'apps/daemon/dist/cli.js';
export const cli = join(root, entry);

export function install() {
  if (existsSync(ready) && existsSync(cli)) return;
  mkdirSync(home, { recursive: true, mode: 0o700 });
  // Exclusive creation prevents concurrent installers from corrupting junctions.
  try { mkdirSync(root, { mode: 0o700 }); }
  catch (error) {
    if (error.code === 'EEXIST' && existsSync(ready) && existsSync(cli)) return;
    if (error.code === 'EEXIST') throw new Error('OpenDesign: instalação em andamento ou incompleta em ' + root);
    throw error;
  }
  const cwd = root;
  let complete = false;
  const run = (cmd, args, dir = cwd) => execFileSync(cmd, args, {
    cwd: dir, stdio: ['ignore', 2, 2], shell: process.platform === 'win32' && cmd === 'npm'
  });
  try {
    run('git', ['init', '-q']);
    run('git', ['fetch', '--depth=1', 'https://github.com/nexu-io/open-design.git', revision]);
    run('git', ['checkout', '-q', '--detach', revision]);
    const tools = join(cwd, '.build-tools');
    mkdirSync(tools);
    writeFileSync(join(tools, 'package.json'), '{}');
    const npm = packages => run('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', ...packages], tools);
    npm(['pnpm@10.33.2']);
    const pnpm = args => run(process.execPath, [join(tools, 'node_modules/pnpm/bin/pnpm.cjs'), ...args]);
    const filter = ['--filter', '@open-design/daemon...'];
    pnpm([...filter, 'install', '--frozen-lockfile', '--ignore-scripts']);
    // Avoid the tsx CLI's IPC socket on restricted hosts.
    const manifest = join(cwd, 'packages/release/package.json');
    writeFileSync(manifest, readFileSync(manifest, 'utf8').replace('tsx ./esbuild.config.ts', 'node --import tsx ./esbuild.config.ts'));
    pnpm(['-r', ...filter, 'build']);
    const sqlite = realpathSync(join(cwd, 'apps/daemon/node_modules/better-sqlite3'));
    try {
      run(process.execPath, [join(sqlite, '../prebuild-install/bin.js')], sqlite);
    } catch {
      const linux = process.platform === 'linux' && process.arch === 'x64';
      npm(['node-gyp@12.4.0', ...(linux ? ['node-linux-x64@' + process.versions.node] : [])]);
      const modules = join(tools, 'node_modules');
      run(process.execPath, [join(modules, 'node-gyp/bin/node-gyp.js'), 'rebuild',
        ...(linux ? ['--nodedir=' + join(modules, 'node-linux-x64')] : [])], sqlite);
    }
    run(process.execPath, ['-e', "new (require('better-sqlite3'))(':memory:').close()"], join(cwd, 'apps/daemon'));
    run(process.execPath, [entry, 'mcp', '--help']);
    // Verify workspace module resolution at its final path, not just CLI help.
    run(process.execPath, ['--input-type=module', '-e', "await import('./dist/daemon-url.js')"], join(cwd, 'apps/daemon'));
    writeFileSync(ready, revision + '\n');
    complete = true;
  } finally {
    if (!complete) rmSync(cwd, { recursive: true, force: true });
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) install();
