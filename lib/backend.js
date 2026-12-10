export const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export const config=()=>({url:(process.env.SUPABASE_URL||"").replace(/\/$/,""),key:process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY,owner:process.env.OWNER_USER_ID});
export function configured(c){return /^https:\/\/[a-z0-9.-]+$/i.test(c.url)&&!!c.key&&/^[0-9a-f-]{36}$/i.test(c.owner||"")}
export function token(req){return (req.headers.get("cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith("__Host-wre="))?.slice(11)||""}
export function sameOrigin(req){
 // Browser-controlled Fetch Metadata is reliable even when a proxy rewrites req.url
 // or navigation privacy suppresses Origin. Reject all other browser contexts.
 const site=req.headers.get("sec-fetch-site");
 if(site!==null)return site==="same-origin";
 const origin=req.headers.get("origin");
 return !!origin&&origin!=="null"&&origin===new URL(req.url).origin;
}
export async function sb(c,path,access,init={}){
 const res=await fetch(c.url+path,{...init,headers:{apikey:c.key,...(access?{Authorization:"Bearer "+access}:{}),"Content-Type":"application/json",...init.headers},signal:AbortSignal.timeout(15000)});
 if(!res.ok){const error=new Error("Backend request failed.");error.status=res.status;throw error;}
 const body=await res.text();return body?JSON.parse(body):null;
}
export async function authenticate(req,c=config()){
 if(!configured(c))return {error:json({error:"Database and owner login setup required."},503)};
 const access=token(req);if(!access)return {error:json({error:"Sign in required."},401)};
 try{const user=await sb(c,"/auth/v1/user",access);if(user.id!==c.owner)return {error:json({error:"Access denied."},403)};return {c,access,user:user.id}}
 catch(e){return {error:json({error:e.status===401||e.status===403?"Sign in required.":"Authentication unavailable."},e.status===401||e.status===403?401:503)}}
}
export async function protect(req,handler){
 if(!["GET","HEAD"].includes(req.method)&&!sameOrigin(req))return json({error:"Invalid request origin."},403);
 const auth=await authenticate(req);if(auth.error)return auth.error;
 try{return await handler(auth)}catch(e){return json({error:e instanceof SyntaxError?"Invalid request body.":"Unable to process request. Retry after checking configuration."},e instanceof SyntaxError?400:502)}
}
