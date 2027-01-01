import {useEffect,useState,type CSSProperties,type Dispatch,type ReactNode,type SetStateAction} from 'react';
import {CalendarDays,Check,Plus} from 'lucide-react';

export const rgb=(c:string)=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
export const luminance=(c:string)=>{const v=rgb(c).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]};
export const contrastInk=(c:string)=>luminance(c)>.179?'#171a21':'#ffffff';
export const style=(c:string)=>({'--mark':c,'--mark-ink':contrastInk(c)} as CSSProperties);
export function IconButton({label,onClick,children,disabled=false}:{label:string;onClick:()=>void;children:ReactNode;disabled?:boolean}){return <button type="button" className="icon-button" title={label} aria-label={label} onClick={onClick} disabled={disabled}>{children}</button>}
export function Empty({icon:Icon=CalendarDays,title,description,action,onClick}:{icon?:typeof CalendarDays;title:string;description:string;action:string;onClick:()=>void}){return <div className="empty"><div className="empty-icon"><Icon size={25}/></div><strong>{title}</strong><p>{description}</p><button className="secondary" onClick={onClick}><Plus size={16}/>{action}</button></div>}

/** A choice that is remembered in this browser. */
export function useKept<T extends string>(name:string,initial:T,allowed:readonly T[]):[T,Dispatch<SetStateAction<T>>]{
 const key='planner-2027-view-'+name,[value,setValue]=useState(initial),[loaded,setLoaded]=useState(false);
 useEffect(()=>{try{const saved=localStorage.getItem(key) as T|null;if(saved&&allowed.includes(saved))setValue(saved)}catch{/* Use the default. */}setLoaded(true)},[]);// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{if(loaded)try{localStorage.setItem(key,value)}catch{/* Not important enough to report. */}},[loaded,value,key]);
 return [value,setValue];
}
export function Tabs<T extends string>({label,value,options,onChange}:{label:string;value:T;options:readonly (readonly [T,string])[];onChange:(v:T)=>void}){return <div className="segmented tabs" role="group" aria-label={label}>{options.map(([v,name])=><button type="button" key={v} className={v===value?'active':''} aria-pressed={v===value} onClick={()=>onChange(v)}>{name}</button>)}</div>}
export function Ring({value,size=44,children}:{value:number;size?:number;children?:ReactNode}){
 const w=size<30?3:size<60?4:8,r=(size-w)/2,round=2*Math.PI*r;
 return <span className={'ring '+(value>=1?'full':'')} style={{width:size,height:size}}><svg width={size} height={size} aria-hidden="true"><circle cx={size/2} cy={size/2} r={r} strokeWidth={w}/><circle className="ring-value" cx={size/2} cy={size/2} r={r} strokeWidth={w} strokeDasharray={round} strokeDashoffset={round*(1-Math.min(1,value))} style={{opacity:value?1:0}}/></svg><span>{children??(value>=1?<Check size={size*.42}/>:null)}</span></span>;
}
