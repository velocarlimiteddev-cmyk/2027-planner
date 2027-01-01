import test from 'node:test';
import assert from 'node:assert/strict';
import {lanes} from '../app/lanes.ts';
const e=(id:string,start:number,end?:number)=>({id,type:'event' as const,date:'2027-01-01',title:id,start,end});
test('entries that overlap sit side by side, and the rest get the full width',()=>{
 const at=Object.fromEntries(lanes([e('late',900,960),e('b',540,600),e('a',480,720),e('c',600,660)]).map(x=>[x.e.id,[x.lane,x.of]]));
 assert.deepEqual(at,{a:[0,2],b:[1,2],c:[1,2],late:[0,1]});
 assert.deepEqual(lanes([e('x',480),e('y',510)]).map(x=>x.of),[1,1],'half an hour when there is no end');
});
