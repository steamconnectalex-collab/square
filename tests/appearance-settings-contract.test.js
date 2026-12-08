const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const site = (name) => fs.readFileSync(path.join(__dirname, '..', 'site', name), 'utf8');
const settings = site('settings.js');
const pages = site('settings-pages2.js');

assert.match(settings, /sq\.theme\.local\.' \+ \(uid \|\| 'anon'\)/, 'tema local deve usar uma chave isolada por conta');
assert.match(settings, /sq\.theme\.sync\.' \+ \(uid \|\| 'anon'\)/, 'decisão de sincronizar deve ser local por conta/dispositivo');
assert.match(settings, /const localThemeGet = \(\) =>/, 'a leitura do tema local deve ser centralizada');
assert.match(settings, /const localThemeSet = \(value\) =>/, 'a gravação do tema local deve ser centralizada');
assert.match(settings, /const localThemeSyncGet = \(\) =>/, 'a leitura da opção de sincronização deve ser local');
assert.match(settings, /const localThemeSyncSet = \(enabled\) =>/, 'a opção de sincronização deve ser armazenada localmente');
assert.match(settings, /if \(k === 'sync_theme'\) return themeSyncEnabled\(\)/, 'sync_theme não pode depender do JSONB compartilhado');
assert.match(settings, /k === 'theme' && !themeSyncEnabled\(\)\) return localThemeGet\(\)/, 'controle de tema deve exibir a escolha local quando a sincronização estiver desligada');
assert.match(settings, /localThemeSet\(P\('theme'\)\);[\s\S]*?localThemeSyncSet\(false\);/, 'desligar sincronização deve preservar a aparência sem afetar outros dispositivos');
assert.match(settings, /if \(local\) \{ prefs\.theme = local; prefs\._theme_t = Date\.now\(\); \}/, 'religar sincronização deve publicar o tema local');
assert.match(settings, /if \(k === 'theme' && !P\('sync_theme'\)\) \{[\s\S]*?localThemeSet\(v\);[\s\S]*?return;/, 'tema local não pode ser enviado ao perfil quando a sincronização está desligada');
assert.match(settings, /if \(k === 'theme'\) prefs\._theme_t = Date\.now\(\)/, 'tema compartilhado deve ter versão independente das outras preferências');
assert.match(settings, /Number\(remote\._theme_t \|\| 0\) > Number\(prefs\._theme_t \|\| 0\)/, 'tema novo de outro dispositivo deve ser aplicado mesmo se outra preferência local for mais recente');
assert.match(settings, /delete prefs\.sync_theme/, 'a antiga opção não deve continuar sendo enviada no objeto sincronizado');
assert.match(settings, /save_my_settings', \{ p: snapshot \}/, 'preferências compartilhadas devem continuar persistindo na conta');
assert.match(pages, /tg\('sync_theme', 'Sincronizar tema em meus dispositivos'/, 'a opção de sincronização deve continuar disponível em Aparência');

console.log('Appearance and theme synchronization contracts: OK');
