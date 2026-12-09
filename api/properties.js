import {empty} from "../lib/deals.js";
import {validDeal} from "../lib/validation.js";
import {json,protect,sb} from "../lib/backend.js";
const parse=r=>({id:r.id,address:r.address,revision:r.revision,updatedAt:r.updated_at,data:r.data});
export default {fetch(req){return protect(req,async({c,access,user})=>{
 const call=(query,init)=>sb(c,"/rest/v1/properties"+query,access,init);
 if(req.method==="GET")return json((await call("?select=*&order=updated_at.desc&limit=1000")).map(parse));
 if(!["POST","PUT"].includes(req.method))return json({error:"Method not allowed."},405);
 const b=await req.json();
 if(req.method==="POST"){
  if(typeof b.address!=="string"||b.address.trim().length<8||b.address.length>500)return json({error:"Enter a complete property address."},400);
  const address=b.address.trim(),address_key=address.toLowerCase().replace(/[^a-z0-9]/g,"");
  if(!address_key)return json({error:"Invalid address."},400);
  const data={...empty,sourceUrl:typeof b.sourceUrl==="string"?b.sourceUrl.slice(0,500):"",asking:Number.isFinite(b.asking)&&b.asking>=0?b.asking:null};
  await call("?on_conflict=owner_id,address_key",{method:"POST",headers:{Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify({owner_id:user,address,address_key,data})});
  const rows=await call("?address_key=eq."+encodeURIComponent(address_key)+"&select=*");
  return json(parse(rows[0]),201);
 }
 if(typeof b.id!=="string"||!/^[0-9a-f-]{36}$/i.test(b.id)||!Number.isInteger(b.revision)||!validDeal(b.data))return json({error:"Review invalid property fields."},400);
 const rows=await call("?id=eq."+b.id+"&revision=eq."+b.revision,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({data:b.data,revision:b.revision+1,updated_at:Date.now()})});
 return rows.length?json(parse(rows[0])):json({error:"The property changed. Reload before saving."},409);
})}};
