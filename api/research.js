import {json,protect,sb} from "../lib/backend.js";
const cap=()=>Math.min(1000,Math.max(1,Math.floor(Number(process.env.RENTCAST_MONTHLY_REQUEST_LIMIT)||50)));
export default {fetch(req){return protect(req,async({c,access})=>{
 const key=process.env.RENTCAST_API_KEY;
 if(req.method==="GET")return json({rentcast:!!key,monthlyLimit:cap()});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 if(!key)return json({error:"Connect RentCast before requesting live data."},503);
 const b=await req.json();
 async function lookup(path,params){
  const reserved=await sb(c,"/rest/v1/rpc/reserve_provider_request",access,{method:"POST",body:JSON.stringify({request_cap:cap()})});
  if(!reserved)throw Error("Monthly provider request limit reached.");
  const res=await fetch("https://api.rentcast.io/v1/"+path+"?"+new URLSearchParams(params),{headers:{"X-Api-Key":key,Accept:"application/json"},signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error("Provider returned HTTP "+res.status+".");
  return res.json();
 }
 const fetchedAt=new Date().toISOString();
 try{
 if(b.kind==="discover"&&typeof b.city==="string"&&/^[A-Z]{2}$/.test(b.state))return json({fetchedAt,listings:await lookup("listings/sale",{city:b.city.slice(0,100),state:b.state,status:"Active",limit:"25"})});
 if(b.kind==="property"&&typeof b.address==="string"&&b.address.trim().length>=8&&b.address.length<=500){
 const record=await lookup("properties",{address:b.address});let valuation=null,warning="";
 try{valuation=await lookup("avm/value",{address:b.address})}catch(e){warning=e.message}
 return json({fetchedAt,record,valuation,warning});
 }
 return json({error:"Invalid research parameters."},400);
 }catch(e){return json({error:e.message},502)}
})}};
