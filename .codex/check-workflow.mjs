import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const guides = ['api-design','backend-patterns','coding-standards','e2e-testing',
  'frontend-a11y','frontend-patterns','postgres-patterns','security-review','verification-loop'];
for (const guide of guides) {
  const file = new URL('../.agents/skills/' + guide + '/SKILL.md', import.meta.url);
  assert(readFileSync(file, 'utf8').includes('name: ' + guide), 'Verifique o guia ECC ' + guide);
}
const response = execFileSync(process.execPath, ['.codex/session.cjs'], {
  cwd, encoding: 'utf8', timeout: 20000,
  input: JSON.stringify({hook_event_name:'SessionStart', source:'startup', cwd})
});
assert.equal(JSON.parse(response).hookSpecificOutput.hookEventName, 'SessionStart');
console.log('ECC: nove guias disponíveis e SessionStart executado manualmente.');
await import('./check-open-design.mjs');
