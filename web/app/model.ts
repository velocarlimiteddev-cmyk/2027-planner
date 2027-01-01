export type Entry = {id:string;type:'task'|'event'|'note';date:string;title:string;body?:string;start?:number;end?:number;color?:number;customColor?:string;remind?:number;done?:boolean};
export type Goal = {id:string;title:string;month?:number;done?:boolean;steps?:{title:string;done:boolean}[]};
export type Habit = {id:string;name:string;color?:number;customColor?:string;days:number[];log:string[]};
export type Settings = {look:'system'|'light'|'dark';accent:number;paper:number;sundayStart:boolean;h24:boolean;view:number};
export type Data = {app:'planner-2027';version:1;entries:Entry[];goals:Goal[];habits:Habit[];settings:Settings};
export const initial:Data={app:'planner-2027',version:1,entries:[],goals:[],habits:[],settings:{look:'system',accent:0xffff5a36,paper:0,sundayStart:false,h24:false,view:1}};
export const months=Array.from({length:12},(_,i)=>new Date(2027,i,1).toLocaleDateString('en',{month:'long'}));
export const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
export const views=['Year','Month','Week','Day','Goals','Habits','Plan'] as const;
export const viewPath=(v:number)=>'/'+views[v].toLowerCase();
/** The page an address points to, or null for the plain home address. */
export const viewAt=(path:string)=>{const v=views.findIndex((_,i)=>viewPath(i)===path.replace(/\/$/,''));return v<0?null:v};
export const id=()=>crypto.randomUUID();
export const key=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export const date=(s:string)=>new Date(s+'T12:00:00');
export const add=(s:string,n:number)=>{const d=date(s);d.setDate(d.getDate()+n);return key(d)};
export const first='2026-12-27',last='2028-01-02';
export const clamp=(s:string)=>s<first?first:s>last?last:s;
export const today=()=>clamp(key(new Date()));
export const dow=(s:string)=>(date(s).getDay()+6)%7+1;
export const week=(s:string,sunday:boolean)=>{const d=date(s);return add(s,-(sunday?d.getDay():(d.getDay()+6)%7))};
export const grid=(m:number,sunday:boolean)=>{const start=week(key(new Date(2027,m,1)),sunday);return Array.from({length:42},(_,i)=>add(start,i))};
export const pretty=(s:string,opts:Intl.DateTimeFormatOptions)=>date(s).toLocaleDateString('en',opts);
export const clock=(n:number,h24:boolean)=>{const h=Math.floor(n/60)%24;return h24?String(h).padStart(2,'0')+':'+String(n%60).padStart(2,'0'):(h%12||12)+':'+String(n%60).padStart(2,'0')+(h<12?' AM':' PM')};
export const hex=(n:number)=>'#'+(n>>>0).toString(16).slice(-6).padStart(6,'0');
export const marks=(accent:number)=>[hex(accent),'#e5484d','#e2a00f','#2e9e6b','#3b82f6','#9061f9'];
export const papers=[['Mist','#edf0f6','#12151b'],['White','#ffffff','#000000'],['Sand','#f3ede1','#17140f'],['Blush','#f9ecee','#1b1215'],['Mint','#e7f2ec','#0e1713'],['Lilac','#f0ecf9','#15111e']];
export const presets=[0xffff5a36,0xffe0386e,0xff8b5cf6,0xff3b6ef6,0xff0891b2,0xff12936a,0xffe09b0b,0xff4b5563];
export const progress=(g:Goal)=>g.steps?.length?g.steps.filter(s=>s.done).length/g.steps.length:Number(!!g.done);
export function streak(h:Pick<Habit,'days'|'log'>,d:string){let count=0;for(let s=d;s>=first;s=add(s,-1)){if(h.log.includes(s))count++;else if(h.days.includes(dow(s))&&s!==d)break;}return count;}
export function validate(x:unknown):Data {
 const fail=()=>{throw new Error('Invalid planner backup')};
 if(!x||typeof x!=='object')return fail() as never;
 const d=x as Data; const str=(x:unknown)=>typeof x==='string';const validDate=(x:unknown)=>str(x)&&/^\d{4}-\d{2}-\d{2}$/.test(x as string)&&!isNaN(date(x as string).getTime())&&key(date(x as string))===x&&(x as string)>=first&&(x as string)<=last;
 const num=(x:unknown,min:number,max:number)=>Number.isInteger(x)&&Number(x)>=min&&Number(x)<=max;
 const optional=(x:unknown,f:(v:unknown)=>boolean)=>x==null||f(x);
 const custom=(x:unknown)=>typeof x==="string"&&/^#[a-fA-F0-9]{6}$/.test(x);
 const bool=(x:unknown)=>typeof x==='boolean';const color=(x:unknown)=>num(x,0,5);
 const unique=(a:{id:string}[])=>new Set(a.map(i=>i.id)).size===a.length;
 if(d.app!=='planner-2027'||d.version!==1||!Array.isArray(d.entries)||!Array.isArray(d.goals)||!Array.isArray(d.habits)||!d.settings)fail();
 if(!d.entries.every(e=>e&&str(e.id)&&str(e.title)&&validDate(e.date)&&['task','event','note'].includes(e.type)&&optional(e.body,str)&&optional(e.start,v=>num(v,0,1439))&&optional(e.end,v=>num(v,0,1440))&&optional(e.remind,v=>num(v,0,10080))&&optional(e.color,color)&&optional(e.customColor,custom)&&optional(e.done,bool)))fail();
 if(!d.goals.every(g=>g&&str(g.id)&&str(g.title)&&optional(g.month,v=>num(v,1,12))&&optional(g.done,bool)&&optional(g.steps,v=>Array.isArray(v)&&v.every(s=>s&&str(s.title)&&optional(s.done,bool)))))fail();
 if(!d.habits.every(h=>h&&str(h.id)&&str(h.name)&&optional(h.color,color)&&optional(h.customColor,custom)&&Array.isArray(h.days)&&h.days.length&&h.days.every(v=>num(v,1,7))&&Array.isArray(h.log)&&h.log.every(validDate)))fail();
 if(!unique(d.entries)||!unique(d.goals)||!unique(d.habits))fail();
 const s={...initial.settings,...d.settings};if(!['system','light','dark'].includes(s.look)||!num(s.paper,0,5)||!num(s.accent,0,4294967295)||!num(s.view,0,3)||!bool(s.sundayStart)||!bool(s.h24))fail();
 return {...d,settings:s,habits:d.habits.map(h=>({...h,log:[...new Set(h.log)],days:[...new Set(h.days)]}))};
}
export function merge(a:Data,b:Data):Data{
 const join=<T extends {id:string}>(x:T[],y:T[])=>[...new Map([...x,...y].map(i=>[i.id,i])).values()];
 return {...a,entries:join(a.entries,b.entries),goals:join(a.goals,b.goals),habits:join(a.habits,b.habits.map(h=>({...h,log:[...new Set([...(a.habits.find(i=>i.id===h.id)?.log??[]),...h.log])]})))};
}
