import {config,configured,sb,sameOrigin,authenticate,token} from "../lib/backend.js";
const accessCookie="__Host-wre";
const refreshCookie="__Host-wre-refresh";
const rememberSeconds=30*24*60*60;
const validToken=value=>typeof value==="string"&&/^[\w.-]{1,4096}$/.test(value);
const cookie=(name,value,age)=>name+"="+value+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+age;
function rememberedToken(req){
 const value=(req.headers.get("cookie")||"").split(";").map(item=>item.trim()).find(item=>item.startsWith(refreshCookie+"="))?.slice(refreshCookie.length+1);
 return validToken(value)?value:null;
}
function sessionResponse(status,result=null,remember=false,location=null){
 const headers=new Headers({"Cache-Control":"no-store"});
 if(location)headers.set("Location",location);
 const age=result?Math.max(0,Math.min(3600,Math.floor(Number(result.expires_in)||3600))):0;
 headers.append("Set-Cookie",cookie(accessCookie,result?.access_token||"",age));
 const refresh=remember&&validToken(result?.refresh_token)?result.refresh_token:"";
 headers.append("Set-Cookie",cookie(refreshCookie,refresh,refresh?rememberSeconds:0));
 return new Response(null,{status,headers});
}
function refresh(c,refreshToken){
 return sb(c,"/auth/v1/token?grant_type=refresh_token",null,{method:"POST",body:JSON.stringify({refresh_token:refreshToken})});
}
function ownerSession(result,c){
 return result?.user?.id===c.owner&&validToken(result.access_token);
}
function page(message="",signedIn=false,ready=true,status=200,remembered=false){
 const form=signedIn?'<p>'+ (remembered?'This browser has a remembered session.':'You are signed in to the private workspace.') +'</p><a href="/">Open dashboard</a><form method="post"><input type="hidden" name="action" value="logout"><button>Sign out</button></form>':ready?'<form method="post"><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><label class="remember"><input type="checkbox" name="remember" value="yes" checked> Keep me signed in on this browser</label><button>Sign in</button></form>':'<p>Configure the Supabase database and owner account in Vercel before signing in.</p>';
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Wholesale Real Estate | Owner access</title><style>body{font:16px system-ui;background:#f2f5f3;color:#17382c;padding:24px}main{max-width:430px;margin:10vh auto;background:white;padding:32px;border-radius:16px}label,input,button{display:block;width:100%;box-sizing:border-box;margin:12px 0}input[type=checkbox]{display:inline-block;width:auto;margin:0 6px 0 0}input,button{padding:12px;font:inherit;border:1px solid #b8c6bd;border-radius:8px}button{background:#194d39;color:white;cursor:pointer}a{color:#194d39}</style><main><h1>Wholesale Real Estate</h1><p>Private owner access</p>'+(message?'<p role="alert">'+message+'</p>':'')+form+'</main></html>',{status,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
}
export default {async fetch(req){
 const c=config();if(!configured(c))return page("",false,false,503);
 if(req.method==="GET"){const a=await authenticate(req,c);const remembered=!!rememberedToken(req);return page("",!a.error||remembered,true,200,!!a.error&&remembered)}
 if(req.method!=="POST"||!sameOrigin(req))return new Response("Forbidden",{status:403});
 try{
 const data=await req.formData();
 const action=data.get("action");
 const refreshToken=rememberedToken(req);
 if(action==="refresh"){
  const auth=await authenticate(req,c);
  if(!auth.error)return new Response(null,{status:204,headers:{"Cache-Control":"no-store"}});
  if(auth.error.status===503)return new Response(null,{status:503});
  if(!refreshToken)return new Response(null,{status:401});
  try{
   const result=await refresh(c,refreshToken);
   if(!ownerSession(result,c)||!validToken(result.refresh_token))return sessionResponse(401);
   return sessionResponse(204,result,true);
  }catch(error){
   if([400,401,403].includes(error.status))return sessionResponse(401);
   return new Response(null,{status:503});
  }
 }
 if(action==="logout"){
  try{
   const auth=await authenticate(req,c);
   const result=auth.error&&refreshToken?await refresh(c,refreshToken):null;
   const access=!auth.error?token(req):ownerSession(result,c)?result.access_token:null;
   if(access)await sb(c,"/auth/v1/logout?scope=local",access,{method:"POST"});
  }catch{/* Always clear the browser's session, even if provider revocation fails. */}
  return sessionResponse(303,null,false,"/api/session");
 }
 const email=String(data.get("email")||""),password=String(data.get("password")||"");
 if(email.length>254||password.length>1024)return page("Invalid credentials.",false,true,400);
 const result=await sb(c,"/auth/v1/token?grant_type=password",null,{method:"POST",body:JSON.stringify({email,password})});
 if(!ownerSession(result,c))return page("Invalid credentials or owner access.",false,true,403);
 return sessionResponse(303,result,data.get("remember")==="yes","/");
 }catch{return page("Unable to sign in. Check your credentials or try again.",false,true,401)}
}};
