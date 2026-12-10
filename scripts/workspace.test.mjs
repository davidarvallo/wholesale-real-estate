import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {buyerFit,dealBlockers,empty,parseBuyerCsv,followUpQueue,businessDay,isDateOnly,upfrontExposure} from "../lib/deals.js";
import {extractLeads,normalizeFilters} from "../api/fixer-search.js";
import workspace from "../api/workspace.js";
import {validDeal} from "../lib/validation.js";

const address="123 Example St, Toledo, OH 43604";
const deal={...empty,asking:65000,listingPropertyType:"single_family",listingRepairSeverity:"standard"};
const buyer={id:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",name:"Example Buyer",contact:"",state:"OH",zips:["43604"],types:["single_family"],minPrice:null,maxPrice:90000,repairTolerance:"standard",qualified:true,status:"ready",followUp:"",notes:""};

test("buyer fit checks ZIP, end-buyer price, type, and repair tolerance",()=>{
 assert.equal(buyerFit(buyer,address,deal),"match");
 assert.equal(buyerFit({...buyer,zips:["43605"]},address,deal),"mismatch");
 assert.equal(buyerFit({...buyer,maxPrice:79999},address,deal),"mismatch");
 assert.equal(buyerFit(buyer,address,{...deal,listingPropertyType:"townhouse"}),"mismatch");
 assert.equal(buyerFit(buyer,address,{...deal,listingRepairSeverity:"major"}),"mismatch");
 assert.equal(buyerFit({...buyer,maxPrice:null},address,deal),"review");
 assert.equal(buyerFit({...buyer,status:"passed"},address,deal),"unqualified");
});

test("deal blockers expose weak economics and missing evidence",()=>{
 assert.match(dealBlockers(deal).join(" "),/comparable closed sales/);
 assert.match(dealBlockers(deal).join(" "),/Repair scope/);
 const lowMargin={...deal,arv:110000,arvSource:"Closed sales",repairs:8000,repairSource:"Quote"};
 assert.match(dealBlockers(lowMargin).join(" "),/falls short/);
 assert.match(dealBlockers({...deal,listingLandStatus:"leased"}).join(" "),/leased land/);
});

test("listing with mostly finished rehab fails strict fixer screening",()=>{
 const record={address,sourceUrl:"https://example.com/listing",propertyType:"single_family",landStatus:"included",bedrooms:3,asking:65000,
  conditionEvidence:"fixer upper",conditionContext:"Needs a few finishing touches. Most of the heavy lifting completed."};
 const response={output:[{type:"web_search_call",action:{sources:[{url:record.sourceUrl}]}},{type:"message",content:[{type:"output_text",text:JSON.stringify({leads:[record]})}]}]};
 assert.deepEqual(extractLeads(response,"OH",normalizeFilters()),[]);
 response.output[1].content[0].text=JSON.stringify({leads:[{...record,conditionEvidence:"Needs a new roof",conditionContext:"Seller says the roof needs replacement."}]});
 assert.equal(extractLeads(response,"OH",normalizeFilters())[0].landStatus,"included");
});

test("workspace is owner-scoped and prevents stale writes",async()=>{
 const owner="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
 const keys=["SUPABASE_URL","SUPABASE_PUBLISHABLE_KEY","OWNER_USER_ID"];
 const before=keys.map(key=>process.env[key]);
 const original=globalThis.fetch;
 Object.assign(process.env,{SUPABASE_URL:"https://db.example",SUPABASE_PUBLISHABLE_KEY:"test",OWNER_USER_ID:owner});
 let current=null;
 globalThis.fetch=async(raw,options)=>{
  const url=new URL(raw);
  if(url.pathname==="/auth/v1/user")return Response.json({id:owner});
  if(options.method==="POST"){assert.equal(JSON.parse(options.body).owner_id,owner);current=JSON.parse(options.body);return Response.json([current]);}
  assert.equal(url.searchParams.get("owner_id"),"eq."+owner);
  if(options.method==="PATCH"){
   if(url.searchParams.get("revision")!=="eq."+current?.revision)return Response.json([]);
   current={...current,...JSON.parse(options.body)};
  }
  return Response.json(current?[current]:[]);
 };
 const req=(method,data,authenticated=true)=>new Request("https://app.example/api/workspace",{method,headers:{origin:"https://app.example",cookie:authenticated?"__Host-wre=test":""},body:data&&JSON.stringify(data)});
 try{
  assert.equal((await workspace.fetch(req("GET",null,false))).status,401);
  assert.equal((await (await workspace.fetch(req("GET"))).json()).revision,0);
  const data={buyers:[buyer],buyBox:null,passed:[]};
  assert.equal((await workspace.fetch(req("PUT",{revision:0,data}))).status,200);
  assert.equal((await workspace.fetch(req("PUT",{revision:1,data}))).status,200);
  assert.equal((await workspace.fetch(req("PUT",{revision:1,data}))).status,409);
 }finally{globalThis.fetch=original;keys.forEach((key,i)=>before[i]===undefined?delete process.env[key]:process.env[key]=before[i]);}
});

test("Discover review, buyer directory, and deal analyzer render with seed data",()=>{
 const shared=fs.readFileSync(new URL("../lib/deals.js",import.meta.url),"utf8").replace(/^export /gm,"");
 const client=fs.readFileSync(new URL("../web/client.js",import.meta.url),"utf8").split('\n$("menu").addEventListener')[0];
 const mockElements=new Map();
 const document={getElementById(id){if(!mockElements.has(id))mockElements.set(id,{innerHTML:"",textContent:""});return mockElements.get(id);},addEventListener(){}};
 const script=shared+"\n"+client+"\n"+[
  "workspace={revision:1,data:{buyBox:null,buyers:[testBuyer],passed:[]}};",
  "rows=[{id:'test',address:testAddress,data:testDeal}];selected='test';draft=structuredClone(testDeal);",
  "page='Discover';searched=true;webLeads=[{address:testAddress,asking:60000,propertyType:'single_family',sourceUrl:'https://example.com',conditionEvidence:'major repairs'}];render();",
  "results.discover=Array.from(elements.values()).map(el=>el.innerHTML).join(' ');",
  "page='Buyers';render();results.buyers=Array.from(elements.values()).map(el=>el.innerHTML).join(' ');",
  "page='Deal analyzer';render();results.analyzer=Array.from(elements.values()).map(el=>el.innerHTML).join(' ');"
 ].join("\n");
 const results={};
 vm.runInNewContext(script,{document,URL,URLSearchParams,structuredClone,Intl,results,elements:mockElements,testAddress:address,testBuyer:buyer,testDeal:deal});
 assert.match(results.discover,/Save as my buy box/);
 assert.match(results.discover,/Review/);
 assert.match(results.buyers,/Example Buyer/);
 assert.match(results.analyzer,/What could stop this deal/);
 assert.match(results.analyzer,/Outreach drafts/);
});

test("CSV import preserves leading-zero ZIPs and treats new buyers as unqualified",()=>{
 const [buyer]=parseBuyerCsv('\uFEFFname,contact,state,zips,max_price,notes\r\n"Example, LLC",hello@example.invalid,MA,"02108,02109","$150,000","Said ""call later"""\r\n');
 assert.deepEqual(buyer.zips,["02108","02109"]);
 assert.equal(buyer.maxPrice,150000);
 assert.equal(buyer.qualified,false);
 assert.equal(buyer.notes,'Said "call later"');
 assert.throws(()=>parseBuyerCsv('name,zips\nBuyer,123'));
 assert.throws(()=>parseBuyerCsv('name\n"Unclosed'));
});

test("daily follow-up queue uses Pacific dates and hides closed deals and opt-outs",()=>{
 assert.equal(businessDay(new Date("2026-12-10T06:00:00Z")),"2026-12-09");
 assert.equal(isDateOnly("2026-02-30"),false);
 const rows=[
  {id:"1",address:"Example One",data:{...empty,deadline:"2026-12-09",seller:{...empty.seller,followUp:"2026-12-08",doNotContact:true},buyers:[{name:"Buyer A",followUp:"2026-12-08",status:"Passed"}]}},
  {id:"2",address:"Example Two",data:{...empty,stage:"Closed",deadline:"2026-12-07"}},
  {id:"3",address:"Example Three",data:{...empty,seller:{...empty.seller,followUp:"2026-12-08"}}}
 ];
 const matches=followUpQueue(rows,[{id:"b",name:"Directory",status:"ready",followUp:"2026-12-09"}],"2026-12-09");
 assert.deepEqual(matches.map(item=>item.id),["3","b","1"]);
 assert.equal(matches.filter(item=>item.overdue).length,1);
 assert.ok(matches.some(item=>item.destination==="Buyers"));
});

test("contact history is optional for old deals and validates new records",()=>{
 assert.equal(validDeal(empty),true);
 const entry={date:"2026-12-09",party:"Seller",channel:"Phone",outcome:"Opted out",notes:"Asked to stop"};
 const d={...empty,seller:{...empty.seller,doNotContact:true,followUp:""},contactHistory:[entry]};
 assert.equal(validDeal(d),true);
 assert.equal(validDeal({...d,contactHistory:[{...entry,date:"2026-13-09"}]}),false);
 assert.equal(validDeal({...d,contactHistory:[{...entry,outcome:"Someone guessed"}]}),false);
});

test("cash at risk leaves missing costs unknown and accepts confirmed zero",()=>{
 assert.equal(upfrontExposure({earnestAtRisk:500,inspection:250,other:null}),null);
 assert.equal(upfrontExposure({earnestAtRisk:500,inspection:250,other:0}),750);
 assert.equal(validDeal({...empty,upfrontRisk:{earnestAtRisk:500,inspection:null,other:0}}),true);
 assert.equal(validDeal({...empty,upfrontRisk:{earnestAtRisk:-1,inspection:0,other:0}}),false);
});
