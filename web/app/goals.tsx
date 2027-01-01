import {useState,type FormEvent} from 'react';
import {Check,ChevronRight,Flag,Plus} from 'lucide-react';
import {date,key,months,progress,today,type Goal} from './model';
import {Empty,Ring,Tabs} from './bits';

export const goalPeriods=['year','quarter','month','all'] as const;
type Period=typeof goalPeriods[number];
/** This month in 2027, or the nearest one when it isn't 2027 yet or any more. */
export const monthNow=()=>{const d=date(today());return d.getFullYear()<2027?1:d.getFullYear()>2027?12:d.getMonth()+1};
const share=(goals:Goal[])=>goals.length?goals.reduce((n,g)=>n+progress(g),0)/goals.length:0;
const quarter=(m:number)=>Math.ceil(m/3);

function Line({placeholder,label,onAdd}:{placeholder:string;label:string;onAdd:(title:string)=>void}){
 const [text,setText]=useState('');
 return <form className="line-add" onSubmit={(e:FormEvent)=>{e.preventDefault();if(text.trim())onAdd(text.trim());setText('')}}><Plus size={16}/><input value={text} onChange={e=>setText(e.target.value)} placeholder={placeholder} aria-label={label} enterKeyHint="done"/></form>;
}

export function Goals({goals,period,setPeriod,month,setMonth,target,onToggle,onOpen,onNew,onAdd,onStep}:{goals:Goal[];period:Period;setPeriod:(p:Period)=>void;month:number;setMonth:(m:number)=>void;target?:number;onToggle:(g:Goal,step?:number)=>void;onOpen:(g:Goal)=>void;onNew:()=>void;onAdd:(title:string)=>void;onStep:(g:Goal,title:string)=>void}){
 const q=quarter(month),inQuarter=(n:number)=>goals.filter(g=>g.month&&quarter(g.month)===n),inMonth=(m:number)=>goals.filter(g=>g.month===m);
 const list=period==='year'?goals.filter(g=>!g.month):period==='quarter'?inQuarter(q):period==='month'?inMonth(month):goals;
 const name=period==='year'?'Your 2027':period==='quarter'?'Quarter '+q:period==='month'?months[month-1]:'Every goal';
 const finished=list.filter(g=>progress(g)===1).length,ends=key(new Date(2027,period==='month'?month:period==='quarter'?q*3:12,0));
 const left=Math.round((date(ends).getTime()-date(today()).getTime())/864e5)+1;
 const groups=period==='year'||period==='month'?[undefined]:[...new Set(list.map(g=>g.month??0))].sort((a,b)=>a-b);
 const card=(g:Goal)=>{const p=progress(g);return <article className={'surface goal-card '+(p===1?'finished':'')} key={g.id}>
  <div className="goal-title">{g.steps?.length?<Ring value={p} size={40}>{p<1?Math.round(p*100):undefined}</Ring>:<button className={'check big '+(g.done?'checked':'')} onClick={()=>onToggle(g)} aria-label={(g.done?'Reopen ':'Complete ')+g.title}>{g.done&&<Check size={17}/>}</button>}<button onClick={()=>onOpen(g)}><strong>{g.title}</strong></button><ChevronRight size={17}/></div>
  {g.steps?.map((st,i)=><button key={i} className={'step '+(st.done?'complete':'')} onClick={()=>onToggle(g,i)}><span className={'check '+(st.done?'checked':'')}>{st.done&&<Check size={13}/>}</span>{st.title}</button>)}
  <Line placeholder="Add a step" label={'Add a step to '+g.title} onAdd={t=>onStep(g,t)}/>
 </article>};
 return <div className="goals">
  <Tabs label="Goal period" value={period} onChange={setPeriod} options={[['year','Year'],['quarter','Quarter'],['month','Month'],['all','All']]}/>
  {period==='quarter'&&<div className="period-row quarters">{[1,2,3,4].map(n=>{const own=inQuarter(n);return <button key={n} className={n===q?'active':''} aria-pressed={n===q} onClick={()=>setMonth(n===quarter(monthNow())?monthNow():n*3-2)}><Ring value={share(own)} size={30}>{own.length||''}</Ring><span><b>Q{n}</b><small>{months[n*3-3].slice(0,3)} – {months[n*3-1].slice(0,3)}</small></span></button>})}</div>}
  {period==='month'&&<div className="period-row">{months.map((m,i)=>{const own=inMonth(i+1);return <button key={m} ref={i+1===month?el=>{const row=el?.parentElement;if(el&&row)row.scrollLeft=el.offsetLeft-row.clientWidth/2+el.clientWidth/2}:undefined} className={(i+1===month?'active ':'')+(i+1===monthNow()?'current':'')} aria-pressed={i+1===month} aria-label={m+', '+own.length+(own.length===1?' goal':' goals')} onClick={()=>setMonth(i+1)}><Ring value={share(own)} size={30}>{own.length||''}</Ring><b>{m.slice(0,3)}</b></button>})}</div>}
  <section className="hero"><Ring value={share(list)} size={92}><b>{Math.round(share(list)*100)}%</b></Ring><div><h2>{name}</h2><p>{list.length?finished+' of '+list.length+' done':'No goals yet'}{left>0&&period!=='all'&&' · '+left+(left===1?' day':' days')+' left'}</p></div></section>
  {!goals.length?<section className="surface"><Empty icon={Flag} title="What do you want to achieve?" description="Start with one for the year, then break it into months." action="Create goal" onClick={onNew}/></section>
  :groups.map(m=>{const own=(m==null?list:list.filter(g=>(g.month??0)===m)).sort((a,b)=>Number(progress(a)===1)-Number(progress(b)===1));return <section key={m??'all'}>{m!=null&&<h2 className="group-name">{m?months[m-1]:'Year'}</h2>}<div className="cards-grid">{own.map(card)}</div></section>})}
  <div className="surface goal-new"><Line label="Add a goal" placeholder={target?'Add a goal for '+months[target-1]:'Add a goal for the year'} onAdd={onAdd}/></div>
 </div>;
}
