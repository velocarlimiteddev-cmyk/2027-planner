import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {Check} from 'lucide-react';
import {clock,date,first,last,pretty,today,type Entry} from './model';
import {style} from './bits';
import {lanes,length} from './lanes';

const step=15;

/** One day or a week on a clock: tap a free spot to add, drag an entry to move it. */
export function TimeGrid({days,selected,entries,h24,colour,onDay,onToggle,onOpen,onAdd,onMove}:{days:string[];selected:string;entries:(d:string)=>Entry[];h24:boolean;colour:(e:Entry)=>string;onDay:(d:string)=>void;onToggle:(e:Entry)=>void;onOpen:(e:Entry)=>void;onAdd:(d:string,start:number)=>void;onMove:(e:Entry,d:string,start:number)=>void}){
 const [now,setNow]=useState(()=>new Date()),[drag,setDrag]=useState<{id:string;x:number;y:number;dx:number;days:number;minutes:number}|null>(null),dragged=useRef(false);
 useEffect(()=>{const t=setInterval(()=>setNow(new Date()),60000);return()=>clearInterval(t)},[]);
 const week=days.length>1,timed=(d:string)=>entries(d).filter(e=>e.start!=null),loose=(d:string)=>entries(d).filter(e=>e.start==null);
 const all=days.flatMap(timed),from=Math.min(7,...all.map(e=>Math.floor(e.start!/60))),to=Math.max(21,...all.map(e=>Math.ceil((e.start!+length(e))/60)));
 const hour=week?46:54,top=(n:number)=>(n/60-from)*hour,minute=now.getHours()*60+now.getMinutes(),ok=(d:string)=>d>=first&&d<=last;

 function start(ev:PointerEvent<HTMLElement>,e:Entry){
  if(ev.pointerType!=='mouse'||ev.button)return;
  dragged.current=false;
  setDrag({id:e.id,x:ev.clientX,y:ev.clientY,dx:ev.currentTarget.closest('.time-column')!.getBoundingClientRect().width,days:0,minutes:0});
 }
 function move(ev:PointerEvent<HTMLElement>,e:Entry,column:number){
  if(drag?.id!==e.id)return;
  // Taking the pointer any earlier would swallow plain clicks.
  if(!dragged.current&&Math.hypot(ev.clientX-drag.x,ev.clientY-drag.y)>4){dragged.current=true;ev.currentTarget.setPointerCapture(ev.pointerId)}
  if(!dragged.current)return;
  const wanted=Math.round((e.start!+(ev.clientY-drag.y)/hour*60)/step)*step,limit=Math.min(to*60,1440)-length(e);
  const target=Math.max(0,Math.min(days.length-1,column+Math.round((ev.clientX-drag.x)/drag.dx)));
  setDrag({...drag,minutes:Math.max(from*60,Math.min(limit,wanted))-e.start!,days:ok(days[target])?target-column:0});
 }
 function drop(e:Entry,column:number){if(drag?.id===e.id&&(drag.minutes||drag.days))onMove(e,days[column+drag.days],e.start!+drag.minutes);setDrag(null);setTimeout(()=>{dragged.current=false})}

 return <div className={'time-grid '+(week?'time-week':'')}>
  {week&&<div className="time-head"><span/>{days.map(d=><div key={d} className={(d===today()?'now ':'')+(d===selected?'chosen':'')}><button disabled={!ok(d)} onClick={()=>onDay(d)} aria-label={'Open '+pretty(d,{dateStyle:'full'})}><span>{pretty(d,{weekday:'short'})}</span><b>{date(d).getDate()}</b></button>
   {loose(d).map(e=><div key={e.id} className={'time-loose '+(e.done?'complete':'')} style={style(colour(e))}>{e.type==='task'&&<button className={'check '+(e.done?'checked':'')} aria-label={(e.done?'Uncheck ':'Complete ')+e.title} onClick={()=>onToggle(e)}>{e.done&&<Check size={10}/>}</button>}<button onClick={()=>onOpen(e)}>{e.title}</button></div>)}
  </div>)}</div>}
  <div className="time-body" style={{height:(to-from)*hour}}>
   <div className="time-hours">{Array.from({length:to-from},(_,i)=><span key={i} style={{top:i*hour}}>{clock((from+i)*60,h24).replace(':00 ',' ')}</span>)}</div>
   {days.map((d,column)=><div key={d} className={'time-column '+(ok(d)?'':'off')} style={{backgroundSize:'100% '+hour+'px'}}>
    {ok(d)&&<button className="time-add" aria-label={'Add on '+pretty(d,{dateStyle:'full'})} onClick={ev=>{const y=ev.detail?ev.clientY-ev.currentTarget.getBoundingClientRect().top:(9-from)*hour;onAdd(d,Math.min(1410,Math.floor((from*60+y/hour*60)/30)*30))}}/>}
    {lanes(timed(d)).map(({e,lane,of})=>{const own=drag?.id===e.id&&dragged.current?drag:null,height=Math.max(20,length(e)/60*hour-2),begin=e.start!+(own?.minutes??0);return <div key={e.id} className={'time-block '+(e.done?'complete ':'')+(own?'moving ':'')+(height<38?'short':'')} style={{...style(colour(e)),top:top(begin),height,left:lane/of*100+'%',width:`calc(${100/of}% - 3px)`,transform:own?.days?`translateX(${own.days*own.dx}px)`:undefined}} onPointerLeave={()=>{if(!dragged.current)setDrag(null)}} onPointerDown={ev=>start(ev,e)} onPointerMove={ev=>move(ev,e,column)} onPointerUp={()=>drop(e,column)} onPointerCancel={()=>setDrag(null)}>
     <button className="time-open" onClick={()=>{if(!dragged.current)onOpen(e)}}><strong>{e.title}</strong><small>{clock(begin,h24)}{e.end!=null&&' – '+clock(begin+length(e),h24)}</small></button>
     {e.type==='task'&&<button className={'check '+(e.done?'checked':'')} aria-label={(e.done?'Uncheck ':'Complete ')+e.title} onPointerDown={ev=>ev.stopPropagation()} onClick={()=>onToggle(e)}>{e.done&&<Check size={12}/>}</button>}
    </div>})}
    {d===today()&&minute>=from*60&&minute<=to*60&&<i className="time-now" style={{top:top(minute)}}/>}
   </div>)}
  </div>
 </div>;
}
