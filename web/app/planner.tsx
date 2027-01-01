'use client';
import {useEffect,useMemo,useRef,useState,type CSSProperties,type FormEvent,type MouseEvent} from 'react';
import {CalendarDays,CalendarRange,Calendar,LayoutGrid,Flag,Repeat,Search,Palette,Plus,ChevronLeft,ChevronRight,Check,Clock,X,Trash2,Download,Upload,ArrowUpRight,Cloud,CloudOff,StickyNote,Flame,Sun,Monitor,Moon,PanelRightClose,PanelRightOpen,Database,FileJson,FileSpreadsheet,ChevronDown,Sparkles,Bell,Globe} from 'lucide-react';
import {type Data,type Entry,type Goal,type Habit,type Settings,initial,months,days,views,viewAt,viewPath,id,date,key,add,clamp,today,dow,week,grid,pretty,clock,hex,marks,papers,presets,progress,streak,validate,merge,first,last} from './model';
import {DatePicker,TimePicker,ColourPicker,calendarDays} from './controls';
import {exportPlanner} from './exports';
import {useReminders} from './reminders.ts';
import {Plan,forgetChats} from './plan';
import {Empty,IconButton,Tabs,contrastInk,luminance,rgb,style,useKept} from './bits';
import {Goals,goalPeriods,monthNow} from './goals';
import {TimeGrid} from './timegrid';
import {PublicSettings,useShare} from './share';
type Account={id:string;email:string;name:string};
const accountEndpoint='/api/planner';
const oauthReturnKey='planner-oauth-return';
type Editor={kind:'entry';item:Entry}|{kind:'goal';item:Goal}|{kind:'habit';item:Habit};
const icons=[LayoutGrid,Calendar,CalendarRange,CalendarDays,Flag,Repeat,Sparkles];
const reminderText={loading:'Checking…',unsupported:'This browser can’t show notifications.',install:'On iPhone, tap Share, then Add to Home Screen, and open the planner from there.',blocked:'Blocked. Allow notifications for this site in your browser settings.',off:'Get reminders on this device.',page:'On while the planner is open. Sign in with Google to get them when it’s closed.',waiting:'On while the planner is open. The server isn’t sending yet.',on:'On, even when the planner is closed.'};
function readableAccent(accent:string,paper:string,dark:boolean){const bg=luminance(paper),end=dark?255:0,base=rgb(accent);for(let amount=0;amount<=100;amount+=5){const c='#'+base.map(n=>Math.round(n+(end-n)*amount/100).toString(16).padStart(2,'0')).join('');const l=luminance(c);if((Math.max(l,bg)+.05)/(Math.min(l,bg)+.05)>=4.5)return c}return dark?'#ffffff':'#171a21'}
const typeNames={task:'Task',event:'Event',note:'Note'};
const localKey='planner-2027-web-v1';
function upsert<T extends {id:string}>(all:T[],item:T){return all.some(x=>x.id===item.id)?all.map(x=>x.id===item.id?item:x):[...all,item]}
export default function Planner({start}:{start:number|null}){
 const [data,setData]=useState<Data>(initial),[ready,setReady]=useState(false),[view,setView]=useState(start??1),[selected,setSelected]=useState('2027-01-01'),[month,setMonth]=useState(0),[systemDark,setSystemDark]=useState(false),[editor,setEditor]=useState<Editor|null>(null),[panel,setPanel]=useState<'search'|'settings'|'data'|null>(null),[query,setQuery]=useState(''),[notice,setNotice]=useState(''),[quick,setQuick]=useState(''),[showAgenda,setShowAgenda]=useState(true),[account,setAccount]=useState<Account|null>(null),[syncBusy,setSyncBusy]=useState(false),[authBusy,setAuthBusy]=useState(false),[pendingImport,setPendingImport]=useState<{data:Data;source:string}|null>(null),[confirmCloud,setConfirmCloud]=useState(false),[confirmDelete,setConfirmDelete]=useState(false),[confirmReset,setConfirmReset]=useState(false),[backup,setBackup]=useState(''),[chats,setChats]=useState(0),[settingsTab,setSettingsTab]=useState<'appearance'|'calendar'|'account'|'public'>('appearance');
 const inputRef=useRef<HTMLInputElement>(null);
 const [accountLoading,setAccountLoading]=useState(true);
 const [authError,setAuthError]=useState('');
 const newLabel=view===4?'Add goal':view===5?'Add habit':'Add item';
 const s=data.settings, dark=s.look==='dark'||(s.look==='system'&&systemDark), colors=marks(s.accent), accent=hex(s.accent), paper=papers[s.paper]??papers[0];
 const itemColor=(item:{color?:number;customColor?:string})=>item.customColor&&/^#[a-fA-F0-9]{6}$/.test(item.customColor)?item.customColor:colors[item.color??0]||accent;
 const weekdayLabels=s.sundayStart?['Sun',...days.slice(0,6)]:days;
 useEffect(()=>{const linked=new URLSearchParams(location.search).get('day');try{const raw=localStorage.getItem(localKey);if(raw){const d=validate(JSON.parse(raw));setData(start!=null&&start<4?{...d,settings:{...d.settings,view:start}}:d);if(start==null)show(d.settings.view,true)}else if(start==null)show(1,true);localStorage.removeItem('planner-sync-key')}catch{setNotice('Could not read saved planner. Your original file is unchanged.')}const now=today();if(linked&&/^\d{4}-\d{2}-\d{2}$/.test(linked)&&linked>=first&&linked<=last){select(linked);show(3,true);setReady(true)}else{setSelected(now);setMonth(Math.max(0,Math.min(11,date(now).getMonth()+(date(now).getFullYear()===2026?-11:date(now).getFullYear()===2028?11:0))));setReady(true)}const m=matchMedia('(prefers-color-scheme: dark)');const change=()=>setSystemDark(m.matches);change();m.addEventListener('change',change);return()=>m.removeEventListener('change',change)},[]);
 const saved=useRef(false);
 useEffect(()=>{if(!ready)return;if(!saved.current){saved.current=true;return}try{localStorage.setItem(localKey,JSON.stringify(data))}catch{setNotice('Could not save locally. Export a backup before leaving.')}},[data,ready]);
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),6000);return()=>clearTimeout(t)},[notice]);
 const byDay=useMemo(()=>{const map:Record<string,Entry[]>={};for(const e of data.entries)(map[e.date]??=[]).push(e);for(const v of Object.values(map))v.sort((a,b)=>(a.start??-1)-(b.start??-1));return map},[data.entries]);
 const [lens,setLens]=useKept<'all'|'once'|'task'>('calendar','all',['all','once','task']),[period,setPeriod]=useKept('goals','year',goalPeriods),[goalMonth,setGoalMonth]=useState(monthNow());
 // Things that repeat, like a daily routine, so the calendar can put one-off plans first.
 const routine=useMemo(()=>{const k=(e:Entry)=>[e.type,e.title.toLowerCase(),e.start,e.end].join('|'),n=new Map<string,number>();for(const e of data.entries)n.set(k(e),(n.get(k(e))??0)+1);return new Set(data.entries.filter(e=>n.get(k(e))!>3).map(e=>e.id))},[data.entries]);
 const shown=useMemo(()=>lens==='all'?byDay:Object.fromEntries(Object.entries(byDay).map(([d,all])=>[d,all.filter(e=>lens==='task'?e.type==='task':!routine.has(e.id))])),[byDay,lens,routine]);
 const on=(d:string)=>shown[d]??[];
 const busiest=useMemo(()=>Math.max(1,...Object.values(shown).map(a=>a.length)),[shown]);
 const select=(d:string,next?:number)=>{setSelected(clamp(d));const dt=date(d);setMonth(dt.getFullYear()===2026?0:dt.getFullYear()===2028?11:dt.getMonth());if(next!==undefined)changeView(next)};
 /** Opens a page and keeps the address in step. Next keeps its own notes in history.state, so they are passed on. */
 function show(v:number,replace=false){
  setView(v);
  if(replace)history.replaceState(history.state,'',viewPath(v)+location.hash);
  else if(viewAt(location.pathname)!==v)history.pushState(null,'',viewPath(v));
 }
 useEffect(()=>{const back=()=>{const v=viewAt(location.pathname);if(v==null)return;setView(v);if(v<4)setData(d=>({...d,settings:{...d.settings,view:v}}))};window.addEventListener('popstate',back);return()=>window.removeEventListener('popstate',back)},[]);
 useEffect(()=>{document.title=views[view]+' · 2027 Planner'},[view]);
 const link=(v:number)=>({href:viewPath(v),'aria-current':view===v?'page' as const:undefined,onClick:(e:MouseEvent)=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();changeView(v)}});
 function changeView(v:number){show(v);if(v===6)setNotice('');if(v<4)setData(d=>({...d,settings:{...d.settings,view:v}}))}
 function settings(p:Partial<Settings>){setData(d=>({...d,settings:{...d.settings,...p}}))}
 function step(n:number){if(view===1){const m=Math.max(0,Math.min(11,month+n));setMonth(m);setSelected(key(new Date(2027,m,Math.min(date(selected).getDate(),new Date(2027,m+1,0).getDate()))))}else if(view===2||view===3){select(add(selected,n*(view===2?7:1)))}}
 function newEntry(d=selected,start?:number){setEditor({kind:'entry',item:{id:id(),type:'task',date:clamp(d),title:'',start,color:0}})}
 const goalTarget=period==='month'?goalMonth:period==='quarter'?(Math.ceil(goalMonth/3)===Math.ceil(monthNow()/3)?monthNow():Math.ceil(goalMonth/3)*3-2):undefined;
 function newItem(){if(view===4)setEditor({kind:'goal',item:{id:id(),title:'',steps:[],month:goalTarget}});else if(view===5)setEditor({kind:'habit',item:{id:id(),name:'',days:[1,2,3,4,5,6,7],log:[]}});else newEntry()}
 useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(e.key==='Escape'){if(pendingImport){setPendingImport(null);return}if(confirmCloud){setConfirmCloud(false);return}if(confirmDelete){setConfirmDelete(false);return}if(confirmReset){setConfirmReset(false);return}setEditor(null);setPanel(null);return}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();setPanel('search');return}if(editor||panel||pendingImport||confirmCloud||confirmDelete||confirmReset||/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)||e.ctrlKey||e.metaKey||e.altKey)return;if(/^[1-7]$/.test(e.key))changeView(Number(e.key)-1);else if(e.key==='ArrowLeft')step(-1);else if(e.key==='ArrowRight')step(1);else if(e.key.toLowerCase()==='n')newItem();else if(e.key.toLowerCase()==='t')select(today(),view===0?3:undefined)};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)});
 function moveEntry(e:Entry,d:string,start:number){const end=e.end==null?undefined:e.end-e.start!+start;setData(all=>({...all,entries:all.entries.map(x=>x.id===e.id?{...x,date:d,start,end}:x)}));setNotice(e.title+' moved to '+(d===e.date?'':pretty(d,{weekday:'short'})+', ')+clock(start,s.h24))}
 function toggleEntry(e:Entry){setData(d=>({...d,entries:d.entries.map(x=>x.id===e.id?{...x,done:!x.done}:x)}))}
 function toggleHabit(h:Habit,d:string){setData(prev=>({...prev,habits:prev.habits.map(x=>x.id===h.id?{...x,log:x.log.includes(d)?x.log.filter(k=>k!==d):[...x.log,d]}:x)}))}
 function toggleGoal(g:Goal,i?:number){setData(d=>({...d,goals:d.goals.map(x=>x.id!==g.id?x:i==null?{...x,done:!x.done}:{...x,steps:x.steps?.map((st,j)=>j===i?{...st,done:!st.done}:st)})}))}
 function save(e:FormEvent){e.preventDefault();if(!editor)return;
  if(editor.kind==='entry'){const item={...editor.item,title:editor.item.title.trim()||editor.item.body?.trim().split('\n')[0]||''};if(!item.title){setNotice('Add a title or note first.');return}if(item.remind!=null&&item.start==null){setNotice('Set a start time to use a reminder.');return}if(item.end!=null&&(item.start==null||item.end<=item.start)){setNotice('End time must be after start time.');return}setData(d=>({...d,entries:upsert(d.entries,item)}))}
  if(editor.kind==='entry'&&editor.item.remind!=null&&!reminders.asked())void reminders.enable();
  if(editor.kind==='goal'){const item={...editor.item,title:editor.item.title.trim(),steps:editor.item.steps?.filter(x=>x.title.trim())};if(!item.title)return;setData(d=>({...d,goals:upsert(d.goals,item)}))}
  if(editor.kind==='habit'){const item={...editor.item,name:editor.item.name.trim()};if(!item.name||!item.days.length){setNotice('Choose at least one weekday.');return}setData(d=>({...d,habits:upsert(d.habits,item)}))}
  setEditor(null);setNotice('Saved');
 }
 function remove(){if(!editor)return;setConfirmDelete(false);const k=editor.kind==='entry'?'entries':editor.kind==='goal'?'goals':'habits';setData(d=>({...d,[k]:d[k].filter(x=>x.id!==editor.item.id)}));setEditor(null);setNotice('Deleted')}
 function exportData(format:'json'|'entries'|'goals'|'habits'|'ics'='json'){exportPlanner(data,format);setNotice('Export downloaded')}
 async function importData(file?:File){if(!file)return;try{const imported=validate(JSON.parse(await file.text()));setPendingImport({data:imported,source:file.name})}catch{setNotice('Invalid backup. Nothing was changed.')}finally{if(inputRef.current)inputRef.current.value=''}}
 function finishImport(replace:boolean){if(!pendingImport)return;const imported=pendingImport.data;setData(d=>replace?imported:merge(d,imported));if(replace)changeView(imported.settings.view);setPendingImport(null);setNotice(replace?'Planner restored':'Backup merged')}
 const authInitialized=useRef(false);
 useEffect(()=>{
  if(authInitialized.current)return;
  authInitialized.current=true;
  const fragment=new URLSearchParams(location.hash.slice(1));
  const code=fragment.get('planner_code');
  const callbackError=fragment.get('planner_error');
  if(code||callbackError)history.replaceState(history.state,'',location.pathname+location.search);

  async function initialize(){
   try{
    if(code||callbackError){
     const verifier=sessionStorage.getItem('planner-oauth-verifier');
     const returnTo=sessionStorage.getItem(oauthReturnKey);
     sessionStorage.removeItem('planner-oauth-verifier');
     sessionStorage.removeItem(oauthReturnKey);
     if(returnTo){
      try{
       const previous=JSON.parse(returnTo);
       if(Number.isInteger(previous.view)&&previous.view>=0&&previous.view<views.length)show(previous.view,true);
       if(typeof previous.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(previous.date)&&previous.date>=first&&previous.date<=last)select(previous.date);
       if(previous.account===true||previous.shared===true){setSettingsTab(previous.shared===true?'public':'account');setPanel('settings')}
      }catch{/* The planner still opens normally if the saved view cannot be restored. */}
     }
     if(callbackError){
      if(callbackError==='cancelled')throw Error('Google sign-in was cancelled. You can try again whenever you’re ready.');
      if(callbackError==='google_failed')throw Error('Google sign-in couldn’t finish. Please try again.');
      throw Error('Your sign-in request expired. Select Continue with Google to start again.');
     }
     if(!verifier)throw Error('Please restart Google sign-in in this tab.');
     const response=await fetch(accountEndpoint+'?action=exchange',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,verifier}),
     });
     if(!response.ok)throw Error('Google sign-in couldn’t finish. Please try again.');
     const result=await response.json();
     setAccount(result.user);
     setNotice('Signed in with Google');
     return;
    }
    const response=await fetch(accountEndpoint+'?action=me',{cache:'no-store'});
    if(response.ok){const result=await response.json();setAccount(result.user)}
   }catch(e){
    if(code||callbackError)setAuthError(e instanceof Error?e.message:'Google sign-in couldn’t finish. Please try again.');
   }finally{setAccountLoading(false)}
  }
  void initialize();
 },[]);

 async function signIn(){
  if(authBusy||accountLoading)return;
  setAuthError('');
  setAuthBusy(true);
  try{
   const verifier=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
   const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
   const challenge=btoa(String.fromCharCode(...new Uint8Array(hash))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
   sessionStorage.setItem('planner-oauth-verifier',verifier);
   sessionStorage.setItem(oauthReturnKey,JSON.stringify({view,date:selected,account:panel==='settings'&&settingsTab==='account',shared:panel==='settings'&&settingsTab==='public'}));
   const response=await fetch(accountEndpoint+'?action=start',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({challenge}),
   });
   if(!response.ok)throw Error('Google sign-in is temporarily unavailable. Please try again.');
   const result=await response.json();
   location.assign(result.url);
  }catch{
   try{sessionStorage.removeItem('planner-oauth-verifier');sessionStorage.removeItem(oauthReturnKey)}catch{/* Storage may be disabled. */}
   setAuthError(navigator.onLine?'Google sign-in couldn’t start. Please try again.':'Connect to the internet and try signing in again.');
   setAuthBusy(false);
  }
 }
 function openAccount(){
  setSettingsTab('account');
  setPanel('settings');
 }
 function googleButton(){
  return <button type="button" className="google-button secondary" disabled={accountLoading||authBusy} onClick={signIn}>
   <span className="google-g" aria-hidden="true">G</span>
   {accountLoading?'Checking account…':authBusy?'Opening Google…':'Continue with Google'}
  </button>;
 }
 async function signOut(){
  setAuthBusy(true);
  try{await reminders.forget().catch(()=>{});const r=await fetch(accountEndpoint+'?action=logout',{method:'POST'});setAccount(null);setNotice(r.ok?'Signed out. Local planner kept.':'Signed out locally; server revocation could not be confirmed.')}catch{setNotice('Could not sign out. Retry when online.')}finally{setAuthBusy(false)}
 }
 const empty=!data.entries.length&&!data.goals.length&&!data.habits.length;
 async function askReset(){
  setConfirmReset(true);
  if(!account){setBackup('You’re not signed in, so there may be no cloud backup.');return}
  setBackup('Checking your cloud backup…');
  try{
   const response=await fetch(accountEndpoint,{cache:'no-store'});
   if(response.status===404){setBackup('You have no cloud backup.');return}
   if(!response.ok)throw Error();
   const b=validate(await response.json()),n=(x:number,one:string,many=one+'s')=>x.toLocaleString()+' '+(x===1?one:many);
   setBackup('Your cloud backup stays: '+[n(b.entries.length,'entry','entries'),n(b.goals.length,'goal'),n(b.habits.length,'habit')].join(', ')+'.');
  }catch{setBackup('Your cloud backup couldn’t be checked.')}
 }
 function reset(){
  if(share.page)void share.remove().catch(()=>setNotice('Your public page couldn’t be turned off. Turn it off in Settings.'));
  setData(d=>({...initial,settings:d.settings}));forgetChats();setChats(n=>n+1);
  setConfirmReset(false);setPanel(null);changeView(1);setNotice('Everything deleted');
 }
 async function cloud(mode:'GET'|'PUT'){
  if(!account){setNotice('Sign in with Google first.');return}
  if(mode==='PUT')setConfirmCloud(false);
  if(mode==='PUT'&&empty){setNotice('Your planner is empty, so your cloud backup was left as it is.');return}
  setSyncBusy(true);
  try{
   const response=await fetch(accountEndpoint,{method:mode,headers:mode==='PUT'?{'Content-Type':'application/json'}:undefined,body:mode==='PUT'?JSON.stringify(data):undefined,cache:'no-store'});
   if(response.status===401){setAccount(null);throw Error('Session expired. Sign in again.')}
   if(!response.ok)throw Error(response.status===404?'No cloud backup yet. Upload one first.':'Cloud request failed ('+response.status+')');
   if(mode==='GET'){const remote=validate(await response.json());setPendingImport({data:remote,source:'Your Google account backup'})}
   if(mode==='PUT')setNotice('Cloud backup saved')
  }catch(e){setNotice(e instanceof Error?e.message:'Cloud request failed')}finally{setSyncBusy(false)}
 }
 const share=useShare(data,ready,account?.id??null);
 const reminders=useReminders(data,ready,accountLoading?null:account?.id??null,d=>{if(d>=first&&d<=last){setPanel(null);setEditor(null);select(d,3)}});
 const weekDays=Array.from({length:7},(_,i)=>add(week(selected,s.sundayStart),i));
 const title=view===0?'2027':view===1?months[month]+' 2027':view===2?pretty(weekDays[0],{month:'short',day:'numeric'})+' – '+pretty(weekDays[6],{month:'short',day:'numeric'}):view===3?pretty(selected,{weekday:'long',month:'long',day:'numeric'}):views[view];
 const dayEntries=on(selected), done=dayEntries.filter(x=>x.type==='task'&&x.done).length,total=dayEntries.filter(x=>x.type==='task').length;
 const valid=(d:string)=>d>=first&&d<=last;
 function entryRow(e:Entry,compact=false){const c=itemColor(e);return <div key={e.id} className={'entry-row '+(compact?'compact ':'')+(e.done?'complete':'')} style={style(c)}>{e.type==='task'?<button className={'check '+(e.done?'checked':'')} aria-label={(e.done?'Uncheck ':'Complete ')+e.title} onClick={()=>toggleEntry(e)}>{e.done&&<Check size={13}/>}</button>:<span className="entry-symbol">{e.type==='event'?<Calendar size={15}/>:<StickyNote size={15}/>}</span>}<button className="entry-content" onClick={()=>setEditor({kind:'entry',item:e})}><strong>{e.title}</strong>{!compact&&e.body&&<small>{e.body}</small>}{e.start!=null&&<small>{clock(e.start,s.h24)}{e.end!=null?' – '+clock(e.end,s.h24):''}</small>}</button></div>}
 function dayList(){
  return <div className="agenda">
   <div className="agenda-heading">
    <div><div className="eyebrow">{pretty(selected,{weekday:'long'})}</div><h2>{pretty(selected,{month:'long',day:'numeric'})}</h2></div>
    <IconButton label="Open day" onClick={()=>changeView(3)}><ArrowUpRight size={19}/></IconButton>
   </div>
   {dayEntries.length>0&&<div className="agenda-top"><span>{dayEntries.length} {dayEntries.length===1?'item':'items'}</span>{total>0&&<span>{done}/{total} tasks</span>}</div>}
   {total>0&&<div className="progress"><i style={{width:done/total*100+'%'}}/></div>}
   {dayEntries.map(e=>entryRow(e))}
   <form className="quick agenda-quick" onSubmit={quickAdd}>
    <input value={quick} onChange={e=>setQuick(e.target.value)} placeholder="Write a task…" aria-label="Task for the selected date"/>
    <button className="secondary" type="submit" disabled={!ready||!quick.trim()}>Add task</button>
   </form>
   <button className="add-line" onClick={()=>newEntry()}><Plus size={17}/> Add with details</button>
  </div>
 }
 function monthGoals(m:number){const goals=data.goals.filter(g=>g.month===m+1);if(!goals.length)return null;const p=goals.reduce((n,g)=>n+progress(g),0)/goals.length;return <button className="mini-goals" onClick={()=>{setPeriod('month');setGoalMonth(m+1);changeView(4)}}><Flag size={13}/><span>{goals.filter(g=>progress(g)===1).length}/{goals.length} goals</span><span className="progress"><i style={{width:p*100+'%'}}/></span></button>}
 function mini(m:number){return <section className={'mini-month '+(month===m?'mini-current':'')} key={m}><button className="mini-month-title" onClick={()=>select(key(new Date(2027,m,1)),1)}><strong>{months[m]}</strong><ArrowUpRight size={15}/></button><div className="mini-grid">{weekdayLabels.map(d=><span className="mini-label" key={d}>{d[0]}</span>)}{grid(m,s.sundayStart).map(d=>date(d).getMonth()!==m?<span key={d}/>:<button type="button" key={d} style={{'--busy':Math.ceil(on(d).length/busiest*4)*9+'%'} as CSSProperties} className={(on(d).length?'has-entry ':'')+(d===selected?'selected-day ':'')+(d===today()?'mini-today':'')} aria-label={pretty(d,{dateStyle:'full'})} onClick={()=>select(d,1)}>{date(d).getDate()}</button>)}</div>{monthGoals(m)}</section>}
 const late=data.entries.filter(e=>e.type==='task'&&!e.done&&e.date<selected);
 const due=data.habits.filter(h=>h.days.includes(dow(selected)));
 function quickAdd(e:FormEvent){e.preventDefault();if(!ready||!quick.trim())return;setData(d=>({...d,entries:[...d.entries,{id:id(),type:'task',date:selected,title:quick.trim()}]}));setQuick('')}
 const searchMatches=useMemo(()=>{const q=query.trim().toLowerCase().split(/\s+/);return {entries:data.entries.filter(e=>q.every(w=>(e.title+' '+(e.body??'')+' '+e.date).toLowerCase().includes(w))),goals:data.goals.filter(g=>q.every(w=>(g.title+' '+g.steps?.map(x=>x.title).join(' ')).toLowerCase().includes(w))),habits:data.habits.filter(h=>q.every(w=>h.name.toLowerCase().includes(w))) }},[data,query]);
 return <div className={'workspace '+(dark?'dark':'')} style={{'--paper':paper[dark?2:1],'--accent':accent,'--accent-ink':contrastInk(accent),'--accent-text':readableAccent(accent,paper[dark?2:1],dark)} as CSSProperties}>
 <aside className="sidebar"><div className="brand"><div className="brand-icon"><CalendarDays size={23}/></div><div><b>2027</b><span>Planner</span></div></div><button className="primary new-button" onClick={newItem}><Plus size={20}/> {newLabel} <kbd>N</kbd></button><div className="nav-group"><span className="nav-label">Calendar</span>{views.slice(0,4).map((v,i)=>{const Icon=icons[i];return <a key={v} className={'nav-item '+(view===i?'active':'')} {...link(i)}><Icon size={19}/>{v}<kbd>{i+1}</kbd></a>})}</div><div className="nav-group"><span className="nav-label">Personal</span>{views.slice(4).map((v,i)=>{const Icon=icons[i+4];return <a key={v} className={'nav-item '+(view===i+4?'active':'')} {...link(i+4)}><Icon size={19}/>{v}<kbd>{i+5}</kbd></a>})}</div><div className="sidebar-bottom"><button className="nav-item" onClick={()=>{setSettingsTab('public');setPanel('settings')}}><Globe size={19}/>Public page{share.page&&<span className="status-dot"/>}</button><button className="nav-item" onClick={()=>setPanel('search')}><Search size={19}/>Search<kbd>⌘ F</kbd></button><button className="nav-item" onClick={()=>setPanel('data')}><Database size={19}/>Data & export</button><button className="nav-item" onClick={()=>setPanel('settings')}><Palette size={19}/>Settings</button><button className="local-status account-status" onClick={()=>{setSettingsTab('account');setPanel('settings')}}><span className="status-dot"/>{account?account.email:ready?'Stored on this device':'Loading planner'}</button></div></aside>
 <main className="main">
 <div className="account-bar">
  <span className="mobile-wordmark"><CalendarDays size={17}/> 2027 Planner</span>
  <div className="account-bar-actions">
   {!account&&!accountLoading&&<span className="guest-label">Guest mode</span>}
   {account?<button type="button" className="secondary account-shortcut" onClick={openAccount}>
    <span className="account-avatar" aria-hidden="true">{(account.name||account.email).slice(0,1).toUpperCase()}</span>
    My account
   </button>:googleButton()}
  </div>
 </div>
 {authError&&!panel&&<p className="sign-in-error" role="alert">{authError}</p>}
 <header className="topbar"><div className="header-title"><h1>{view<4?<DatePicker compact label="Jump to date" value={selected} sunday={s.sundayStart} onChange={d=>select(d,view===0?1:undefined)}>{title}</DatePicker>:title}</h1></div><div className="header-actions">{view>0&&view<4&&<div className="arrows"><IconButton label="Previous" onClick={()=>step(-1)} disabled={view===1?month===0:selected===first}><ChevronLeft size={21}/></IconButton><IconButton label="Next" onClick={()=>step(1)} disabled={view===1?month===11:selected===last}><ChevronRight size={21}/></IconButton></div>}{view<4&&<button className="secondary today" onClick={()=>select(today(),view===0?3:undefined)}><CalendarDays size={16}/><span>Today</span></button>}<div className="mobile-actions"><IconButton label="Search" onClick={()=>setPanel('search')}><Search size={21}/></IconButton><IconButton label="Settings" onClick={()=>setPanel('settings')}><Palette size={21}/></IconButton></div>{view===1&&<button className="agenda-toggle secondary" onClick={()=>setShowAgenda(!showAgenda)} aria-label="Toggle selected day panel">{showAgenda?<PanelRightClose size={18}/>:<PanelRightOpen size={18}/>}</button>}{view!==6&&<button className="primary header-new" onClick={newItem}><Plus size={18}/> {newLabel}</button>}</div></header>
 {view<4&&<div className="mobile-segments">{views.slice(0,4).map((v,i)=><a key={v} className={view===i?'active':''} {...link(i)}>{v}</a>)}</div>}
 {view<4&&data.entries.length>0&&<div className="lens"><Tabs label="Show" value={lens} onChange={setLens} options={[['all','Everything'],['once','Hide routine'],['task','Tasks']]}/></div>}
 {/* Pages are built ahead of time, so anything about today waits for the browser. */}
 {view!==6&&ready&&<div className="content" key={view}>
 {view===0&&<div className="year-grid">{months.map((_,m)=>mini(m))}</div>}
 {view===1&&<div className={'month-layout '+(!showAgenda?'no-agenda':'')}><section className="calendar-card"><div className="calendar-head">{weekdayLabels.map(d=><span key={d}>{d}</span>)}</div><div className="month-grid">{calendarDays(2027,month,s.sundayStart).map(d=>{const outside=date(d).getMonth()!==month, entries=[...on(d)].sort((a,b)=>Number(routine.has(a.id))-Number(routine.has(b.id)));return <div key={d} onClick={()=>valid(d)&&select(d)} className={'day-cell '+(outside?'outside ':'')+(d===selected?'selected-cell ':'')+(d===today()?'today-cell':'')}><button disabled={!valid(d)} className="day-select" onClick={()=>select(d)} onDoubleClick={()=>select(d,3)} aria-label={pretty(d,{dateStyle:'full'})}><span>{date(d).getDate()}</span></button>{valid(d)&&<><button className="cell-add" aria-label={'Add entry on '+d} onClick={e=>{e.stopPropagation();newEntry(d)}}><Plus size={14}/></button><div className="cell-items">{entries.slice(0,3).map(e=><button key={e.id} className={'event-pill '+(e.done?'complete':'')} style={style(itemColor(e))} onClick={ev=>{ev.stopPropagation();setEditor({kind:'entry',item:e})}}><i/><span>{e.title}</span>{e.start!=null&&<small>{clock(e.start,s.h24)}</small>}</button>)}{entries.length>3&&<button className="more" onClick={e=>{e.stopPropagation();select(d,3)}}>+{entries.length-3} more</button>}</div><div className="cell-dots">{entries.slice(0,3).map(e=><i key={e.id} style={{background:itemColor(e)}}/>)}</div></>}</div>})}</div></section>{showAgenda&&dayList()}</div>}
 {view===2&&<><TimeGrid days={weekDays} selected={selected} entries={on} h24={s.h24} colour={itemColor} onDay={d=>select(d,3)} onToggle={toggleEntry} onOpen={e=>setEditor({kind:'entry',item:e})} onAdd={(d,start)=>newEntry(d,start)} onMove={moveEntry}/><div className="week-grid">{weekDays.map(d=><section className={'week-card '+(d===selected?'selected-week ':'')+(on(d).length?'':'free')} key={d}><button className="week-heading" disabled={!valid(d)} onClick={()=>select(d,3)}><span>{pretty(d,{weekday:'short'})}</span><b>{date(d).getDate()}</b></button>{valid(d)&&<div className="week-entries">{on(d).map(e=>entryRow(e,true))}<button className="add-line" onClick={()=>newEntry(d)}><Plus size={16}/> Add</button></div>}</section>)}</div></>}
 {view===3&&<><div className="week-strip">{weekDays.map(d=><button key={d} disabled={!valid(d)} className={d===selected?'active':''} onClick={()=>select(d)}><span>{pretty(d,{weekday:'short'})}</span><b>{date(d).getDate()}</b><i className={on(d).length?'dot-on':''}/></button>)}</div><div className="day-layout"><section className="day-tasks surface"><div className="section-heading"><h2>Tasks & notes</h2><span>{done}/{total} done</span></div>{selected===today()&&late.length>0&&<div className="carry"><span>{late.length} unfinished</span><button onClick={()=>setData(d=>({...d,entries:d.entries.map(x=>late.some(e=>e.id===x.id)?{...x,date:selected}:x)}))}>Move to today</button></div>}{dayEntries.filter(e=>e.start==null).map(e=>entryRow(e))}<form className="quick" onSubmit={quickAdd}><Plus size={19}/><input value={quick} onChange={e=>setQuick(e.target.value)} placeholder="Add task" aria-label="Quick add task"/><button className="secondary" type="submit">Add</button></form>{due.length>0&&<><div className="section-heading habits-heading"><h2>Daily habits</h2></div>{due.map(h=><div className="habit-line" key={h.id}><button className={'check '+(h.log.includes(selected)?'checked':'')} style={style(itemColor(h))} aria-label={'Toggle '+h.name} onClick={()=>toggleHabit(h,selected)}>{h.log.includes(selected)&&<Check size={13}/>}</button>{h.name}</div>)}</>}</section><section className="surface timeline"><div className="section-heading"><h2>Schedule</h2><button className="secondary" onClick={()=>newEntry(selected,540)}><Plus size={15}/> Add event</button></div><TimeGrid days={[selected]} selected={selected} entries={on} h24={s.h24} colour={itemColor} onDay={d=>select(d,3)} onToggle={toggleEntry} onOpen={e=>setEditor({kind:'entry',item:e})} onAdd={(d,start)=>newEntry(d,start)} onMove={moveEntry}/></section></div></>}
 {view===4&&<Goals goals={data.goals} period={period} setPeriod={setPeriod} month={goalMonth} setMonth={setGoalMonth} target={goalTarget} onToggle={toggleGoal} onOpen={g=>setEditor({kind:'goal',item:g})} onNew={newItem} onAdd={title=>setData(d=>({...d,goals:[...d.goals,{id:id(),title,steps:[],month:goalTarget}]}))} onStep={(g,title)=>setData(d=>({...d,goals:d.goals.map(x=>x.id===g.id?{...x,steps:[...(x.steps??[]),{title,done:false}]}:x)}))}/>}
 {view===5&&<><div className="overview"><div><span>Active habits</span><b>{data.habits.length}</b></div><div><span>Days logged</span><b>{data.habits.reduce((n,h)=>n+h.log.length,0)}</b></div></div>{!data.habits.length?<section className="surface"><Empty icon={Repeat} title="Small steps, every day" description="Build a routine and see your consistency throughout 2027." action="Create habit" onClick={newItem}/></section>:<div className="cards-grid habit-cards">{data.habits.map(h=><article className="surface habit-card" key={h.id} style={style(itemColor(h))}><div className="goal-title"><button onClick={()=>setEditor({kind:'habit',item:h})}><strong>{h.name}</strong></button><span className="streak"><Flame size={17}/>{streak(h,today())} streak</span></div><div className="habit-week">{weekDays.map(d=><button key={d} disabled={!valid(d)||!h.days.includes(dow(d))} onClick={()=>toggleHabit(h,d)} className={h.log.includes(d)?'logged':''}><small>{pretty(d,{weekday:'short'})}</small><b>{h.log.includes(d)?<Check size={17}/>:date(d).getDate()}</b></button>)}</div><div className="heat-scroll"><div className="heat-labels">{months.map(m=><span key={m}>{m.slice(0,3)}</span>)}</div><div className="heatmap">{Array.from({length:371},(_,i)=>add(week('2027-01-01',s.sundayStart),i)).map(d=><button key={d} title={d} aria-label={h.name+' '+d} disabled={!valid(d)||date(d).getFullYear()!==2027||!h.days.includes(dow(d))} className={h.log.includes(d)?'logged':''} onClick={()=>toggleHabit(h,d)}/>)}</div></div></article>)}</div>}</>}
 </div>}
 {ready&&<Plan key={'chat-'+chats} open={view===6} onAnswer={()=>setNotice('Your plan is ready')} data={data} setData={setData} account={account?.id??null} signIn={googleButton()} onExpired={()=>setAccount(null)} onAdded={d=>{if(d.entries.some(e=>e.remind!=null)&&!reminders.asked())void reminders.enable()}}/>}
 </main>
 <nav className="mobile-nav">{[1,4,5,6].map((v,i)=>{const Icon=icons[v];return <a key={v} className={(v===1?view<4:view===v)?'active':''} {...link(v===1?s.view:v)}><Icon size={22}/>{['Planner','Goals','Habits','Plan'][i]}</a>})}</nav>{view!==6&&<button className="mobile-fab primary" onClick={newItem}><Plus size={21}/> {newLabel}</button>}
 {editor&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setEditor(null)}}><form className="dialog editor-dialog" role="dialog" aria-modal="true" aria-label="Edit planner item" onSubmit={save}><div className="dialog-header"><h2>{editor.kind==='entry'?'Entry':editor.kind==='goal'?'Goal':'Habit'}</h2><IconButton label="Close" onClick={()=>setEditor(null)}><X size={21}/></IconButton></div><div className="editor-fields">
 {editor.kind==='entry'&&<><div className="segmented">{(['task','event','note'] as const).map(t=><button type="button" key={t} className={editor.item.type===t?'active':''} onClick={()=>setEditor({...editor,item:{...editor.item,type:t}})}>{typeNames[t]}</button>)}</div><input autoFocus className="title-input" placeholder="Title" aria-label="Title" value={editor.item.title} onChange={e=>setEditor({...editor,item:{...editor.item,title:e.target.value}})}/><textarea placeholder="Notes" aria-label="Notes" value={editor.item.body??''} onChange={e=>setEditor({...editor,item:{...editor.item,body:e.target.value}})}/><DatePicker value={editor.item.date} sunday={s.sundayStart} onChange={d=>setEditor({...editor,item:{...editor.item,date:d}})}/><div className="time-row"><TimePicker label="Start time" value={editor.item.start} h24={s.h24} onChange={n=>setEditor({...editor,item:{...editor.item,start:n,end:n==null?undefined:editor.item.end,remind:n==null?undefined:editor.item.remind}})}/><TimePicker label="End time" value={editor.item.end} h24={s.h24} allowEnd onChange={n=>setEditor({...editor,item:{...editor.item,end:n}})}/></div><label>Reminder<select value={editor.item.remind??''} onChange={e=>setEditor({...editor,item:{...editor.item,remind:e.target.value===''?undefined:Number(e.target.value)}})}><option value="">None</option>{[0,5,10,15,30,60,1440].map(n=><option value={n} key={n}>{n===0?'At time':n===1440?'1 day before':n+' minutes before'}</option>)}</select></label><span className="field-label">Colour</span><ColourPicker presets={colors} value={itemColor(editor.item)} onPreset={i=>setEditor({...editor,item:{...editor.item,color:i,customColor:undefined}})} onCustom={c=>setEditor({...editor,item:{...editor.item,customColor:c}})}/></>}
 {editor.kind==='goal'&&<><input autoFocus required className="title-input" placeholder="Goal" aria-label="Goal" value={editor.item.title} onChange={e=>setEditor({...editor,item:{...editor.item,title:e.target.value}})}/><label>Target<select value={editor.item.month??''} onChange={e=>setEditor({...editor,item:{...editor.item,month:e.target.value?Number(e.target.value):undefined}})}><option value="">Whole year</option>{months.map((m,i)=><option key={m} value={i+1}>{m}</option>)}</select></label><label>Steps</label>{editor.item.steps?.map((st,i)=><div className="field-row" key={i}><input value={st.title} placeholder="Step" onChange={e=>setEditor({...editor,item:{...editor.item,steps:editor.item.steps?.map((x,j)=>j===i?{...x,title:e.target.value}:x)}})}/><IconButton label="Remove step" onClick={()=>setEditor({...editor,item:{...editor.item,steps:editor.item.steps?.filter((_,j)=>j!==i)}})}><X size={17}/></IconButton></div>)}<button type="button" className="secondary" onClick={()=>setEditor({...editor,item:{...editor.item,steps:[...(editor.item.steps??[]),{title:'',done:false}]}})}><Plus size={16}/> Step</button></>}
 {editor.kind==='habit'&&<><input autoFocus required className="title-input" placeholder="Habit" aria-label="Habit" value={editor.item.name} onChange={e=>setEditor({...editor,item:{...editor.item,name:e.target.value}})}/><label>Repeat on</label><div className="weekday-picker">{days.map((d,i)=><button type="button" key={d} className={editor.item.days.includes(i+1)?'active':''} onClick={()=>setEditor({...editor,item:{...editor.item,days:editor.item.days.includes(i+1)?editor.item.days.filter(x=>x!==i+1):[...editor.item.days,i+1]}})}>{d}</button>)}</div><span className="field-label">Colour</span><ColourPicker presets={colors} value={itemColor(editor.item)} onPreset={i=>setEditor({...editor,item:{...editor.item,color:i,customColor:undefined}})} onCustom={c=>setEditor({...editor,item:{...editor.item,customColor:c}})}/></>}
 </div><div className="dialog-footer">{(editor.kind==='entry'?data.entries:editor.kind==='goal'?data.goals:data.habits).some(x=>x.id===editor.item.id)&&<button type="button" className="danger" onClick={()=>setConfirmDelete(true)}><Trash2 size={17}/> Delete</button>}<button type="submit" className="primary">Save</button></div></form></div>}
 {panel&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setPanel(null)}}><section className="dialog" role="dialog" aria-modal="true" aria-label={panel}><div className="dialog-header"><h2>{panel==='search'?'Search':panel==='data'?'Your planner data':'Settings'}</h2><IconButton label="Close" onClick={()=>setPanel(null)}><X size={21}/></IconButton></div>{panel==='search'?<><div className="search-field"><Search size={20}/><input autoFocus placeholder="Find anything…" value={query} onChange={e=>setQuery(e.target.value)}/></div>{query.trim()?<div className="search-results">{searchMatches.entries.map(e=><button key={e.id} onClick={()=>{select(e.date,3);setPanel(null);setEditor({kind:'entry',item:e})}}><Calendar size={18}/><span>{e.title}<small>{e.date} · {e.type}</small></span></button>)}{searchMatches.goals.map(g=><button key={g.id} onClick={()=>{changeView(4);setPanel(null);setEditor({kind:'goal',item:g})}}><Flag size={18}/>{g.title}</button>)}{searchMatches.habits.map(h=><button key={h.id} onClick={()=>{changeView(5);setPanel(null);setEditor({kind:'habit',item:h})}}><Repeat size={18}/>{h.name}</button>)}{!Object.values(searchMatches).some(a=>a.length)&&<p className="muted">No matching items.</p>}</div>:<p className="muted">Search tasks, events, notes, goals and habits.</p>}</>:panel==='data'?<><div className="data-summary"><div><b>{data.entries.length}</b><span>Entries</span></div><div><b>{data.goals.length}</b><span>Goals</span></div><div><b>{data.habits.length}</b><span>Habits</span></div></div><h3 className="settings-section-title">Back up & restore</h3><button className="data-action" onClick={()=>exportData('json')}><span className="data-icon"><FileJson size={21}/></span><span><strong>Full planner backup</strong><small>JSON · importable on web and native</small></span><Download size={18}/></button><button className="data-action" onClick={()=>inputRef.current?.click()}><span className="data-icon"><Upload size={21}/></span><span><strong>Import backup</strong><small>Preview, merge or replace your data</small></span><ChevronDown size={18}/></button><input type="file" accept=".json,application/json" hidden ref={inputRef} onChange={e=>importData(e.target.files?.[0])}/><h3 className="settings-section-title">Export to other apps</h3>{([['entries','Calendar entries'],['goals','Goals & steps'],['habits','Habit logs']] as const).map(([format,label])=><button className="data-action" key={format} onClick={()=>exportData(format)}><span className="data-icon"><FileSpreadsheet size={21}/></span><span><strong>{label}</strong><small>CSV spreadsheet</small></span><Download size={18}/></button>)}<button className="data-action" onClick={()=>exportData('ics')}><span className="data-icon"><CalendarDays size={21}/></span><span><strong>Calendar file</strong><small>ICS · tasks & events for calendar apps</small></span><Download size={18}/></button><button className="secondary" onClick={()=>{setSettingsTab('account');setPanel('settings')}}><Cloud size={17}/> Google account & cloud backup</button><button className="danger reset" disabled={empty} onClick={askReset}><Trash2 size={17}/> Delete everything</button></>:<><div className="settings-tabs segmented" role="group" aria-label="Settings sections">{(['appearance','calendar','account','public'] as const).map(tab=><button key={tab} className={settingsTab===tab?'active':''} aria-pressed={settingsTab===tab} onClick={()=>setSettingsTab(tab)}>{tab==='appearance'?'Appearance':tab==='calendar'?'Calendar':tab==='account'?'Account':'Public'}</button>)}</div>{settingsTab==='appearance'&&<><label>Theme</label><div className="segmented">{(['system','light','dark'] as const).map((look,i)=>{const I=[Monitor,Sun,Moon][i];return <button key={look} className={s.look===look?'active':''} onClick={()=>settings({look})}><I size={16}/>{look}</button>})}</div><span className="field-label">Accent colour</span><ColourPicker presets={presets.map(hex)} value={accent} onPreset={i=>settings({accent:presets[i]})} onCustom={c=>settings({accent:parseInt('ff'+c.slice(1),16)})}/><div className="theme-preview"><span style={{background:accent}}/><div><strong>{accent.toUpperCase()}</strong><small>Accent applied across your planner</small></div><button className="quiet-button" onClick={()=>settings({accent:initial.settings.accent})}>Reset</button></div><label>Paper</label><div className="paper-picker">{papers.map((p,i)=><button key={p[0]} className={s.paper===i?'active':''} onClick={()=>settings({paper:i})}><i style={{background:p[dark?2:1]}}/>{p[0]}</button>)}</div></>}{settingsTab==='calendar'&&<><label className="switch-row">Start week on Sunday<input type="checkbox" checked={s.sundayStart} onChange={e=>settings({sundayStart:e.target.checked})}/></label><label className="switch-row">24-hour time<input type="checkbox" checked={s.h24} onChange={e=>settings({h24:e.target.checked})}/></label><div className="reminder-row"><span className="data-icon"><Bell size={19}/></span><div><strong>Notifications</strong><small>{reminderText[reminders.status]}</small></div>{reminders.status==='off'&&<button className="secondary" onClick={()=>void reminders.enable()}>Turn on</button>}{['page','waiting','on'].includes(reminders.status)&&<><button className="secondary" onClick={async()=>{const problem=await reminders.test().catch(()=>'The test couldn’t be sent.');setNotice(problem??'Test sent')}}>Test</button><button className="quiet-button" onClick={()=>void reminders.disable()}>Turn off</button></>}</div></>}{settingsTab!=='public'&&<button className="data-action" onClick={()=>setPanel('data')}><span className="data-icon"><Database size={19}/></span><span><strong>Data & export</strong><small>Backup, import, CSV and calendar files</small></span><ArrowUpRight size={17}/></button>}{settingsTab==='public'&&<PublicSettings share={share} data={data} account={account} signIn={<>{googleButton()}{authError&&<p className="sign-in-error" role="alert">{authError}</p>}</>}/>}{settingsTab==='account'&&<><label>Google account</label>{account?<><div className="account-card"><div className="account-avatar">{(account.name||account.email).slice(0,1).toUpperCase()}</div><div><strong>{account.name}</strong><small>{account.email}</small></div><button className="secondary" disabled={authBusy||syncBusy} onClick={signOut}>Sign out</button></div><p className="muted">Your cloud backup belongs to this Google account. Your local planner stays on this device.</p><div className="field-row"><button className="secondary" disabled={syncBusy||authBusy} onClick={()=>setConfirmCloud(true)}><Cloud size={17}/> Save to cloud</button><button className="secondary" disabled={syncBusy||authBusy} onClick={()=>cloud('GET')}><CloudOff size={17}/> Restore</button></div></>:<><p className="muted">Use Google to save or restore a cloud backup. Guest planning is available anytime.</p>{googleButton()}{authError&&<p className="sign-in-error" role="alert">{authError}</p>}</>}</>}</>}</section></div>}
 {pendingImport&&<div className="overlay confirm-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setPendingImport(null)}}><section className="dialog confirmation" role="dialog" aria-modal="true" aria-label="Import preview"><div className="dialog-header"><h2>Import preview</h2><IconButton label="Close preview" onClick={()=>setPendingImport(null)}><X size={20}/></IconButton></div><p className="muted source-name">{pendingImport.source}</p><div className="data-summary"><div><b>{pendingImport.data.entries.length}</b><span>Entries</span></div><div><b>{pendingImport.data.goals.length}</b><span>Goals</span></div><div><b>{pendingImport.data.habits.length}</b><span>Habits</span></div></div><button className="data-action" onClick={()=>finishImport(false)}><span className="data-icon"><Plus size={21}/></span><span><strong>Merge with my planner</strong><small>Keep existing items and import updates</small></span><ChevronRight size={18}/></button><button className="data-action" onClick={()=>finishImport(true)}><span className="data-icon"><Upload size={21}/></span><span><strong>Replace my planner</strong><small>Replace all local data with this backup</small></span><ChevronRight size={18}/></button><button className="secondary" onClick={()=>setPendingImport(null)}>Cancel</button></section></div>}
 {confirmCloud&&<div className="overlay confirm-overlay"><section className="dialog confirmation" role="dialog" aria-modal="true" aria-label="Confirm cloud backup"><h2>Save to cloud?</h2><p className="muted">Replace the existing backup for {account?.email} with the planner on this device.</p><div className="dialog-footer"><button className="secondary" onClick={()=>setConfirmCloud(false)}>Cancel</button><button className="primary" onClick={()=>cloud('PUT')}>Save backup</button></div></section></div>}
 {confirmDelete&&editor&&<div className="overlay confirm-overlay"><section className="dialog confirmation" role="dialog" aria-modal="true" aria-label="Confirm deletion"><h2>Delete this {editor.kind}?</h2><p className="muted">This removes it from your local planner.</p><div className="dialog-footer"><button className="secondary" onClick={()=>setConfirmDelete(false)}>Cancel</button><button className="primary destructive" onClick={remove}>Delete</button></div></section></div>}
 {confirmReset&&<div className="overlay confirm-overlay"><section className="dialog confirmation" role="dialog" aria-modal="true" aria-label="Confirm delete everything"><h2>Delete everything?</h2><p className="muted">This removes all entries, goals, habits and AI chats from this device. Your settings stay.</p><p className="muted" role="status">{backup}</p><button className="secondary" onClick={()=>exportData('json')}><Download size={17}/> Download a copy first</button><div className="dialog-footer"><button className="secondary" onClick={()=>setConfirmReset(false)}>Cancel</button><button className="primary destructive" onClick={reset}>Delete everything</button></div></section></div>}
 {notice&&<div role="status" className="toast">{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss message"><X size={16}/></button></div>}
 </div>
}
