import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60; // The AI needs longer than a normal request.
const cookie = 'planner_session';
const maxAge = 30 * 24 * 60 * 60;
const methods: Record<string, string[]> = { start:['POST'], exchange:['POST'], me:['GET'], logout:['POST'], planner:['GET','PUT'], push:['GET','PUT'], 'push-remove':['POST'], 'push-test':['POST'], plan:['POST'], public:['GET'], page:['GET','PUT'], 'page-remove':['POST'] };
const limits: Record<string, number> = { planner:2097152, push:262144, plan:65536, page:1048576 };
const validToken = (value:unknown):value is string => typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
const reply = (body:unknown,status=200) => NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
function clear(response:NextResponse){response.cookies.set(cookie,'',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:0});return response;}

async function handle(req:NextRequest){
  const action=req.nextUrl.searchParams.get('action')??'planner';
  if(!methods[action]?.includes(req.method))return reply({error:'Method not allowed'},405);
  // Browser state-changing calls must be same-origin. Never accept client-supplied bearer tokens.
  if(req.method!=='GET'){
    const origin=req.headers.get('origin');
    const expected=process.env.PLANNER_WEB_ORIGIN || req.nextUrl.origin;
    if((origin&&origin!==expected)||['cross-site','same-site'].includes(req.headers.get('sec-fetch-site')??''))return reply({error:'Origin not allowed'},403);
  }
  const base=process.env.PLANNER_API_URL;
  if(!base)return reply({error:'Planner API not configured'},503);
  let endpoint:URL;
  try{
    endpoint=new URL(base.replace(/\/$/,'')+'/index.php');
    if(endpoint.protocol!=='https:'&&!(endpoint.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname)))throw Error('Invalid API URL');
    endpoint.searchParams.set('action',action);
    if(action==='public')endpoint.searchParams.set('username',req.nextUrl.searchParams.get('username')?.slice(0,40)??'');
  }catch{return reply({error:'Planner API configuration invalid'},503)}
  const session=req.cookies.get(cookie)?.value;
  const needsAuth=!['start','exchange','public'].includes(action);
  if(needsAuth&&!validToken(session)){
    if(action==='logout')return clear(reply({signedOut:true}));
    return clear(reply({error:'Sign in with Google first'},401));
  }
  const headers:Record<string,string>={'Accept':'application/json'};
  if(needsAuth)headers.Authorization='Bearer '+session;
  let body:string|undefined;
  if(req.method!=='GET'&&action!=='logout'){
    const limit=limits[action]??4096;
    if(Number(req.headers.get('content-length'))>limit)return reply({error:'Request too large'},413);
    const reader=req.body?.getReader();
    if(!reader)return reply({error:'Missing body'},400);
    const decoder=new TextDecoder();let bytes=0;body='';
    try{while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>limit){await reader.cancel();return reply({error:'Request too large'},413)}body+=decoder.decode(part.value,{stream:true})}body+=decoder.decode()}catch{return reply({error:'Invalid body'},400)}
    headers['Content-Type']='application/json';
  }
  try{
    const upstream=await fetch(endpoint,{method:req.method,headers,body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(action==='plan'?57000:22000)});
    const payload=await upstream.json();
    if(action==='exchange'&&upstream.ok){
      if(!validToken(payload.session)||!payload.user)return reply({error:'Invalid sign-in response'},502);
      const response=reply({user:payload.user});
      response.cookies.set(cookie,payload.session,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge});
      return response;
    }
    if(action==='logout')return clear(reply(upstream.ok?{signedOut:true}:{error:'Local session cleared; server sign-out could not be confirmed'},upstream.ok?200:502));
    if(upstream.status===401)return clear(reply(payload,401));
    // Only forward the expected OAuth authorization URL; do not expose internal API URLs.
    if(action==='start'&&upstream.ok){
      const url=new URL(payload.url);
      if(url.origin!=='https://accounts.google.com'||url.pathname!=='/o/oauth2/v2/auth')return reply({error:'Invalid authorization URL'},502);
      return reply({url:url.href});
    }
    return reply(payload,upstream.status);
  }catch{
    if(action==='logout')return clear(reply({error:'Local session cleared; server sign-out could not be confirmed'},502));
    return reply({error:'Planner service unavailable'},502);
  }
}
export const GET=handle;
export const POST=handle;
export const PUT=handle;
