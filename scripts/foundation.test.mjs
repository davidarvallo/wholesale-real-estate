import test from "node:test";
import assert from "node:assert/strict";
import {empty,evaluate} from "../lib/deals.js";
import properties from "../api/properties.js";
import research from "../api/research.js";
import session from "../api/session.js";
import {sameOrigin} from "../lib/backend.js";
import {validDeal} from "../lib/validation.js";
const owner="11111111-1111-4111-8111-111111111111";
const id="22222222-2222-4222-8222-222222222222";
const base="https://app.example";
const req=(path,method="GET",body,headers={})=>new Request(base+path,{method,headers:{cookie:"__Host-wre=test.jwt.token",origin:base,...headers},body:body===undefined?undefined:JSON.stringify(body)});
test("deal economics and validation",()=>{
 assert.equal(evaluate(empty).maxOffer,null);
 const d={...empty,asking:225000,arv:420000,repairs:35000,closingCosts:8000,holdingCosts:12000,resaleCosts:25000,investorProfit:40000,fee:15000};
 assert.equal(evaluate(d).maxOffer,285000);assert.equal(evaluate(d).opening,256500);
 assert.equal(validDeal(d),true);assert.equal(validDeal({...d,seller:{}}),false);
});
test("authentication, property API, stale revision and quota (mocked)",async()=>{
 const old=globalThis.fetch;
 Object.assign(process.env,{SUPABASE_URL:"https://database.example",SUPABASE_PUBLISHABLE_KEY:"test-key",OWNER_USER_ID:owner});
 process.env.RENTCAST_DISCOVERY_ENABLED="true";
 let rows=[],authorized=owner,reserve=true,providerCalls=0;
 globalThis.fetch=async(url,init={})=>{
  const u=new URL(url),p=u.pathname,method=init.method||"GET";
  if(p==="/auth/v1/user")return Response.json({id:authorized});
  if(p==="/auth/v1/token")return Response.json({user:{id:authorized},access_token:"test.jwt.token",expires_in:3600});
  if(p==="/rest/v1/properties"){
   assert.equal(init.headers.Authorization,"Bearer test.jwt.token");
   if(method==="POST"){const b=JSON.parse(init.body);assert.equal(b.owner_id,owner);if(!rows.length)rows.push({...b,id,revision:1,updated_at:123});return new Response(null,{status:201})}
   if(method==="PATCH"){if(u.searchParams.get("revision")!=="eq."+rows[0].revision)return Response.json([]);Object.assign(rows[0],JSON.parse(init.body));}
   return Response.json(rows);
  }
  if(p==="/rest/v1/rpc/reserve_provider_request")return Response.json(reserve);
  if(u.hostname==="api.rentcast.io"){providerCalls++;return Response.json([])}
  throw Error("Unexpected request "+url)
 };
 try{
  assert.equal((await properties.fetch(req("/api/properties","GET",undefined,{cookie:"","oai-authenticated-user-id":owner}))).status,401);
  assert.equal((await properties.fetch(req("/api/properties","POST",{address:"123 Example Street"},{origin:"https://other.example"}))).status,403);
  authorized=id;assert.equal((await properties.fetch(req("/api/properties"))).status,403);authorized=owner;
  const login=await session.fetch(new Request(base+"/api/session",{method:"POST",headers:{origin:base},body:new URLSearchParams({email:"owner@example.com",password:"fake"})}));
  assert.equal(login.status,303);assert.match(login.headers.get("set-cookie"),/Secure; HttpOnly; SameSite=Strict/);
  for(let i=0;i<2;i++)assert.equal((await properties.fetch(req("/api/properties","POST",{address:"123 Example Street"}))).status,201);
  assert.equal((await (await properties.fetch(req("/api/properties"))).json()).length,1);
  assert.equal((await properties.fetch(req("/api/properties","PUT",{id,revision:1,data:{...empty,notes:"updated"}}))).status,200);
  assert.equal((await properties.fetch(req("/api/properties","PUT",{id,revision:1,data:empty}))).status,409);
  delete process.env.RENTCAST_API_KEY;assert.equal((await research.fetch(req("/api/research","POST",{kind:"discover",city:"Test",state:"CA"}))).status,503);
  process.env.RENTCAST_API_KEY="fake";reserve=false;assert.equal((await research.fetch(req("/api/research","POST",{kind:"discover",city:"Test",state:"CA"}))).status,502);assert.equal(providerCalls,0);
  reserve=true;assert.equal((await research.fetch(req("/api/research","POST",{kind:"discover",city:"Test",state:"CA"}))).status,200);assert.equal(providerCalls,1);
 }finally{globalThis.fetch=old;for(const k of ["SUPABASE_URL","SUPABASE_PUBLISHABLE_KEY","OWNER_USER_ID","RENTCAST_API_KEY","RENTCAST_DISCOVERY_ENABLED"])delete process.env[k]}
});

test("browser-origin guard supports proxied and privacy-filtered same-origin requests",()=>{
 const check=headers=>sameOrigin(new Request("https://internal.example/api/session",{method:"POST",headers}));
 assert.equal(check({"sec-fetch-site":"same-origin",origin:"null"}),true);
 assert.equal(check({"sec-fetch-site":"same-origin",origin:"https://public.example"}),true);
 assert.equal(check({"sec-fetch-site":"cross-site",origin:"null"}),false);
 assert.equal(check({"sec-fetch-site":"same-site",origin:"https://internal.example"}),false);
 assert.equal(check({origin:"null"}),false);
 assert.equal(check({}),false);
 assert.equal(check({origin:"https://internal.example"}),true);
});
