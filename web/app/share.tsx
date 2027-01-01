import {useCallback,useEffect,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {ArrowUpRight,Check,Copy,Flag,Flame} from 'lucide-react';
import {cleanName,publicCopy,type Choices} from './public';
import {id,type Data} from './model';

type Saved=Choices&{source:string};
const endpoint='/api/planner?action=',deviceKey='planner-2027-device';
function thisDevice(){try{let d=localStorage.getItem(deviceKey);if(!d){d=id();localStorage.setItem(deviceKey,d)}return d}catch{return ''}}
class Refused extends Error{constructor(message:string,public code?:string,public status=0){super(message)}}

/** The signed-in person's public page. Only the device that turned it on updates it, so an old copy elsewhere can't overwrite it. */
export function useShare(data:Data,ready:boolean,account:string|null){
 const [page,setPage]=useState<Saved|null|undefined>(undefined),[state,setState]=useState<'saved'|'saving'|'waiting'>('saved'),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
 const device=useRef(''),sent=useRef(''),turn=useRef<Promise<unknown>>(Promise.resolve());
 const load=useCallback(async()=>{
  setFailed(false);
  try{const r=await fetch(endpoint+'page',{cache:'no-store'});if(!r.ok)throw Error();setPage((await r.json()).page)}catch{setFailed(true)}
 },[]);
 useEffect(()=>{device.current=thisDevice();sent.current='';setPage(undefined);setState('saved');if(account)void load()},[account,load]);
 const body=(c:Choices,take=false)=>JSON.stringify({username:c.username,name:c.name,habits:c.habits,goals:c.goals,hidden:c.hidden,source:device.current,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,page:publicCopy(data,c),take});
 // One request at a time, so an older copy never lands after a newer one.
 function put(text:string){const next=turn.current.catch(()=>{}).then(async()=>{const r=await fetch(endpoint+'page',{method:'PUT',headers:{'Content-Type':'application/json'},body:text}),answer=await r.json().catch(()=>({}));if(!r.ok)throw new Refused(r.status===422||r.status===409?answer.error:'Couldn’t save. Try again.',answer.code,r.status);return answer.page as Saved});turn.current=next;return next}
 const mine=!!page&&page.source===device.current&&!!device.current;
 useEffect(()=>{
  if(!ready||!account||!page||!mine)return;
  const text=body(page);
  if(text===sent.current)return;
  // An empty planner at start is more likely lost storage than a wish to empty the page.
  if(!sent.current&&!data.habits.length&&!data.goals.length){sent.current=text;return}
  setState('saving');
  const t=setTimeout(()=>put(text).then(()=>{sent.current=text;setState('saved')}).catch(e=>{if(e instanceof Refused&&(e.code==='off'||e.code==='device'))void load();else{setState('waiting');setTimeout(()=>setRetry(n=>n+1),15000)}}),600);
  return()=>clearTimeout(t);
 },[data.habits,data.goals,data.settings.accent,data.settings.sundayStart,page,mine,ready,account,retry]);// eslint-disable-line react-hooks/exhaustive-deps
 return {page,mine,state,failed,load,
  change:(c:Partial<Choices>)=>setPage(p=>p&&{...p,...c}),
  async publish(c:Choices){if(!device.current)throw Error('Allow this site to store data first.');const text=body(c,true),saved=await put(text);sent.current=body(saved);setPage(saved);setState('saved')},
  async remove(){await turn.current.catch(()=>{});const r=await fetch(endpoint+'page-remove',{method:'POST'});if(!r.ok)throw Error('Couldn’t turn it off. Your page is still public.');sent.current='';setPage(null)},
 };
}
export type Share=ReturnType<typeof useShare>;

export function PublicSettings({share,data,account,signIn}:{share:Share;data:Data;account:{name:string}|null;signIn:ReactNode}){
 const {page,mine,state}=share,suggested=account&&!account.name.includes('@')?account.name:'';
 const [username,setUsername]=useState(page?.username??cleanName(suggested)),[name,setName]=useState(page?.name??suggested),[error,setError]=useState(''),[busy,setBusy]=useState(false),[copied,setCopied]=useState(false);
 const start:Choices={username:'',name:'',habits:true,goals:true,hidden:[]};
 const [draft,setDraft]=useState(start),choices=page??draft;
 useEffect(()=>{if(page){setUsername(page.username);setName(page.name)}},[page?.username,page?.name]);// eslint-disable-line react-hooks/exhaustive-deps
 if(!account)return <><p className="muted">Share your streaks at your own link. Sign in to choose a username.</p>{signIn}</>;
 if(page===undefined)return share.failed?<><p className="sign-in-error" role="alert">Couldn’t load your public page.</p><button className="secondary" onClick={()=>void share.load()}>Try again</button></>:<p className="muted">Loading…</p>;
 const act=async(work:()=>Promise<void>)=>{setBusy(true);setError('');try{await work()}catch(e){setError(e instanceof Error?e.message:'Try again.')}finally{setBusy(false)}};
 const save=(e:FormEvent)=>{e.preventDefault();void act(()=>share.publish({...choices,username,name:name.trim()||username}))};
 const change=(c:Partial<Choices>)=>page?share.change(c):setDraft(d=>({...d,...c}));
 const flip=(key:string)=>change({hidden:choices.hidden.includes(key)?choices.hidden.filter(x=>x!==key):[...choices.hidden,key]});
 const group=(kind:'habits'|'goals',label:string,icon:ReactNode,items:{id:string;name:string}[])=><div className="share-group">
  <label className="switch-row"><span>{icon}{label}</span><input type="checkbox" role="switch" className="toggle" checked={choices[kind]} onChange={e=>change({[kind]:e.target.checked})}/></label>
  {choices[kind]&&items.map(i=><label className="switch-row" key={i.id}><span>{i.name}</span><input type="checkbox" role="switch" className="toggle" checked={!choices.hidden.includes(i.id)} onChange={()=>flip(i.id)}/></label>)}
 </div>;
 const edited=!page||username!==page.username||name.trim()!==page.name,url=typeof location==='undefined'?'':location.host+'/@'+(page?.username??'');
 return <>
  {page&&<div className="share-link"><span className={'live '+(state==='waiting'?'lost':'')} role="status"><i/>{!mine?'On':state==='saved'?'Live':state==='saving'?'Saving':'Not saved yet, retrying'}</span><strong>{url}</strong><div className="field-row"><button className="secondary" onClick={()=>void navigator.clipboard.writeText(location.protocol+'//'+url).then(()=>{setCopied(true);setTimeout(()=>setCopied(false),2000)}).catch(()=>setError('Couldn’t copy. Select the link above instead.'))}>{copied?<Check size={16}/>:<Copy size={16}/>}{copied?'Copied':'Copy link'}</button><a className="secondary" href={'/@'+page.username} target="_blank" rel="noreferrer">Open<ArrowUpRight size={16}/></a></div></div>}
  {page&&!mine?<><p className="muted">This page shows the planner on another device.</p><button className="primary" disabled={busy} onClick={()=>void act(()=>share.publish(page))}>Show this device’s planner</button></>:<>
   <form className="share-form" onSubmit={save}>
    <label>Username<span className="at-field"><span>@</span><input value={username} onChange={e=>setUsername(cleanName(e.target.value))} autoCapitalize="none" autoComplete="off" spellCheck={false} minLength={3} maxLength={20} required placeholder="yourname"/></span></label>
    <label>Name<input value={name} onChange={e=>setName(e.target.value)} maxLength={40} autoComplete="off" placeholder="Shown on your page"/></label>
    {page&&edited&&<button className="primary" disabled={busy}>Save</button>}
    {group('habits','Streaks',<Flame size={17}/>,data.habits)}
    {group('goals','Goals',<Flag size={17}/>,data.goals.map(g=>({id:g.id,name:g.title})))}
    {!page&&<div className="share-go"><p className="muted">Anyone with the link can see what’s on. Your calendar, tasks, notes and email are never shown.</p><button className="primary" disabled={busy}>Make it public</button></div>}
   </form></>}
  {error&&<p className="sign-in-error" role="alert">{error}</p>}
  {page&&<button className="danger" disabled={busy} onClick={()=>void act(share.remove)}>Turn off public page</button>}
 </>;
}
