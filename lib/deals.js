export const stages = ["New","Researching","Qualified","Offer prepared","Under contract","Buyer review","Closing","Closed","Passed"];
export const empty = {sourceUrl:"",stage:"New",asking:null,sqft:0,arv:null,repairs:null,closingCosts:0,holdingCosts:0,resaleCosts:0,investorProfit:30000,fee:15000,openingDiscount:10,notes:"",arvSource:"",repairSource:"",comps:[],seller:{name:"",contact:"",verified:false,notes:""},buyers:[],nextStep:"Verify property details and comparable sales.",deadline:"",provider:null};
export function isManufactured(d){
 const record=Array.isArray(d.provider?.record)?d.provider.record[0]:d.provider?.record;
 return /manufactured|mobile home/i.test(record?.propertyType||d.provider?.valuation?.propertyType||d.listingPropertyType||"");
}
export function evaluate(d){
 if(isManufactured(d)&&(!["owned","leased"].includes(d.landStatus)||d.arv===null||!d.arvSource?.trim())) {
  return {arv:null,compArv:null,buyerCeiling:null,maxOffer:null,opening:null,spread:null};
 }
 const rates=d.comps.filter(c=>c.renovated&&c.source&&c.soldDate&&c.price>0&&c.sqft>0).map(c=>c.price/c.sqft).sort((a,b)=>a-b);
 const compArv=!isManufactured(d)&&rates.length>=3&&d.sqft>0?Math.round((rates[Math.floor((rates.length-1)/2)]+rates[Math.floor(rates.length/2)])/2*d.sqft):null;
 const arv=d.arv??compArv;
 if(arv===null||d.repairs===null)return {arv,compArv,buyerCeiling:null,maxOffer:null,opening:null,spread:null};
 const buyerCeiling=Math.round(arv-d.repairs-d.closingCosts-d.holdingCosts-d.resaleCosts-d.investorProfit);
 const maxOffer=buyerCeiling-d.fee;
 return {arv,compArv,buyerCeiling,maxOffer,opening:Math.max(0,Math.round(maxOffer*(1-d.openingDiscount/100))),spread:d.asking===null?null:buyerCeiling-d.asking};
}

// Use the same manufactured-home gate as the deal worksheet. A market
// valuation is not after-repair evidence and must never feed the 70% rule.
export function supportedOfferArv(d){
 const {arv,compArv}=evaluate(d);
 if(!Number.isFinite(arv)||arv<=0)return null;
 if(d.arv!=null)return d.arvSource?.trim()?{value:arv,source:"Entered ARV with evidence"}:null;
 return compArv===arv?{value:arv,source:"Renovated sold comps"}:null;
}

export function propertyKey(address){
 return String(address||"").toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,250);
}
export function buyerFit(buyer,address,deal){
 if(!buyer.qualified||buyer.status==="passed")return "unqualified";
 const state=address.match(/,\s*([A-Z]{2})(?:\s+\d{5}(?:-\d{4})?)?\s*$/i)?.[1]?.toUpperCase();
 const zip=address.match(/\b(\d{5})(?:-\d{4})?\s*$/)?.[1];
 const type=deal.listingPropertyType;
 const asking=Number.isFinite(deal.asking)&&Number.isFinite(deal.fee)?deal.asking+deal.fee:null;
 const severity=deal.listingRepairSeverity;
 if((buyer.state&&state&&buyer.state!==state)||(buyer.zips.length&&zip&&!buyer.zips.includes(zip))||
    (buyer.types.length&&type&&!buyer.types.includes(type))||
    (asking!==null&&((buyer.minPrice!==null&&asking<buyer.minPrice)||(buyer.maxPrice!==null&&asking>buyer.maxPrice)))||
    (severity==="major"&&buyer.repairTolerance==="standard"))return "mismatch";
 if((!buyer.state&&!buyer.zips.length)||(buyer.state&&!state)||(buyer.zips.length&&!zip)||!buyer.types.length||
    !type||asking===null||buyer.maxPrice===null||!severity||buyer.repairTolerance==="unknown")return "review";
 return "match";
}

export function dealBlockers(d){
 const blocks=[];
 if(d.listingLandStatus==="leased"||isManufactured(d)&&d.landStatus==="leased")
  blocks.push("The listing is on leased land. Verify what transfers and whether a buyer can take over the lease.");
 if(isManufactured(d)&&!["owned","leased"].includes(d.landStatus))
  blocks.push("Manufactured home land status is unverified.");
 const valuation=evaluate(d);
 if(valuation.arv===null||d.arv!==null&&!d.arvSource?.trim())
  blocks.push("After-repair value needs comparable closed sales or documented valuation evidence.");
 if(d.repairs===null||!d.repairSource?.trim())
  blocks.push("Repair scope and cost need supporting evidence.");
 if(valuation.spread!==null&&valuation.spread<d.fee)
  blocks.push(valuation.spread<0?"At asking price, the current numbers exceed the buyer ceiling.":"At asking price, the current margin falls short of the target assignment fee.");
 if(!d.seller?.verified)
  blocks.push("Seller ownership or authority still needs verification.");
 return blocks;
}

export function parseBuyerCsv(input){
 if(typeof input!=="string"||input.length>200000)throw Error("Use a buyer CSV smaller than 200 KB.");
 const rows=[];
 let row=[],cell="",quoted=false,closed=false;
 for(let i=0;i<input.length;i++){
  const ch=input[i];
  if(quoted){
   if(ch==='"'&&input[i+1]==='"'){cell+='"';i++;}
   else if(ch==='"'){quoted=false;closed=true;}
   else cell+=ch;
  }else if(ch==='"'&&!cell&&!closed){quoted=true;}
  else if(ch===","||ch==="\r"||ch==="\n"){
   row.push(cell.trim());cell="";closed=false;
   if(ch!==","){
    if(row.some(Boolean))rows.push(row);
    row=[];
    if(ch==="\r"&&input[i+1]==="\n")i++;
   }
  }else{
   if(ch==='"'||closed)throw Error("Check quoted fields in the CSV.");
   if(ch!=="\uFEFF"||i!==0)cell+=ch;
  }
 }
 if(quoted)throw Error("A quoted CSV field is unfinished.");
 row.push(cell.trim());
 if(row.some(Boolean))rows.push(row);
 const headers=rows.shift()?.map(value=>value.toLowerCase());
 if(!headers?.includes("name")||new Set(headers).size!==headers.length)throw Error("Use the template with a single name column.");
 if(!rows.length||rows.length>200)throw Error("Choose a CSV with 1 to 200 buyers.");
 return rows.map((values,i)=>{
  const fail=()=>{throw Error("Check the name, ZIPs, state, and maximum price on data row "+(i+1)+".");};
  if(values.length!==headers.length)fail();
  const cols=Object.fromEntries(headers.map((key,j)=>[key,values[j]]));
  const state=(cols.state||"").toUpperCase();
  const zips=[...new Set((cols.zips||"").split(/[ ,;]+/).filter(Boolean))];
  const maxPrice=cols.max_price?Number(cols.max_price.replace(/[$,]/g,"")):null;
  if(!cols.name||cols.name.length>160||(cols.contact||"").length>240||(cols.notes||"").length>1000||
    (state&&!/^[A-Z]{2}$/.test(state))||zips.length>25||zips.some(zip=>!/^\d{5}$/.test(zip))||
    (maxPrice!==null&&(!Number.isFinite(maxPrice)||maxPrice<0||maxPrice>100000000)))fail();
  return {name:cols.name,contact:cols.contact||"",state,zips,minPrice:null,maxPrice,types:[],repairTolerance:"unknown",qualified:false,status:"new",followUp:"",notes:cols.notes||""};
 });
}

export const contactChannels=["Phone","Email","SMS","In person","Other"];
export const contactParties=["Seller","Buyer","Agent","Title / escrow"];
export const contactOutcomes=["Attempted","Replied","Spoke","Follow-up scheduled","Opted out"];
export function isDateOnly(value){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+"T00:00:00Z");
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}

export function businessDay(now=new Date()){
 const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 const get=type=>parts.find(part=>part.type===type)?.value;
 return get("year")+"-"+get("month")+"-"+get("day");
}

export function upfrontExposure(inputs){
 const fields=["earnestAtRisk","inspection","other"];
 if(!inputs||!fields.every(key=>Number.isFinite(inputs[key])&&inputs[key]>=0))return null;
 return fields.reduce((total,key)=>total+inputs[key],0);
}

export function followUpQueue(properties,directory=[],today=businessDay()){
 const items=[];
 const add=(date,title,detail,id,destination)=>{
  if(isDateOnly(date)&&date<=today)items.push({date,title,detail,id,destination,overdue:date<today});
 };
 for(const row of properties){
  const d=row.data;
  if(["Closed","Passed"].includes(d.stage))continue;
  add(d.deadline,d.nextStep||"Deal deadline",row.address,row.id,"Deal analyzer");
  if(!d.seller?.doNotContact)add(d.seller?.followUp,"Seller follow-up",row.address,row.id,"People");
  for(const buyer of d.buyers||[]){
   if(buyer.status!=="Passed")add(buyer.followUp,"Buyer follow-up: "+buyer.name,row.address,row.id,"People");
  }
 }
 for(const buyer of directory){
  if(buyer.status!=="passed")add(buyer.followUp,"Directory buyer: "+buyer.name,buyer.state||"",buyer.id,"Buyers");
 }
 return items.sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title));
}
