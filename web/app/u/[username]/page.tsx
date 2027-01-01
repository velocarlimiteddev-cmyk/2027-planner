import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {cache} from 'react';
import type {Profile} from '../../public';
import {PublicView} from '../../public-view';

// Served as /@username, see next.config.ts.
export const dynamic='force-dynamic';
type Props={params:Promise<{username:string}>};
const load=cache(async(raw:string):Promise<Profile|null|undefined>=>{
 const name=raw.toLowerCase();
 if(!/^[a-z][a-z0-9_]{2,19}$/.test(name))return null;
 try{
  const r=await fetch((process.env.PLANNER_API_URL??'').replace(/\/$/,'')+'/index.php?action=public&username='+name,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)});
  return r.status===404?null:r.ok?await r.json() as Profile:undefined;
 }catch{return undefined}
});
export async function generateMetadata({params}:Props):Promise<Metadata>{
 const name=(await params).username,p=await load(name);
 if(!p)return {title:'2027 Planner',robots:{index:false}};
 const title=p.name+' (@'+p.username+')',description='Follow my 2027, live.';
 return {title,description,robots:{index:false},openGraph:{title,description,type:'profile'},twitter:{card:'summary',title,description}};
}
export default async function Page({params}:Props){
 const name=(await params).username,p=await load(name);
 if(p===null)notFound();
 return <PublicView username={name.toLowerCase()} initial={p??null}/>;
}
