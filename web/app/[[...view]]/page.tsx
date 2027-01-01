import type {Metadata} from 'next';
import Planner from '../planner';
import {viewAt,viewPath,views} from '../model';

type Props={params:Promise<{view?:string[]}>};
// One app behind every address, so moving between pages never reloads it. Anything else is a 404.
export const dynamicParams=false;
export const generateStaticParams=()=>[{view:[]},...views.map((_,i)=>({view:[viewPath(i).slice(1)]}))];
const open=async({params}:Props)=>viewAt('/'+((await params).view??[]).join('/'));
export async function generateMetadata(props:Props):Promise<Metadata>{const v=await open(props);return v==null?{}:{title:views[v]+' · 2027 Planner'}}
export default async function Page(props:Props){return <Planner start={await open(props)}/>}
