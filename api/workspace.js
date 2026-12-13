import {protect,json,sb} from "../lib/backend.js";

const statuses=["new","contacted","interested","ready","passed"];
const types=["single_family","townhouse","multifamily","manufactured"];
const date=value=>typeof value==="string"&&(!value||/^\d{4}-\d{2}-\d{2}$/.test(value));
const str=(value,max)=>typeof value==="string"&&value.length<=max;
const amount=(value,max)=>value===null||(Number.isFinite(value)&&value>=0&&value<=max);
const repairTypes=["roof","deferred","rehab","water","fire","structural"];

function validBuyBox(box){
 if(box===null)return true;
 const keys=["maxPrice","minBeds","minBaths","minSqft","minDays"];
 return box&&types.includes(box.propertyType)&&["included","leased"].includes(box.landStatus)&&
  typeof box.excludeMajor==="boolean"&&typeof box.priceCut==="boolean"&&
  keys.every(key=>amount(box[key],100000000))&&
  Array.isArray(box.repairs)&&box.repairs.length<=repairTypes.length&&box.repairs.every(x=>repairTypes.includes(x))&&
  str(box.zip,5)&&(!box.zip||/^\d{5}$/.test(box.zip));
}

function validBuyer(buyer){
 return buyer&&/^[0-9a-f-]{36}$/i.test(buyer.id||"")&&str(buyer.name,160)&&!!buyer.name.trim()&&
  str(buyer.contact,240)&&str(buyer.notes,1000)&&statuses.includes(buyer.status)&&date(buyer.followUp)&&
  amount(buyer.minPrice,100000000)&&amount(buyer.maxPrice,100000000)&&
  (buyer.minPrice===null||buyer.maxPrice===null||buyer.minPrice<=buyer.maxPrice)&&
  (buyer.closeDays==null||Number.isInteger(buyer.closeDays)&&buyer.closeDays>=0&&buyer.closeDays<=365)&&
  (buyer.fundsVerified===undefined||typeof buyer.fundsVerified==="boolean")&&
  typeof buyer.qualified==="boolean"&&str(buyer.state,2)&&(!buyer.state||/^[A-Z]{2}$/.test(buyer.state))&&
  Array.isArray(buyer.zips)&&buyer.zips.length<=25&&buyer.zips.every(zip=>/^\d{5}$/.test(zip))&&
  Array.isArray(buyer.types)&&buyer.types.length<=types.length&&buyer.types.every(type=>types.includes(type))&&
  ["unknown","standard","major"].includes(buyer.repairTolerance);
}

function valid(data){
 return data&&validBuyBox(data.buyBox)&&Array.isArray(data.buyers)&&data.buyers.length<=200&&data.buyers.every(validBuyer)&&
  Array.isArray(data.passed)&&data.passed.length<=500&&data.passed.every(key=>str(key,250)&&/^[a-z0-9]+$/.test(key));
}

export default {fetch(req){
 return protect(req,async({c,access,user})=>{
  const path="/rest/v1/deal_workspace?owner_id=eq."+encodeURIComponent(user);
  const request=(query,init)=>sb(c,path+query,access,init);
  if(req.method==="GET"){
   const [row]=await request("&select=revision,data");
   return json(row||{revision:0,data:{buyBox:null,buyers:[],passed:[]}});
  }
  if(req.method!=="PUT")return json({error:"Method not allowed."},405);
  const b=await req.json();
  if(!Number.isInteger(b.revision)||b.revision<0||!valid(b.data))return json({error:"Check the workspace fields and try again."},400);
  const init={headers:{Prefer:"return=representation"},body:JSON.stringify({data:b.data,revision:b.revision+1})};
  try{
   const rows=await (b.revision===0?sb(c,"/rest/v1/deal_workspace",access,{
    ...init,method:"POST",body:JSON.stringify({owner_id:user,revision:1,data:b.data})
   }):request("&revision=eq."+b.revision,{...init,method:"PATCH"}));
   if(rows?.length)return json({revision:rows[0].revision,data:rows[0].data});
  }catch(error){if(error.status!==409)throw error;}
  return json({error:"Workspace changed in another tab. Reload before editing."},409);
 });
}};
