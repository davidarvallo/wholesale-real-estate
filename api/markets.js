import { json, protect } from "../lib/backend.js";

const censusBase="https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_Current/MapServer/";
const cache=new Map();
const collator=new Intl.Collator("en-US");
const sortNames=names=>[...new Set(names)].sort(collator.compare);

async function censusNames(layer,state,field){
 const query=new URLSearchParams({
  where:"STATE='"+state+"'",outFields:field,returnGeometry:"false",f:"json"
 });
 const response=await fetch(censusBase+layer+"/query?"+query,{signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error("Census lookup failed.");
 const result=await response.json();
 if(result.exceededTransferLimit||!Array.isArray(result.features))throw Error("Incomplete Census response.");
 return result.features.map(feature=>feature.attributes?.[field]).filter(name=>typeof name==="string"&&name.trim());
}

export async function getMarkets(state){
 const prior=cache.get(state);
 if(prior&&prior.expires>Date.now())return prior.data;
 const [counties,incorporated,unincorporated]=await Promise.all([
  censusNames(82,state,"NAME"),censusNames(28,state,"BASENAME"),censusNames(30,state,"BASENAME")
 ]);
 if(!counties.length)throw Error("No county data found.");
 const data={counties:sortNames(counties),places:sortNames([...incorporated,...unincorporated,...(state==="11"?["Washington"]:[])])};
 cache.set(state,{data,expires:Date.now()+24*60*60*1000});
 return data;
}

export default {fetch(req){
 return protect(req,async()=>{
  if(req.method!=="GET")return json({error:"Method not allowed."},405);
  const state=new URL(req.url).searchParams.get("state")||"";
  if(!/^(?:0[1-245689]|1[0-35-9]|2[0-9]|3[0-9]|4[0-2]|4[4-9]|5[013-6])$/.test(state))return json({error:"Select a U.S. state."},400);
  try{return json(await getMarkets(state));}
  catch{return json({error:"City and county choices are unavailable. You can still search the entire state."},502);}
 });
}};
