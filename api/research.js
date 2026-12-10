import {json,protect,sb} from "../lib/backend.js";
const cap=()=>Math.min(1000,Math.max(1,Math.floor(Number(process.env.RENTCAST_MONTHLY_REQUEST_LIMIT)||50)));
export function screenListing(l, minimumDays=60){
 if(!["single family","townhouse","manufactured"].includes(String(l.propertyType||"").toLowerCase())||!l.formattedAddress)return null;
 const days=typeof l.daysOnMarket==="number"&&Number.isFinite(l.daysOnMarket)&&l.daysOnMarket>=0?l.daysOnMarket:null;
 const signals=[];
 if(days!==null&&days>=minimumDays)signals.push(days+" days on market");
 const prices=[l.originalListPrice,l.originalPrice].filter(p=>typeof p==="number"&&Number.isFinite(p)&&p>0);
 for(const h of Object.values(l.history||{})){
  if(h&&h.event==="Sale Listing"&&l.listedDate&&h.listedDate===l.listedDate&&typeof h.price==="number"&&h.price>0)prices.push(h.price);
 }
 const original=prices.length?Math.max(...prices):null;
 const reduction=original&&typeof l.price==="number"&&l.price>0&&original>l.price?original-l.price:0;
 if(reduction)signals.push("Recorded price reduction: $"+reduction.toLocaleString("en-US"));
 const description=[l.description,l.publicRemarks,l.remarks].filter(v=>typeof v==="string").join(" ");
 const distress=description.replace(/\b(?:no|not)\s+(?:a\s+)?(?:fixer[ -]upper|major repairs|full rehab|needs?\s+(?:repairs|work|tlc))/gi,"").match(/\b(?:needs? (?:extensive |major |cosmetic )?(?:repairs|renovation|work|tlc)|fixer[ -]upper|requires (?:repairs|renovation)|major repairs|handyman special|full rehab)\b/i);
 if(distress)signals.push("Listing states: "+distress[0]);
 const type=String(l.listingType||"").toLowerCase();
 const special=["foreclosure","short sale"].includes(type);
 if(special)signals.push("Provider listing type: "+l.listingType);
 const estate=description.match(/\b(?:probate sale|estate sale|inherited property|estate of (?:the )?deceased)\b/i);
 if(estate)signals.push("Listing mentions: "+estate[0]);
 const other=description.match(/\b(?:vacant property|vacant home|bank[ -]owned|reo property|cash buyers only|uninhabitable|sold as[ -]is|seller financing available)\b/i);
 if(other)signals.push("Listing mentions: "+other[0]);
 const relisted=Object.values(l.history||{}).some(h=>h?.event==="Sale Listing"&&h.removedDate&&l.listedDate&&Date.parse(h.removedDate)<Date.parse(l.listedDate));
 if(relisted)signals.push("Prior listing episode recorded");
 if(!signals.length)return null;
 return {...l,signals,screenScore:(reduction?2:0)+(distress?2:0)+(special?2:0)+(estate?2:0)+(other?1:0)+(relisted?1:0)+(days!==null&&days>=minimumDays?1:0)};
}
const states = "AK AL AR AZ CA CO CT DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN TX UT VA VT WA WI WV WY".split(" ");

function dailyState(date) {
 const day = Math.floor(Date.parse(date) / 86400000);
 return states[day % states.length];
}

function rankedListings(raw, minimumDays) {
 if (!Array.isArray(raw)) throw Error("Unexpected listing response.");
 return raw.filter(Boolean).map(listing => screenListing(listing, minimumDays)).filter(Boolean)
   .sort((a, b) => b.screenScore - a.screenScore || (b.daysOnMarket || 0) - (a.daysOnMarket || 0));
}

export default {fetch(req){return protect(req,async({c,access})=>{
 const key=process.env.RENTCAST_API_KEY;
 if(req.method==="GET")return json({rentcast:!!key,monthlyLimit:cap()});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 if(!key)return json({error:"Connect RentCast before requesting live data."},503);
 const b=await req.json();
 async function lookup(path,params,alreadyReserved=false){
  if(!alreadyReserved){
  const reserved=await sb(c,"/rest/v1/rpc/reserve_provider_request",access,{method:"POST",body:JSON.stringify({request_cap:cap()})});
  if(!reserved)throw Error("Monthly provider request limit reached.");
  }
  const res=await fetch("https://api.rentcast.io/v1/"+path+"?"+new URLSearchParams(params),{headers:{"X-Api-Key":key,Accept:"application/json"},signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error("Provider returned HTTP "+res.status+".");
  return res.json();
 }
 const fetchedAt=new Date().toISOString();
 try{
 if (b.kind === "daily-discovery") {
  const day = fetchedAt.slice(0, 10);
  const state = dailyState(day);
  const path = "/rest/v1/discovery_runs?scan_day=eq." + day;
  const claim = await sb(c, "/rest/v1/rpc/claim_daily_discovery", access, {
   method: "POST", body: JSON.stringify({request_cap: cap()})
  });
  if (claim === "already_started") {
   const [run] = await sb(c, path + "&select=result", access);
   return json(run?.result || {status: "pending", state, day});
  }
  if (claim !== "claimed") return json({status: claim, state, day});
  let result;
  try {
   const raw = await lookup("listings/sale", {state, status: "Active", limit: "500"}, true);
   result = {status: "ready", state, day, scanned: raw.length, listings: rankedListings(raw, 60).slice(0, 20).map(
    ({formattedAddress, price, squareFootage, signals, propertyType, mlsName, mlsNumber, listingUrl, sourceUrl}) => ({formattedAddress, price, squareFootage, signals, propertyType, mlsName, mlsNumber, listingUrl, sourceUrl})
   )};
  } catch {
   result = {status: "failed", state, day};
  }
  await sb(c, path, access, {method: "PATCH", body: JSON.stringify({result})});
  return json(result);
 }
 if(b.kind==="discover"&&typeof b.city==="string"&&/^[A-Z]{2}$/.test(b.state)){const raw=await lookup("listings/sale",{city:b.city.slice(0,100),state:b.state,status:"Active",limit:"100"});if(!Array.isArray(raw))throw Error("Unexpected listing response.");const minimumDays=[30,60,90,120].includes(b.minimumDays)?b.minimumDays:60;return json({fetchedAt,scanned:raw.length,listings:rankedListings(raw,minimumDays)});}
 if(b.kind==="property"&&typeof b.address==="string"&&b.address.trim().length>=8&&b.address.length<=500){
 const record=await lookup("properties",{address:b.address});let valuation=null,warning="";
 try{valuation=await lookup("avm/value",{address:b.address})}catch(e){warning=e.message}
 return json({fetchedAt,record,valuation,warning});
 }
 return json({error:"Invalid research parameters."},400);
 }catch(e){return json({error:e.message},502)}
})}};
