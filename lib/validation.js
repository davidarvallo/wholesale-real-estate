import {stages,isDateOnly,contactChannels,contactParties,contactOutcomes,assignmentChecks,assignmentMilestones} from "./deals.js";
function validAssignmentTracker(t){
 if(!t||typeof t!=="object"||Array.isArray(t)||!t.checks||!t.milestones)return false;
 if(t.contractPrice!==null&&(!Number.isFinite(t.contractPrice)||t.contractPrice<0||t.contractPrice>100000000))return false;
 for(const [key] of assignmentChecks)if(typeof t.checks[key]!=="boolean")return false;
 return assignmentMilestones.every(([key])=>{
  const item=t.milestones[key];
  return item&&typeof item.done==="boolean"&&(item.date===""||isDateOnly(item.date))&&(!item.done||isDateOnly(item.date));
 });
}

export function validDeal(d){
 if(!d||typeof d!=="object"||!stages.includes(d.stage))return false;
 for(const k of ["asking","arv","repairs","sqft","closingCosts","holdingCosts","resaleCosts","investorProfit","fee","openingDiscount"]){
  const n=d[k]; if(n===null&&["asking","arv","repairs"].includes(k))continue;
  if(typeof n!=="number"||!Number.isFinite(n)||n<0||n>100000000)return false;
 }
 if(d.assignmentTracker!==undefined&&!validAssignmentTracker(d.assignmentTracker))return false;
 if(d.openingDiscount>100||!Number.isInteger(d.sqft))return false;
 for(const k of ["sourceUrl","notes","arvSource","repairSource","nextStep","deadline"])if(typeof d[k]!=="string"||d[k].length>10000)return false;
 if(!d.seller||typeof d.seller.name!=="string"||typeof d.seller.contact!=="string"||typeof d.seller.notes!=="string"||typeof d.seller.verified!=="boolean"||!Array.isArray(d.buyers)||!Array.isArray(d.comps)||d.comps.length>50||d.buyers.length>100)return false;
 if(!d.buyers.every(b=>b&&typeof b.name==="string"&&typeof b.contact==="string"&&typeof b.notes==="string"&&typeof b.verified==="boolean"&&(b.maxPrice===null||Number.isFinite(b.maxPrice)&&b.maxPrice>=0)))return false;
 if(d.seller.followUp!==undefined&&d.seller.followUp!==""&&!isDateOnly(d.seller.followUp))return false;
 if(d.seller.doNotContact!==undefined&&typeof d.seller.doNotContact!=="boolean")return false;
 if(d.upfrontRisk!==undefined&&(!d.upfrontRisk||!["earnestAtRisk","inspection","other"].every(k=>
  d.upfrontRisk[k]===null||(Number.isFinite(d.upfrontRisk[k])&&d.upfrontRisk[k]>=0&&d.upfrontRisk[k]<=100000000)
 )))return false;
 if(d.contactHistory!==undefined&&(!Array.isArray(d.contactHistory)||d.contactHistory.length>100||!d.contactHistory.every(entry=>
  entry&&isDateOnly(entry.date)&&contactChannels.includes(entry.channel)&&contactParties.includes(entry.party)&&
  contactOutcomes.includes(entry.outcome)&&typeof entry.notes==="string"&&entry.notes.length<=1500
 )))return false;
 return d.comps.every(c=>c&&typeof c.address==="string"&&typeof c.source==="string"&&typeof c.soldDate==="string"&&typeof c.renovated==="boolean"&&Number.isFinite(c.price)&&c.price>=0&&Number.isFinite(c.sqft)&&c.sqft>0);
}
