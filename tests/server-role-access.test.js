const assert = require('node:assert/strict');
const source = require('node:fs').readFileSync('site/app.js','utf8');
const render = require('node:vm').runInNewContext(
  source.slice(source.indexOf('function roleAccessHTML'),source.indexOf('function hydrateChannelPermissionEditor'))+'roleAccessHTML',
  {serverCan:(key,s)=>s.allowed.includes(key),esc:name=>name.replaceAll('<','&lt;')});
const server = {
  allowed:['manage_channels','manage_roles'], rulesLoaded:true,
  roles:[{id:'base',is_default:true,permissions:[]},{id:'r',permissions:[]}],
  categories:[{id:'c',name:'Equipe'}],
  text:[{id:'t',category_id:'c',kind:'text',name:'<chat>'}],
  voice:[{id:'v',kind:'voice',name:'Geral'}],
  overrides:[
    {scope_type:'category',scope_id:'c',target_type:'everyone',deny_permissions:['view_channel','send_messages']},
    {scope_type:'channel',scope_id:'t',target_type:'role',target_id:'r',allow_permissions:['view_channel']},
    {scope_type:'channel',scope_id:'v',target_type:'everyone',deny_permissions:['speak']},
    {scope_type:'channel',scope_id:'v',target_type:'member',allow_permissions:['speak']}
  ]
};
const preview = () => render(server,'r');
assert.match(render(server,'base'),/1 de 2/);
assert.match(preview(),/Equipe .*&lt;chat>.*Só leitura.*Só ouvir/);
server.overrides[2].deny_permissions.push('connect');
assert.match(preview(),/Sem entrada/);
server.overrides[1].allow_permissions=[];
assert.doesNotMatch(preview(),/chat/);
server.roles[1].permissions=['manage_channels'];
assert.match(preview(),/Só leitura/);
server.roles[1].permissions=['administrator'];
assert.match(preview(),/Pode enviar.*Pode falar/);
server.rulesLoaded=false;
assert.match(preview(),/Não foi possível/);
server.rulesLoaded=true;
server.allowed=['manage_roles'];
assert.match(preview(),/Não foi possível/);
