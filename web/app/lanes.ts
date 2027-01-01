import type {Entry} from './model.ts';

export const length=(e:Entry)=>Math.max(15,(e.end??e.start!+30)-e.start!);

/** Puts entries that overlap side by side. */
export function lanes(entries:Entry[]){
 const out:{e:Entry;lane:number;of:number}[]=[];let group:typeof out=[],ends:number[]=[];
 const close=()=>{for(const x of group)x.of=ends.length;out.push(...group);group=[];ends=[]};
 for(const e of [...entries].sort((a,b)=>a.start!-b.start!||length(b)-length(a))){
  if(ends.length&&ends.every(x=>x<=e.start!))close();
  const free=ends.findIndex(x=>x<=e.start!),lane=free<0?ends.length:free;
  ends[lane]=e.start!+length(e);group.push({e,lane,of:1});
 }
 close();return out;
}
