const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const site = (name) => fs.readFileSync(path.join(__dirname, '..', 'site', name), 'utf8');
const settings = site('settings.js');
const pages = site('settings-pages2.js');

assert.match(settings, /sq\.theme\.local\.' \+ \(uid \|\| 'anon'\)/, 'tema local deve usar uma chave isolada por conta');
assert.match(settings, /const localThemeGet = \(\) =>/, 'a leitura do tema local deve ser centralizada');
assert.match(settings, /const localThemeSet = \(value\) =>/, 'a gravação do tema local deve ser centralizada');
assert.match(settings, /\['light', 'dark', 'auto'\]\.includes\(value\)/, 'somente temas conhecidos podem ser recuperados do navegador');
assert.match(settings, /if \(enabled\) \{[\s\S]*?const local = localThemeGet\(\);[\s\S]*?if \(local\) prefs\.theme = local;/, 'reativar sincronização deve publicar a escolha local atual');
assert.match(settings, /else \{[\s\S]*?localThemeSet\(P\('theme'\)\);/, 'desativar sincronização deve preservar a aparência atual no dispositivo');
assert.match(settings, /if \(k === 'theme' && !P\('sync_theme'\)\) localThemeSet\(v\)/, 'alterar tema local não deve alterar a preferência compartilhada');
assert.match(settings, /!P\('sync_theme'\) \? \(localThemeGet\(\) \|\| P\('theme'\)\) : P\('theme'/, 'tema local deve ter precedência somente quando a sincronização estiver desligada');
assert.match(settings, /save_my_settings', \{ p: snapshot \}/, 'preferência compartilhada deve continuar persistindo na conta');
assert.match(pages, /tg\('sync_theme', 'Sincronizar tema em meus dispositivos'/, 'a opção de sincronização deve permanecer disponível na tela Aparência');

console.log('Appearance and theme synchronization contracts: OK');
