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
