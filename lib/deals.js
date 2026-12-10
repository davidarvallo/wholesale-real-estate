export const stages = ["New","Researching","Qualified","Offer prepared","Under contract","Buyer review","Closing","Closed","Passed"];
export const empty = {sourceUrl:"",stage:"New",asking:null,sqft:0,arv:null,repairs:null,closingCosts:0,holdingCosts:0,resaleCosts:0,investorProfit:30000,fee:15000,openingDiscount:10,notes:"",arvSource:"",repairSource:"",comps:[],seller:{name:"",contact:"",verified:false,notes:""},buyers:[],nextStep:"Verify property details and comparable sales.",deadline:"",provider:null};
export function isManufactured(d){
 const record=Array.isArray(d.provider?.record)?d.provider.record[0]:d.provider?.record;
 return /manufactured|mobile home/i.test(record?.propertyType||d.provider?.valuation?.propertyType||"");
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
