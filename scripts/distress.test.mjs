import test from "node:test";
import assert from "node:assert/strict";
import {normalizeOwnerScan,ownerScanParams,scoreOwnerRecord,rankOwnerRecords} from "../lib/distress.js";
import research,{screenListing} from "../api/research.js";

const now=new Date("2026-12-10T00:00:00Z");
const record=(over={})=>({formattedAddress:"1 Main St, San Bernardino, CA 92401",city:"San Bernardino",state:"CA",zipCode:"92401",propertyType:"Single Family",
 bedrooms:3,bathrooms:1,squareFootage:1200,yearBuilt:1955,lastSaleDate:"1994-05-01T00:00:00.000Z",lastSalePrice:98000,ownerOccupied:false,
 owner:{names:["Jane Doe"],type:"Individual",mailingAddress:{formattedAddress:"9 Elm St, Phoenix, AZ 85001",state:"AZ"}},
 taxAssessments:{"2025":{year:2025,value:200000,land:150000,improvements:50000}},propertyTaxes:{"2025":{year:2025,total:2500}},...over});

test("owner scan inputs default to California-friendly query and title-case city",()=>{
 const q=normalizeOwnerScan({state:"ca",city:"los angeles",yearsOwned:20,maxYearBuilt:1970,absenteeOnly:true});
 assert.equal(q.city,"Los Angeles");assert.equal(q.state,"CA");
 assert.deepEqual(ownerScanParams(q),{city:"Los Angeles",state:"CA",propertyType:"Single Family",saleDateRange:"7305:*",yearBuilt:"*:1970",limit:"500"});
 assert.equal(ownerScanParams(normalizeOwnerScan({state:"CA"})),null);
 assert.deepEqual(ownerScanParams(normalizeOwnerScan({zip:"92401",yearsOwned:0})),{zipCode:"92401",propertyType:"Single Family",limit:"500"});
});

test("distress signals score absentee, out-of-state, long ownership, estate and low structure value",()=>{
 const lead=scoreOwnerRecord(record(),now);
 assert.equal(lead.yearsOwned,32);
 assert.ok(lead.signals.some(s=>s.startsWith("Owned 32 years")));
 assert.ok(lead.signals.some(s=>s.startsWith("Absentee owner")));
 assert.ok(lead.signals.some(s=>s.includes("out of state (AZ)")));
 assert.ok(lead.signals.some(s=>s.startsWith("Structure assessed at 25%")));
 assert.equal(lead.score,3+2+2+1+1);
 const estate=scoreOwnerRecord(record({ownerOccupied:true,owner:{names:["Estate of John Smith"],mailingAddress:{state:"CA"}}}),now);
 assert.ok(estate.signals.some(s=>s.includes("estate or heirs")));
 const bank=scoreOwnerRecord(record({owner:{names:["Wells Fargo Bank NA"],type:"Organization"}}),now);
 assert.ok(bank.signals.some(s=>s.includes("bank or agency")));
});

test("ranking drops weak and owner-occupied records when absentee-only, and dedupes",()=>{
 const weak=record({formattedAddress:"2 New St, Fontana, CA 92335",lastSaleDate:"2022-01-01",ownerOccupied:true,yearBuilt:2005,owner:{names:["A B"],mailingAddress:{state:"CA"}},taxAssessments:{}});
 const occupiedOld=record({formattedAddress:"3 Old St, Fontana, CA 92335",ownerOccupied:true,owner:{names:["C D"],mailingAddress:{state:"CA"}}});
 const ranked=rankOwnerRecords([weak,record(),record(),occupiedOld],normalizeOwnerScan({}),now);
 assert.deepEqual(ranked.map(l=>l.address),["1 Main St, San Bernardino, CA 92401","3 Old St, Fontana, CA 92335"]);
 assert.equal(rankOwnerRecords([record(),occupiedOld],normalizeOwnerScan({absenteeOnly:true}),now).length,1);
});

test("RentCast listings without descriptions still surface foreclosures and stale price cuts",()=>{
 const base={formattedAddress:"5 Pine, Riverside, CA 92501",propertyType:"Single Family",price:400000,daysOnMarket:10,listingType:"Standard"};
 assert.equal(screenListing(base),null);
 assert.ok(screenListing({...base,listingType:"Foreclosure"}).signals.includes("Provider listing type: Foreclosure"));
 assert.ok(screenListing({...base,daysOnMarket:120,originalListPrice:450000},90));
 assert.equal(screenListing({...base,listingType:"Foreclosure",description:"Fully renovated and move-in ready"}),null);
});

test("owner-scan endpoint queries RentCast property records once and returns ranked leads",async()=>{
 const old=globalThis.fetch;
 const owner="11111111-1111-4111-8111-111111111111";
 Object.assign(process.env,{SUPABASE_URL:"https://database.example",SUPABASE_PUBLISHABLE_KEY:"test-key",OWNER_USER_ID:owner,RENTCAST_API_KEY:"fake"});
 const calls=[];
 globalThis.fetch=async url=>{
  const u=new URL(url);
  if(u.pathname==="/auth/v1/user")return Response.json({id:owner});
  if(u.pathname==="/rest/v1/rpc/reserve_provider_request")return Response.json(true);
  if(u.hostname==="api.rentcast.io"){calls.push(u);return Response.json([record()]);}
  throw Error("Unexpected request "+url);
 };
 const req=body=>new Request("https://app.example/api/research",{method:"POST",headers:{cookie:"__Host-wre=test.jwt.token",origin:"https://app.example"},body:JSON.stringify(body)});
 try{
  assert.equal((await research.fetch(req({kind:"owner-scan",state:"CA"}))).status,400);
  const res=await research.fetch(req({kind:"owner-scan",state:"CA",city:"san bernardino",yearsOwned:15}));
  assert.equal(res.status,200);
  const body=await res.json();
  assert.equal(calls.length,1);assert.equal(calls[0].pathname,"/v1/properties");
  assert.equal(calls[0].searchParams.get("city"),"San Bernardino");assert.equal(calls[0].searchParams.get("saleDateRange"),"5479:*");
  assert.equal(body.scanned,1);assert.equal(body.leads[0].address,"1 Main St, San Bernardino, CA 92401");
 }finally{globalThis.fetch=old;for(const k of ["SUPABASE_URL","SUPABASE_PUBLISHABLE_KEY","OWNER_USER_ID","RENTCAST_API_KEY"])delete process.env[k];}
});
