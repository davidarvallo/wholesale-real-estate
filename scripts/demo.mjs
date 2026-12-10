import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
import {empty,propertyKey,businessDay} from "../lib/deals.js";
import {validDeal} from "../lib/validation.js";
import {extractLeads,normalizeFilters} from "../api/fixer-search.js";

const SAMPLE="101 Example Way, Toledo, OH 43604";
const source="https://example.invalid/sample-listing";
const sampleLead={
 address:SAMPLE,sourceUrl:source,asking:65000,propertyType:"single_family",landStatus:"included",
 bedrooms:3,baths:2,sqft:1200,daysOnMarket:85,conditionEvidence:"Needs a new roof",
 conditionContext:"The roof requires replacement.",sellerReason:null,
 motivationSignals:[{kind:"price_reduction",evidence:"Sample price reduced by $5,000."}]
};
const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});

export function demoRouter(){
 const properties=[{id:randomUUID(),address:SAMPLE,revision:1,updatedAt:0,data:{
  ...structuredClone(empty),asking:65000,sqft:1200,sourceUrl:source,listingPropertyType:"single_family",
  listingLandStatus:"included",listingRepairSeverity:"standard",deadline:businessDay(),
  nextStep:"Review the fictional listing and estimate repairs."
 }}];
 let workspace={revision:0,data:{buyBox:null,buyers:[],passed:[]}};
 return async function route(req){
  const {pathname,searchParams}=new URL(req.url);
  if(pathname==="/api/session")return new Response('Fictional demo · <a href="/">Return to workspace</a>',{headers:{"Content-Type":"text/html; charset=utf-8"}});
  if(pathname==="/api/usage"&&req.method==="GET")return json({shared:{used:0,limit:50,remaining:50},fixer:{used:0,limit:30,remaining:30}});
  if(pathname==="/api/markets"&&req.method==="GET")return json(searchParams.get("state")==="39"?{places:["Toledo"],counties:["Lucas County"]}:{places:[],counties:[]});
  if(pathname==="/api/properties"&&req.method==="GET")return json(properties);
  if(pathname==="/api/workspace"&&req.method==="GET")return json(workspace);
  if(pathname==="/api/research"&&req.method==="GET")return json({rentcast:true,monthlyLimit:50});
  if(!["POST","PUT"].includes(req.method))return json({error:"Demo route unavailable."},404);
  let b;
  try{b=await req.json();}catch{return json({error:"Invalid demo request."},400);}
  if(pathname==="/api/properties"&&req.method==="POST"){
   const address=typeof b.address==="string"?b.address.trim():"";
   const key=propertyKey(address);
   if(address.length<8||address.length>500||!key)return json({error:"Enter a complete sample address."},400);
   const existing=properties.find(p=>propertyKey(p.address)===key);
   if(existing)return json(existing,201);
   const property={id:randomUUID(),address,revision:1,updatedAt:Date.now(),data:{
    ...structuredClone(empty),sourceUrl:typeof b.sourceUrl==="string"?b.sourceUrl.slice(0,500):"",asking:Number.isFinite(b.asking)?b.asking:null
   }};
   if(!validDeal(property.data))return json({error:"Invalid sample property."},400);
   properties.unshift(property);
   return json(property,201);
  }
  if(pathname==="/api/properties"&&req.method==="PUT"){
   const p=properties.find(p=>p.id===b.id);
   if(!p||p.revision!==b.revision)return json({error:"The sample property changed. Reload before saving."},409);
   if(!validDeal(b.data))return json({error:"Review invalid property fields."},400);
   Object.assign(p,{data:b.data,revision:p.revision+1,updatedAt:Date.now()});
   return json(p);
  }
  if(pathname==="/api/workspace"&&req.method==="PUT"){
   if(b.revision!==workspace.revision)return json({error:"The sample workspace changed. Reload before saving."},409);
   if(!b.data||!Array.isArray(b.data.buyers)||!Array.isArray(b.data.passed))return json({error:"Invalid sample workspace."},400);
   workspace={revision:workspace.revision+1,data:b.data};
   return json(workspace);
  }
  if(pathname==="/api/fixer-search"){
   const market=(b.market||"").trim().toLowerCase();
   const applies=!market||["toledo","lucas county"].includes(market);
   const result={output:[
    {type:"web_search_call",action:{sources:[{url:source}]}},
    {type:"message",content:[{type:"output_text",text:JSON.stringify({leads:applies?[sampleLead]:[]})}]}
   ]};
   return json({leads:extractLeads(result,b.state||"",normalizeFilters(b.filters),b.zip||"")||[]});
  }
  if(pathname==="/api/research"&&b.kind==="property")return json({
   fetchedAt:new Date().toISOString(),record:[{propertyType:"Single Family",squareFootage:1200}],
   valuation:{price:100000,priceRangeLow:90000,priceRangeHigh:110000,comparables:[]},
   warning:"Fictional values for the local preview."
  });
  if(pathname==="/api/analysis"){
   const p=properties.find(p=>p.id===b.id);
   if(!p)return json({error:"Sample deal unavailable."},404);
   return json({
    revision:p.revision,generatedAt:new Date().toISOString(),summary:"Fictional briefing for this preview.",
    nextAction:"Enter sample closed sales and repair costs to exercise the analyzer.",
    sections:{evidence:["The sample listing reports a roof replacement."],valuation:[],risks:["All values are fictional."],checklist:[],negotiation:[]}
   });
  }
  return json({error:"Demo route unavailable."},404);
 };
}

export async function startDemo(port=4173){
 const site=await readFile(new URL("../dist/index.html",import.meta.url),"utf8");
 const banner='<div role="status" style="position:relative;z-index:10000;padding:8px 16px;background:#fce6aa;color:#332600;font:14px system-ui;text-align:center">LOCAL DEMO · Fictional data · Changes reset when the server stops</div>';
 const html=site.replace(/<body[^>]*>/i,tag=>tag+banner);
 const route=demoRouter();
 const server=createServer(async(req,res)=>{
  try{
   const host="http://127.0.0.1:"+server.address().port;
   const url=new URL(req.url,host);
   if(url.origin!==host){res.writeHead(400).end();return;}
   if(url.pathname==="/"&&req.method==="GET"){res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}).end(html);return;}
   const mutating=["POST","PUT"].includes(req.method);
   if(mutating&&req.headers.origin!==host){res.writeHead(403).end("Invalid demo origin");return;}
   const chunks=[];
   let size=0;
   if(mutating)for await(const chunk of req){
    size+=chunk.length;
    if(size>1024*1024){res.writeHead(413).end("Demo request too large");return;}
    chunks.push(chunk);
   }
   const response=await route(new Request(url,{method:req.method,body:mutating?Buffer.concat(chunks):undefined}));
   res.writeHead(response.status,Object.fromEntries(response.headers));
   res.end(await response.text());
  }catch{if(!res.headersSent)res.writeHead(500);res.end("Demo request failed.");}
 });
 await new Promise((resolve,reject)=>server.once("error",reject).listen(port,"127.0.0.1",resolve));
 return server;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=await startDemo();
 console.log("Fictional demo: http://127.0.0.1:"+server.address().port);
}
