import {json, protect, sb} from "../lib/backend.js";

export function usageMeter(shared, discovery, limit){
 const counter=(value,cap)=>{
  const used=Number.isSafeInteger(value)&&value>=0?value:0;
  return {used,limit:cap,remaining:Math.max(0,cap-used)};
 };
 return {shared:counter(shared,limit),fixer:counter(discovery,30)};
}

export default {fetch(req){
 return protect(req,async({c,access,user})=>{
  if(req.method!=="GET")return json({error:"Method not allowed."},405);
  const month=new Date().toISOString().slice(0,7);
  const own="owner_id=eq."+encodeURIComponent(user)+"&select=requests&limit=1";
  const [shared,fixer]=await Promise.all([
   sb(c,"/rest/v1/api_usage?"+own+"&month=eq."+month,access),
   sb(c,"/rest/v1/fixer_search_usage?"+own+"&month=eq."+month+"-01",access)
  ]);
  const limit=Math.min(1000,Math.max(1,Math.floor(Number(process.env.RENTCAST_MONTHLY_REQUEST_LIMIT)||50)));
  return json({month,...usageMeter(shared[0]?.requests,fixer[0]?.requests,limit)});
 });
}};
