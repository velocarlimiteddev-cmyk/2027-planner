'use client';
import {useEffect,useMemo,useState,type CSSProperties} from 'react';
import {CalendarDays,Check,Flame,Share2,Trophy} from 'lucide-react';
import {add,clamp,date,dow,months,pretty,streak,week} from './model';
import {Ring,contrastInk,style} from './bits';
import {dayShares,longest,type Profile,type PublicGoal,type PublicHabit} from './public';

const refresh=20000;
const yearDays=(sunday:boolean)=>Array.from({length:371},(_,i)=>add(week('2027-01-01',sunday),i));
const inYear=(d:string)=>date(d).getFullYear()===2027;
const Months=()=><div className="heat-labels">{months.map(m=><span key={m}>{m.slice(0,3)}</span>)}</div>;

function Habit({h,today,sunday}:{h:PublicHabit;today:string;sunday:boolean}){
 const log=new Set(h.log),now=streak(h,today),best=longest(h,today);
 return <article className="surface habit-card" style={style(h.color)}>
  <div className="goal-title"><strong>{h.name}</strong><span className="streak"><Flame size={17}/><b key={now}>{now}</b> streak</span></div>
  <div className="habit-week">{Array.from({length:7},(_,i)=>add(week(today,sunday),i)).map(d=><div key={d} className={(log.has(d)?'logged ':'')+(h.days.includes(dow(d))?'':'off ')+(d===today?'now':'')}><small>{pretty(d,{weekday:'short'})}</small><b>{log.has(d)?<Check size={17}/>:date(d).getDate()}</b></div>)}</div>
  <div className="heat-scroll"><Months/><div className="heatmap" role="img" aria-label={h.name+': '+h.log.length+' days logged'}>{yearDays(sunday).map(d=><i key={d} title={pretty(d,{month:'short',day:'numeric'})} className={log.has(d)&&inYear(d)?'logged':!inYear(d)||!h.days.includes(dow(d))?'off':''}/>)}</div></div>
  {best>0&&<p className="best"><Trophy size={13}/> Best {best}</p>}
 </article>;
}
function Goal({g}:{g:PublicGoal}){const p=g.done/g.total;return <article className="surface public-goal"><Ring value={p} size={44}>{p<1?Math.round(p*100):undefined}</Ring><div><strong>{g.title}</strong><small>{g.month?months[g.month-1]:'2027'}{g.total>1&&' · '+g.done+' of '+g.total}</small></div></article>}

export function PublicView({username,initial}:{username:string;initial:Profile|null}){
 const [page,setPage]=useState(initial),[state,setState]=useState<'live'|'lost'|'gone'>(initial?'live':'lost'),[copied,setCopied]=useState(false);
 useEffect(()=>{
  let stopped=false,busy=false;
  const load=async()=>{
   if(busy||document.hidden)return;busy=true;
   try{const r=await fetch('/api/planner?action=public&username='+encodeURIComponent(username),{cache:'no-store'});if(stopped)return;if(r.status===404){setPage(null);setState('gone')}else if(r.ok){setPage(await r.json());setState('live')}else setState('lost')}catch{if(!stopped)setState('lost')}finally{busy=false}
  };
  if(!initial)void load();
  const timer=setInterval(load,refresh);document.addEventListener('visibilitychange',load);
  return()=>{stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',load)};
 },[username]);// eslint-disable-line react-hooks/exhaustive-deps
 const shares=useMemo(()=>dayShares(page?.habits??[]),[page]);
 async function share(){
  const url=location.origin+'/@'+username;
  if(navigator.share&&matchMedia('(pointer: coarse)').matches){try{await navigator.share({title:document.title,url})}catch{/* Closed without sharing. */}return}
  try{await navigator.clipboard.writeText(url);setCopied(true);setTimeout(()=>setCopied(false),2000)}catch{window.prompt('Copy this link',url)}
 }
 if(!page)return <main className="workspace public"><div className="public-page public-missing"><div className="brand-icon"><CalendarDays size={23}/></div><h1>{state==='gone'?'This page is off':'Couldn’t load this page'}</h1>{state==='lost'&&<p>Trying again…</p>}<a className="primary" href="/">Open the planner</a></div></main>;
 const today=clamp(page.today),due=page.habits.filter(h=>h.days.includes(dow(today))),done=due.filter(h=>h.log.includes(today)).length;
 const showed=new Set(page.habits.flatMap(h=>h.log)).size,top=Math.max(0,...page.habits.map(h=>streak(h,today))),best=Math.max(0,...page.habits.map(h=>longest(h,today))),finished=page.goals.filter(g=>g.done===g.total).length;
 const goals=[...page.goals].sort((a,b)=>Number(a.done===a.total)-Number(b.done===b.total)||(a.month??13)-(b.month??13));
 return <main className="workspace public" style={{'--accent':page.accent,'--mark':page.accent,'--accent-ink':contrastInk(page.accent)} as CSSProperties}>
  <div className="public-page">
   <header className="public-head">
    <div className="public-avatar">{[...page.name][0]?.toUpperCase()}</div>
    <div className="public-who"><h1>{page.name}</h1><p>@{page.username}<span className={'live '+(state==='live'?'':'lost')} role="status"><i/>{state==='live'?'Live':'Reconnecting'}</span></p></div>
    <button className="secondary" onClick={share}>{copied?<Check size={16}/>:<Share2 size={16}/>}{copied?'Copied':'Share'}</button>
   </header>
   {page.habits.length>0&&<section className="public-hero">
    <div className="public-stats">
     <div className="top-streak"><Flame size={42}/><b key={top}>{top}</b><span>day streak</span></div>
     <div><b>{best}</b><span>Best streak</span></div>
     <div><b>{showed}</b><span>Days showed up</span></div>
     <div><b>{done}<small>/{due.length}</small></b><span>Done today</span></div>
    </div>
    <div className="heat-scroll"><Months/><div className="heatmap" role="img" aria-label={'2027: '+shares.size+' days with at least one habit done'}>{yearDays(page.sundayStart).map(d=>{const n=shares.get(d);return <i key={d} title={pretty(d,{month:'short',day:'numeric'})} className={n?'logged':inYear(d)?'':'off'} style={n?{opacity:.3+.7*n}:undefined}/>})}</div></div>
   </section>}
   {page.habits.length>0&&<section><h2 className="group-name">Streaks</h2><div className="cards-grid habit-cards">{page.habits.map((h,i)=><Habit key={i+h.name} h={h} today={today} sunday={page.sundayStart}/>)}</div></section>}
   {goals.length>0&&<section><h2 className="group-name">Goals <small>{finished}/{goals.length}</small></h2><div className="cards-grid">{goals.map((g,i)=><Goal key={i+g.title} g={g}/>)}</div></section>}
   {!page.habits.length&&!goals.length&&<section className="surface public-empty">Nothing here yet.</section>}
   <footer className="public-foot"><a href="/"><CalendarDays size={16}/> Make your own 2027 planner</a></footer>
  </div>
 </main>;
}
