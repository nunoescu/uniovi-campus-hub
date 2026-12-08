const test=require('node:test'),assert=require('node:assert/strict');
const H=require('../dist/hub-core.js');
test('backup rejects unknown format and drops credential fields',()=>{
 assert.throws(()=>H.validateBackup({type:'other'},[]));
 const b=H.validateBackup({type:'uniovi-backup',version:1,hub:{tasks:[],token:'secret'},preferences:{password:'secret'},review:{last:Date.now()+999999}},[]);
 assert.equal(JSON.stringify(b).includes('secret'),false);assert.equal(b.review.last,null);
});
test('pending tasks sorted by completion then due date',()=>{
 const a=H.clean({tasks:[{id:'a',title:'Later',due:'2026-12-01T12:00'},{id:'b',title:'First',due:'2026-09-15T12:00'},{id:'c',title:'Done',done:true},{id:'d',title:'No date',due:'wrong'}]});
 assert.deepEqual(H.sortTasks(a.tasks).map(t=>t.id),['b','a','d','c']);
});
test('only existing selected groups can be confirmed by imported preferences',()=>{
 const schedule=[{subject:'01',group:'CE1'},{subject:'01',group:'CE2'}];
 const p=H.preferences({groups:{'01':{CE:'CE2',PL:'fake'}},confirmed:{'01:CE':'CE1','01:PL':'fake'},onlyConfirmed:true},schedule);
 assert.deepEqual(p.groups,{'01':{CE:'CE2'}});assert.deepEqual(p.confirmed,{});assert.equal(p.onlyConfirmed,true);
});
test('limits and invalid input are rejected',()=>{
 assert.throws(()=>H.clean(null));assert.throws(()=>H.clean({tasks:Array(2001).fill({})}));
 assert.equal(H.clean({tasks:[null,{title:''},{title:'valid'}]}).tasks.length,1);
});
