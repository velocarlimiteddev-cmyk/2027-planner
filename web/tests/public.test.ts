import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initial,type Data} from '../app/model.ts';
import {cleanName,dayShares,longest,publicCopy} from '../app/public.ts';

const all=[1,2,3,4,5,6,7];
const data:Data={...initial,entries:[{id:'e',type:'note',date:'2027-01-04',title:'private entry',body:'private'}],
 goals:[{id:'g1',title:'Ship',month:3,steps:[{title:'private step',done:true},{title:'two',done:false}]},{id:'g2',title:'Secret goal'}],
 habits:[{id:'h1',name:'Read',days:all,log:['2027-01-05','2027-01-04']},{id:'h2',name:'Secret habit',color:1,days:all,log:['2027-01-04']}]};
const show={username:'ada',name:'Ada',habits:true,goals:true,hidden:[] as string[]};
test('everything chosen shows by default, without entries or steps',()=>{
 const p=publicCopy(data,show);assert.equal(p.habits.length,2);assert.deepEqual(p.goals[0],{title:'Ship',month:3,done:1,total:2});
 assert.doesNotMatch(JSON.stringify(p),/private|"id"/);
});
test('hidden items and switched-off groups never leave the browser',()=>{
 assert.doesNotMatch(JSON.stringify(publicCopy(data,{...show,hidden:['g2','h2']})),/Secret/);
 assert.deepEqual(publicCopy(data,{...show,goals:false}).goals,[]);assert.deepEqual(publicCopy(data,{...show,habits:false}).habits,[]);
});
test('longest streak skips days off and survives an unfinished today',()=>{
 assert.equal(longest({days:[1,2,3,4,5],log:['2027-01-07','2027-01-08','2027-01-11']},'2027-01-12'),3);
 assert.equal(longest({days:all,log:['2027-01-04','2027-01-05','2027-01-07']},'2027-01-09'),2);
 assert.equal(longest({days:all,log:[]},'2027-01-09'),0);
});
test('a day is as strong as the share of habits done',()=>{assert.equal(dayShares(publicCopy(data,show).habits).get('2027-01-05'),.5)});
test('usernames are tidied as they are typed',()=>{assert.equal(cleanName('1Precious A!'),'preciousa')});
