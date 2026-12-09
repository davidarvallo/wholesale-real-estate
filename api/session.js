import {config,configured,sb,sameOrigin,authenticate} from "../lib/backend.js";
const cookie=(value,age)=>"__Host-wre="+value+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+age;
function page(message="",signedIn=false,ready=true,status=200){
 const form=signedIn?'<p>You are signed in to the private workspace.</p><a href="/">Open dashboard</a><form method="post"><input type="hidden" name="action" value="logout"><button>Sign out</button></form>':ready?'<form method="post"><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button>Sign in</button></form>':'<p>Configure the Supabase database and owner account in Vercel before signing in.</p>';
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Wholesale Real Estate | Owner access</title><style>body{font:16px system-ui;background:#f2f5f3;color:#17382c;padding:24px}main{max-width:430px;margin:10vh auto;background:white;padding:32px;border-radius:16px}label,input,button{display:block;width:100%;box-sizing:border-box;margin:12px 0}input,button{padding:12px;font:inherit;border:1px solid #b8c6bd;border-radius:8px}button{background:#194d39;color:white;cursor:pointer}a{color:#194d39}</style><main><h1>Wholesale Real Estate</h1><p>Private owner access</p>'+(message?'<p role="alert">'+message+'</p>':'')+form+'</main></html>',{status,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
}
export default {async fetch(req){
 const c=config();if(!configured(c))return page("",false,false,503);
 if(req.method==="GET"){const a=await authenticate(req,c);return page("",!a.error)}
 if(req.method!=="POST"||!sameOrigin(req))return new Response("Forbidden",{status:403});
 try{
 const data=await req.formData();
 if(data.get("action")==="logout")return new Response(null,{status:303,headers:{Location:"/api/session","Set-Cookie":cookie("",0),"Cache-Control":"no-store"}});
 const email=String(data.get("email")||""),password=String(data.get("password")||"");
 if(email.length>254||password.length>1024)return page("Invalid credentials.",false,true,400);
 const result=await sb(c,"/auth/v1/token?grant_type=password",null,{method:"POST",body:JSON.stringify({email,password})});
 if(result.user?.id!==c.owner||!result.access_token||!/^[\w.-]+$/.test(result.access_token))return page("Invalid credentials or owner access.",false,true,403);
 return new Response(null,{status:303,headers:{Location:"/","Set-Cookie":cookie(result.access_token,Math.max(0,Math.min(3600,Number(result.expires_in)||3600))),"Cache-Control":"no-store"}});
 }catch{return page("Unable to sign in. Check your credentials or try again.",false,true,401)}
}};
