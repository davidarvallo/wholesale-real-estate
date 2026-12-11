// Off-market owner scan: ranks RentCast property records by motivated-seller signals.
// RentCast property records carry owner, occupancy, mailing address, sale and assessment
// data. They do not carry vacancy, tax delinquency, pre-foreclosure, liens or equity, so
// every signal here is a lead indicator to verify, never proof the owner will sell.

export const scanTypes={"Single Family":"Single family","Multi-Family":"2-4 units","Townhouse":"Townhouse","Condo":"Condo","Manufactured":"Manufactured","Any":"Any residential"};
const states=new Set("AK AL AR AZ CA CO CT DC DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN TX UT VA VT WA WI WV WY".split(" "));
const estatePattern=/\b(?:estate of|est of|heirs?|deceased|dec'?d|executor|executrix|administrator|personal representative|successor trustee)\b/i;
const trustPattern=/\b(?:trust|trustees?|tr)\b/i;
const institutionPattern=/\b(?:bank|federal national|fannie mae|freddie mac|federal home loan|secretary of housing|hud|mortgage|savings|credit union|n\.?a\.?)\b/i;

export function normalizeOwnerScan(input={}){
 const q=input&&typeof input==="object"?input:{};
 const state=typeof q.state==="string"&&states.has(q.state.trim().toUpperCase())?q.state.trim().toUpperCase():"";
 // RentCast city matching is case-sensitive: "los angeles" must be sent as "Los Angeles".
 const city=typeof q.city==="string"?q.city.trim().replace(/\s+/g," ").slice(0,100).toLowerCase().replace(/(^|[\s-])\p{L}/gu,m=>m.toUpperCase()):"";
 const zip=typeof q.zip==="string"&&/^\d{5}$/.test(q.zip.trim())?q.zip.trim():"";
 const propertyType=Object.hasOwn(scanTypes,q.propertyType)?q.propertyType:"Single Family";
 const yearsOwned=[0,5,10,15,20,25,30].includes(q.yearsOwned)?q.yearsOwned:10;
 const thisYear=new Date().getUTCFullYear();
 const maxYearBuilt=Number.isInteger(q.maxYearBuilt)&&q.maxYearBuilt>=1800&&q.maxYearBuilt<=thisYear?q.maxYearBuilt:null;
 return {state,city,zip,propertyType,yearsOwned,maxYearBuilt,absenteeOnly:q.absenteeOnly===true};
}

// Returns RentCast /v1/properties query parameters, or null when the area is too vague.
export function ownerScanParams(q){
 if(!q.zip&&!(q.city&&q.state))return null;
 const params=q.zip?{zipCode:q.zip}:{city:q.city,state:q.state};
 params.propertyType=q.propertyType==="Any"?"Single Family|Multi-Family|Townhouse|Condo|Manufactured":q.propertyType;
 if(q.yearsOwned>0)params.saleDateRange=Math.round(q.yearsOwned*365.25)+":*";
 if(q.maxYearBuilt)params.yearBuilt="*:"+q.maxYearBuilt;
 params.limit="500";
 return params;
}

function latest(map){
 const entries=Object.values(map&&typeof map==="object"?map:{}).filter(x=>x&&typeof x==="object");
 return entries.sort((a,b)=>(Number(b.year)||0)-(Number(a.year)||0))[0]||null;
}
const positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0?n:null;

export function scoreOwnerRecord(r,now=new Date()){
 if(!r||typeof r.formattedAddress!=="string"||!r.formattedAddress)return null;
 const signals=[];let score=0;
 const add=(points,text)=>{score+=points;signals.push(text);};
 const sold=r.lastSaleDate?Date.parse(r.lastSaleDate):NaN;
 const yearsOwned=Number.isFinite(sold)?Math.floor((now-sold)/(365.25*86400000)):null;
 if(yearsOwned!==null){
  if(yearsOwned>=30)add(3,"Owned "+yearsOwned+" years (likely high equity)");
  else if(yearsOwned>=20)add(2,"Owned "+yearsOwned+" years (likely high equity)");
  else if(yearsOwned>=10)add(1,"Owned "+yearsOwned+" years");
 }
 const names=Array.isArray(r.owner?.names)?r.owner.names.filter(n=>typeof n==="string").map(n=>n.trim()).filter(Boolean).slice(0,4):[];
 const joined=names.join(" · ");
 const mailing=r.owner?.mailingAddress&&typeof r.owner.mailingAddress==="object"?r.owner.mailingAddress:null;
 const mailingState=typeof mailing?.state==="string"?mailing.state.toUpperCase():"";
 const propertyState=typeof r.state==="string"?r.state.toUpperCase():"";
 const institution=institutionPattern.test(joined);
 if(r.ownerOccupied===false)add(2,"Absentee owner (does not live there)");
 if(mailingState&&propertyState&&mailingState!==propertyState)add(2,"Owner mailing address is out of state ("+mailingState+")");
 if(estatePattern.test(joined))add(3,"Owner name suggests an estate or heirs (possible probate)");
 else if(trustPattern.test(joined)&&!institution)add(1,"Held in a trust (check for a successor trustee)");
 if(institution)add(2,"Owned by a bank or agency (possible REO)");
 const built=positive(r.yearBuilt);
 if(built&&built<=1960)add(1,"Built "+built+" (older home, likely dated systems)");
 const assessment=latest(r.taxAssessments);
 const value=positive(assessment?.value),improvements=typeof assessment?.improvements==="number"?assessment.improvements:null;
 if(value&&improvements!==null&&improvements>=0&&improvements/value<0.3)add(1,"Structure assessed at "+Math.round(improvements/value*100)+"% of total value (possible tear-down or heavy rehab)");
 const tax=latest(r.propertyTaxes);
 return {
  address:r.formattedAddress,city:r.city||"",state:propertyState,zipCode:r.zipCode||"",county:r.county||"",
  propertyType:r.propertyType||"",bedrooms:positive(r.bedrooms),bathrooms:positive(r.bathrooms),squareFootage:positive(r.squareFootage),
  yearBuilt:built,lastSaleDate:Number.isFinite(sold)?new Date(sold).toISOString().slice(0,10):null,lastSalePrice:positive(r.lastSalePrice),yearsOwned,
  ownerOccupied:typeof r.ownerOccupied==="boolean"?r.ownerOccupied:null,ownerNames:names,ownerType:r.owner?.type||"",
  mailingAddress:typeof mailing?.formattedAddress==="string"?mailing.formattedAddress:"",
  assessedValue:value,annualTax:positive(tax?.total),signals,score
 };
}

export function rankOwnerRecords(raw,q,now=new Date()){
 if(!Array.isArray(raw))throw Error("Unexpected property record response.");
 const seen=new Set();
 return raw.map(r=>scoreOwnerRecord(r,now)).filter(lead=>{
  if(!lead||lead.score<2||(q.absenteeOnly&&lead.ownerOccupied!==false))return false;
  const key=lead.address.toLowerCase().replace(/[^a-z0-9]/g,"");
  if(seen.has(key))return false;
  seen.add(key);return true;
 }).sort((a,b)=>b.score-a.score||(b.yearsOwned??0)-(a.yearsOwned??0)).slice(0,60);
}
