import {add,date,dow,first,hex,marks,progress,type Data} from './model.ts';

export type PublicHabit={name:string;color:string;days:number[];log:string[]};
export type PublicGoal={title:string;month:number|null;done:number;total:number};
export type PublicPage={accent:string;sundayStart:boolean;habits:PublicHabit[];goals:PublicGoal[]};
export type Profile=PublicPage&{username:string;name:string;today:string};
/** What the owner chose. Hidden items are kept by id, so anything new shows by default. */
export type Choices={username:string;name:string;habits:boolean;goals:boolean;hidden:string[]};

export const cleanName=(s:string)=>s.toLowerCase().replace(/[^a-z0-9_]/g,'').replace(/^[^a-z]+/,'').slice(0,20);
/** The public copy of a planner. Entries, notes and goal steps are never part of it. */
export function publicCopy(data:Data,choices:Choices):PublicPage{
 const colours=marks(data.settings.accent),hidden=new Set(choices.hidden);
 return {accent:hex(data.settings.accent),sundayStart:data.settings.sundayStart,
  habits:choices.habits?data.habits.filter(h=>!hidden.has(h.id)).slice(0,200).map(h=>({name:h.name,color:h.customColor&&/^#[a-fA-F0-9]{6}$/.test(h.customColor)?h.customColor:colours[h.color??0]??colours[0],days:h.days,log:[...h.log].sort()})):[],
  goals:choices.goals?data.goals.filter(g=>!hidden.has(g.id)).slice(0,200).map(g=>({title:g.title,month:g.month??null,done:g.steps?.length?g.steps.filter(s=>s.done).length:Number(progress(g)===1),total:g.steps?.length||1})):[]};
}
/** The longest run of a habit, skipping days it isn't planned for. */
export function longest(h:{days:number[];log:string[]},until:string){
 const log=new Set(h.log);let best=0,run=0;
 for(let d=[...h.log].sort()[0]??until;d<=until&&d>=first;d=add(d,1)){if(log.has(d))best=Math.max(best,++run);else if(h.days.includes(dow(d))&&d!==until)run=0}
 return best;
}
/** How much of each day's habits got done, from 0 to 1. */
export function dayShares(habits:PublicHabit[]){
 const shares=new Map<string,number>(),logs=habits.map(h=>new Set(h.log));
 for(const d of new Set(habits.flatMap(h=>h.log))){if(date(d).getFullYear()!==2027)continue;const due=habits.filter((h,i)=>h.days.includes(dow(d))||logs[i].has(d)).length,done=logs.filter(l=>l.has(d)).length;shares.set(d,done/due)}
 return shares;
}
