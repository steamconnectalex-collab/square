const assert = require('node:assert/strict');
const source = require('node:fs').readFileSync('site/app.js','utf8');
const {orderedMembers,matchesMember} = require('node:vm').runInNewContext(
  source.slice(source.indexOf('function orderedMembers'),source.indexOf('function modalHTML'))+
  '({orderedMembers,matchesMember})');
const server = {byId:{
  a:{id:'a',name:'Zé',user:'jose',joinedAt:100,roleIds:['r']},
  b:{id:'b',name:'Ágata',joinedAt:200,roleIds:[]},
  c:{id:'c',name:'Daniel'}
}};
const ids = mode => orderedMembers(server,mode).map(p=>p.id).join('');
assert.equal(ids('name'),'bca');
assert.equal(ids('recent'),'bac');
assert.equal(ids('old'),'abc');
assert.equal(Object.keys(server.byId).join(''),'abc');
assert(matchesMember(server.byId.a,{memberQuery:' @JOSE ',memberRole:'r'}));
assert(!matchesMember(server.byId.a,{memberRole:'none'}));
assert(matchesMember(server.byId.b,{memberQuery:'agata',memberRole:'none'}));
assert(!matchesMember(server.byId.b,{memberQuery:'agata',memberRole:'r'}));
