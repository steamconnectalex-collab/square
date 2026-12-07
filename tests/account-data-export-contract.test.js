// Contrato de integridade da exportação dos dados da conta.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'site', 'settings-pages.js'), 'utf8');
const start = source.indexOf('async function exportAllRows(');
const end = source.indexOf('/* ============================================ PERMISSÕES DE MENSAGENS */', start);
assert.ok(start >= 0 && end > start, 'implementação da exportação não encontrada');
const block = source.slice(start, end);

assert.ok(block.includes('offset='), 'exportação deve paginar os resultados');
assert.ok(block.includes('if (!Array.isArray(batch)) throw'), 'respostas inválidas devem interromper a exportação');
assert.ok(block.includes('if (batch.length < pageSize) return rows'), 'paginação deve continuar até a última página');
assert.ok(block.includes('author_id=eq.'), 'mensagens devem ser limitadas ao autor autenticado');
assert.ok(block.includes('user_id=eq.'), 'favoritos devem ser limitados à conta autenticada');
assert.ok(block.includes('owner_id=eq.'), 'playlists devem ser limitadas ao proprietário autenticado');
assert.ok(block.includes('/rest/v1/playlist_tracks?'), 'faixas das playlists devem fazer parte do arquivo');
assert.ok(block.includes('formato: \'shiqi-account-export-v1\''), 'arquivo deve identificar o formato de exportação');
assert.ok(!/\.catch\(\(\)\s*=>\s*\[\]\)/.test(block), 'falhas de consulta não podem virar listas vazias');
assert.ok(block.includes('Nenhum arquivo foi gerado'), 'falha deve informar que nenhum arquivo parcial foi gerado');
console.log('Account data export integrity contract: OK');
