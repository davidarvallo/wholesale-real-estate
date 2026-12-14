const pages=["Overview","Properties","Discover","Deal analyzer","Calculators","People","Buyers","Pipeline","Documents","Learning","Settings"];
const symbols=["▦","⌂","⌕","▤","∑","♙","♧","▥","▧","◎","⚙"];
let usage=null;
let workspace=null,workspaceError="",showPassed=false,reviewLead=null,editingBuyer=null,buyerImport=[];
let rows=[],selected=null,draft=null,page="Overview",provider={rentcast:false,monthlyLimit:50},searchCity="",searchState="",marketState="",marketArea="",marketStatus="",marketOptions=null,searched=false,webLeads=[],webSearchStatus="",searchFilters={propertyType:"single_family",landStatus:"included",excludeMajor:true,repairs:[],zip:""},busy=false;
const $=id=>document.getElementById(id),esc=x=>String(x??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const money=n=>n==null?"—":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(n);
const num=v=>v.trim()===""?null:Number(v);
let sessionRefresh;
function restoreSession(){
 if(!sessionRefresh){
  const refresh=async()=>{
   const response=await fetch("/api/session",{method:"POST",body:new URLSearchParams({action:"refresh"})});
   return response.ok;
  };
  sessionRefresh=(navigator.locks?navigator.locks.request("wre-session-refresh",refresh):refresh())
   .catch(()=>false).finally(()=>{sessionRefresh=null;});
 }
 return sessionRefresh;
}
async function api(path,method="GET",body){
 const options={method,headers:{"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body)};
 let response=await fetch(path,options);
 if(response.status===401&&await restoreSession())response=await fetch(path,options);
 const result=await response.json();
 if(method==="POST"&&["/api/fixer-search","/api/research","/api/analysis"].includes(path))await refreshUsage();
 if(!response.ok)throw Error(result.error||"Request failed.");
 return result;
}
function banner(message,error=false){$("message").innerHTML=message?'<div class="alert '+(error?"error":"")+'">'+esc(message)+(message.includes("Sign in")?' <a href="/api/session" target="_top">Sign in</a>':"")+"</div>":"";}
function current(){return rows.find(p=>p.id===selected)}
function select(id,dest="Deal analyzer"){const p=rows.find(p=>p.id===id);if(!p)return;selected=id;draft=structuredClone(p.data);nav(dest)}
function safeListingUrl(value) {
 if(typeof value!=="string"||value.length>500)return "";
 try {
  const url=new URL(value.trim());
  return ["http:","https:"].includes(url.protocol)&&!url.username&&!url.password?url.href:"";
 } catch { return ""; }
}
function listingLink(address, direct, mlsNumber) {
 const url=safeListingUrl(direct);
 const query='"'+address+'" '+(mlsNumber?' MLS '+mlsNumber:" home for sale");
 const href=url||"https://www.google.com/search?"+new URLSearchParams({q:query});
 return '<a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+(url?"Open listing":"Find listing by address")+'</a>';
}
function discoveryCard(){
 return card("Find distressed deals",'<p>Scan off-market owners (absentee, long-time, estates, bank-owned) or search advertised fixers.</p><button class="secondary" data-nav="Discover">Open deal finder</button>');
}
const marketStates="AL:01:Alabama|AK:02:Alaska|AZ:04:Arizona|AR:05:Arkansas|CA:06:California|CO:08:Colorado|CT:09:Connecticut|DE:10:Delaware|DC:11:District of Columbia|FL:12:Florida|GA:13:Georgia|HI:15:Hawaii|ID:16:Idaho|IL:17:Illinois|IN:18:Indiana|IA:19:Iowa|KS:20:Kansas|KY:21:Kentucky|LA:22:Louisiana|ME:23:Maine|MD:24:Maryland|MA:25:Massachusetts|MI:26:Michigan|MN:27:Minnesota|MS:28:Mississippi|MO:29:Missouri|MT:30:Montana|NE:31:Nebraska|NV:32:Nevada|NH:33:New Hampshire|NJ:34:New Jersey|NM:35:New Mexico|NY:36:New York|NC:37:North Carolina|ND:38:North Dakota|OH:39:Ohio|OK:40:Oklahoma|OR:41:Oregon|PA:42:Pennsylvania|RI:44:Rhode Island|SC:45:South Carolina|SD:46:South Dakota|TN:47:Tennessee|TX:48:Texas|UT:49:Utah|VT:50:Vermont|VA:51:Virginia|WA:53:Washington|WV:54:West Virginia|WI:55:Wisconsin|WY:56:Wyoming".split("|").map(row=>row.split(":"));
const marketCache=new Map();
let marketRequest=0;
function marketPicker(){
 const options=(names,kind)=>names.map(name=>{
  const value=kind+":"+name;
  return '<option value="'+esc(value)+'" '+(marketArea===value?"selected":"")+'>'+esc(name)+'</option>';
 }).join("");
 const stateOptions=marketStates.map(([code,,name])=>'<option value="'+code+'" '+(marketState===code?"selected":"")+'>'+name+'</option>').join("");
 const areas=marketOptions?'<optgroup label="Cities and towns">'+options(marketOptions.places,"place")+'</optgroup><optgroup label="Counties">'+options(marketOptions.counties,"county")+'</optgroup>':"";
 const areaPicker=marketState?'<label class="field"><span>City or county</span><select id="market-area" name="area"><option value="">Entire state</option>'+areas+'</select></label>':"";
 const retry=marketStatus==="error"?'<button type="button" class="secondary" data-market-retry="1">Reload city and county choices</button>':"";
 return '<div class="grid2"><label class="field"><span>State</span><select id="market-state" name="state"><option value="">Nationwide</option>'+stateOptions+'</select></label>'+areaPicker+'</div>'+(marketStatus==="loading"?'<p role="status">Loading cities and counties…</p>':retry);
}
async function loadMarketOptions(state){
 const request=++marketRequest;
 const fips=marketStates.find(([code])=>code===state)?.[1];
 marketOptions=marketCache.get(state)||null;
 marketStatus=fips&&!marketOptions?"loading":"";
 if(page==="Discover")render();
 if(!fips||marketOptions)return;
 try{
  const data=await api("/api/markets?state="+fips);
  marketCache.set(state,data);
  if(request!==marketRequest)return;
  marketOptions=data;marketStatus="";
 }catch{
  if(request!==marketRequest)return;
  marketStatus="error";
 }
 if(page==="Discover")render();
}
const propertyLabels={single_family:"Single-family",townhouse:"Townhouse",multifamily:"Multifamily",manufactured:"Manufactured home"};
const repairLabels={roof:"Roof",deferred:"Deferred maintenance",rehab:"Full rehab",water:"Water damage",fire:"Fire damage",structural:"Foundation or structural"};
function filterValues(form){
 const values=new FormData(form);
 const result={zip:String(values.get("zip")||"").trim(),propertyType:values.get("propertyType"),landStatus:values.get("landStatus"),excludeMajor:values.has("excludeMajor"),priceCut:values.has("priceCut"),repairs:values.getAll("repairs")};
 for(const key of ["maxPrice","minBeds","minBaths","minSqft","minDays"])result[key]=num(values.get(key));
 return result;
}
function resetBuyBox(){
 return {propertyType:"single_family",landStatus:"included",excludeMajor:true,priceCut:false,repairs:[],zip:"",maxPrice:null,minBeds:null,minBaths:null,minSqft:null,minDays:null};
}
async function loadWorkspace(){
 try{workspace=await api("/api/workspace");workspaceError="";}
 catch{workspaceError="Saved buy box and buyer directory are temporarily unavailable.";}
}
async function saveWorkspace(data){
 if(!workspace)throw Error(workspaceError||"Workspace still loading.");
 workspace=await api("/api/workspace","PUT",{revision:workspace.revision,data});
 render();
}
function buyBoxControls(){
 if(!workspace)return workspaceError?'<p class="muted">'+esc(workspaceError)+'</p>':"";
 return '<div><button class="secondary" type="button" data-buy-box="save">Save as my buy box</button> '+(workspace.data.buyBox?'<button class="secondary" type="button" data-buy-box="load">Load my buy box</button> ':"")+'<button class="secondary" type="button" data-buy-box="reset">First Deal defaults</button></div>';
}
function reviewLeadRow(lead,index,passed){
 const saved=rows.find(row=>propertyKey(row.address)===propertyKey(lead.address));
 const button=saved?'<button class="secondary" data-select="'+esc(saved.id)+'">Open deal</button>':'<button class="secondary" data-web-lead="'+index+'">Save lead</button>';
 const review=reviewLead===index?'<p><strong>Check before spending a request</strong> Confirm the address, present condition, land conveyance and current asking price on the linked source.</p>':"";
 return '<div class="deal-row"><div><strong>'+esc(lead.address)+'</strong><small>'+money(lead.asking)+(lead.bedrooms?' · '+esc(lead.bedrooms)+' beds':'')+' · '+esc(propertyLabels[lead.propertyType]||"Residential")+'</small><small>Reported condition: '+esc(lead.conditionEvidence)+'</small>'+motivationDetails(lead)+'<small>'+listingLink(lead.address,lead.sourceUrl)+'</small>'+review+'</div><div><button class="secondary" data-review-lead="'+index+'">'+(review?"Hide review":"Review")+'</button> '+button+(workspace&&!saved?' <button class="secondary" data-pass-lead="'+index+'">'+(passed?"Restore lead":"Pass")+'</button>':"")+'</div></div>';
}
function propertyFilters(){
 const f=searchFilters;
 const choice=(name,options)=>'<select name="'+name+'">'+Object.entries(options).map(([value,label])=>'<option value="'+value+'" '+(f[name]===value?"selected":"")+'>'+label+'</option>').join("")+'</select>';
 const check=(name,label,value=null)=>'<label class="check"><input type="checkbox" name="'+name+'" '+(value?'value="'+value+'"':"")+' '+((value?f.repairs.includes(value):f[name])?"checked":"")+'>'+label+'</label>';
 const savedMax=workspace?.data.buyBox?.maxPrice;
 const hasSavedMax=Number.isInteger(savedMax)&&savedMax>0;
 const number=(name,label,value,suggestion)=>'<div class="filter-number">'+
  field(label,"filter-"+name,f[name],"number",'name="'+name+'" '+(name==="minBaths"?'step="0.5"':""))+
  '<button type="button" class="filter-suggestion" data-filter-value="'+value+'" data-filter-name="'+name+'" aria-label="'+esc("Set "+label.toLowerCase()+" to "+suggestion)+'">'+esc(suggestion)+'</button></div>';
 return '<details id="property-filter-details" open><summary>Property and condition filters</summary><div class="filter-scroll-wrap"><div id="property-filter-fields"><p class="muted filter-hint">Tap a starting value or enter your own. Leave a field blank to skip it.</p><div class="grid2"><label class="field"><span>Property type</span>'+choice("propertyType",propertyLabels)+'</label><label class="field"><span>Land</span>'+choice("landStatus",{included:"Land included",leased:"Leased lot"})+'</label>'+
 number("maxPrice","Maximum asking price",hasSavedMax?savedMax:350000,hasSavedMax?money(savedMax)+" saved":money(350000)+" example")+number("minBeds","Minimum bedrooms",3,"3 beds")+number("minBaths","Minimum bathrooms",2,"2 baths")+number("minSqft","Minimum square feet",1000,"1,000 sq ft")+number("minDays","Minimum days listed",30,"30 days")+'</div>'+
 '<div class="grid2">'+Object.entries(repairLabels).map(([key,label])=>check("repairs",label,key)).join("")+check("excludeMajor","Exclude major fire, foundation and structural damage")+check("priceCut","Require a recorded price cut")+'</div><p class="muted">Selected repair types match any choice. Other filters are required.</p></div><div id="property-filter-scrollbar" class="filter-scrollbar" role="scrollbar" aria-label="Scroll property filters" aria-controls="property-filter-fields" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0" hidden><span></span></div></div></details>';
}
function bindFilterScrollbar(previousTop){
 const fields=$("property-filter-fields"),bar=$("property-filter-scrollbar");
 if(!fields||!bar||typeof ResizeObserver!=="function")return;
 fields.parentElement.classList.add("filter-scroll-enhanced");
 const thumb=bar.firstElementChild;
 let drag=null;
 function sync(){
  const max=fields.scrollHeight-fields.clientHeight;
  bar.hidden=max<=0||!fields.clientHeight;
  if(bar.hidden)return;
  const progress=Math.max(0,Math.min(1,fields.scrollTop/max));
  const height=Math.min(bar.clientHeight,Math.max(44,bar.clientHeight*fields.clientHeight/fields.scrollHeight));
  thumb.style.height=height+"px";
  thumb.style.top=progress*(bar.clientHeight-height)+"px";
  bar.setAttribute("aria-valuenow",String(Math.round(progress*100)));
 }
 function move(clientY){
  const track=bar.getBoundingClientRect(),travel=track.height-thumb.offsetHeight;
  if(travel>0)fields.scrollTop=(clientY-track.top-drag.offset)/travel*(fields.scrollHeight-fields.clientHeight);
 }
 fields.scrollTop=previousTop;
 fields.addEventListener("scroll",sync,{passive:true});
 bar.addEventListener("pointerdown",e=>{
  if(!e.isPrimary||e.button!==0)return;
  const bounds=thumb.getBoundingClientRect(),onThumb=e.clientY>=bounds.top&&e.clientY<=bounds.bottom;
  drag={id:e.pointerId,offset:onThumb?e.clientY-bounds.top:bounds.height/2};
  bar.setPointerCapture(e.pointerId);
  if(!onThumb)move(e.clientY);
 });
 bar.addEventListener("pointermove",e=>{if(drag?.id===e.pointerId)move(e.clientY);});
 bar.addEventListener("lostpointercapture",e=>{if(drag?.id===e.pointerId)drag=null;});
 bar.addEventListener("keydown",e=>{
  const amount={ArrowUp:-40,ArrowDown:40,PageUp:-fields.clientHeight,PageDown:fields.clientHeight}[e.key];
  if(amount!==undefined)fields.scrollTop+=amount;
  else if(e.key==="Home")fields.scrollTop=0;
  else if(e.key==="End")fields.scrollTop=fields.scrollHeight;
  else return;
  e.preventDefault();
 });
 filterResize=new ResizeObserver(sync);
 filterResize.observe(fields);
 sync();
}
function sourceSearch(query){
 return esc("https://www.google.com/search?"+new URLSearchParams({q:query}));
}
function usageCard(){
 const counts=usage?'<dl><dt>In-site fixer searches</dt><dd>'+usage.fixer.used+' of '+usage.fixer.limit+' reserved · '+usage.fixer.remaining+' left</dd><dt>Shared property and AI research</dt><dd>'+usage.shared.used+' of '+usage.shared.limit+' reserved · '+usage.shared.remaining+' left</dd></dl>':'<p class="muted">Usage counters are currently unavailable.</p>';
 return card("Monthly request usage",counts+'<p class="muted">App reservations reset on the first day of each UTC month. Provider billing and allowances can differ. Free public search links use neither counter.</p>');
}
async function refreshUsage(){
 try{usage=await api("/api/usage");}
 catch{usage=null;}
}
function actionQueue(){
 const items=followUpQueue(rows,workspace?.data.buyers||[]);
 const list=items.slice(0,25).map(task=>'<div class="deal-row"><div><strong>'+esc(task.title)+'</strong><small>'+esc(task.detail)+' · '+esc(task.overdue?"Overdue "+task.date:"Due today")+'</small></div><button class="secondary" '+(task.destination==="Buyers"?'data-due-buyer':'data-due-deal')+'="'+esc(task.id)+'" data-due-page="'+esc(task.destination)+'">Open</button></div>').join("");
 return card("Due and overdue",list+(items.length>25?'<p class="muted">'+(items.length-25)+' additional tasks are due.</p>':"")||'<p class="muted">No follow-ups or deal deadlines due today.</p>');
}
function highestPotential() {
 return rows.filter(row => !["Closed","Passed"].includes(row.data.stage)).map(row => ({row,spread:dealWorkspaceMath(row.data).sellerCeiling===null?null:evaluate(row.data).spread}))
  .sort((a,b)=>(b.spread ?? -Infinity)-(a.spread ?? -Infinity)).slice(0,5).map(({row,spread}) =>
    '<div class="deal-row"><div><strong>'+esc(row.address)+'</strong><small>'+(
     spread===null?"Needs underwriting":money(spread)+" estimated assignment room at asking"
    )+'</small></div><button class="secondary" data-select="'+esc(row.id)+'">Analyze</button></div>').join("");
}
function nav(dest){page=dest;banner("");render();document.querySelector('.sidebar').classList.remove('open');if(!matchMedia("(prefers-reduced-motion: reduce)").matches)$("view").animate([{opacity:0,transform:"translateY(6px)"},{opacity:1,transform:"none"}],{duration:220,easing:"cubic-bezier(.2,.7,.2,1)"})}
function field(label,key,value,type="text",extra=""){return '<label class="field"><span>'+esc(label)+'</span><input type="'+type+'" data-key="'+key+'" value="'+esc(value??"")+'" '+(type==="number"?'min="0"':'')+' '+extra+'></label>'}
function stat(label,value,detail){return '<div class="card stat"><div class="stat-label">'+esc(label)+'</div><strong>'+esc(value)+'</strong><p>'+esc(detail)+'</p></div>'}
function heading(title,subtitle){return '<div class="heading"><div><h1>'+title+'</h1><p>'+subtitle+'</p></div></div>'}
function rowHTML(p){return '<button class="deal-row" data-select="'+p.id+'"><div class="deal-icon">⌂</div><div><strong>'+esc(p.address)+'</strong><small>'+esc(p.data.nextStep)+'</small></div><span class="badge">'+esc(p.data.stage)+'</span></button>'}
function card(title,content){return '<section class="card"><h2>'+title+'</h2>'+content+'</section>'}
function intake(){return '<form id="intake" class="intake"><div class="input-wrap"><input aria-label="Full property address" name="address" placeholder="Street address, city, state, ZIP" required minlength="8"></div><div class="input-wrap source"><input aria-label="Optional listing URL" name="url" placeholder="Listing URL (optional)"></div><button class="primary">＋ Add property</button></form>'}
function picker(){return '<div class="property-picker"><label>Selected property</label><select id="picker">'+rows.map(p=>'<option value="'+p.id+'" '+(p.id===selected?'selected':'')+'>'+esc(p.address)+'</option>').join("")+'</select><button class="primary" data-act="save">Save changes</button></div>'}
function promptEmpty(){return card("Add your first property",'<p class="muted">Submit a property address to build your initial deal.</p><button class="primary" data-nav="Properties">Add property</button>')}
// ---- Off-market owner scan (RentCast property records) ----
const scanTypeLabels={"Single Family":"Single family","Multi-Family":"2-4 units","Townhouse":"Townhouse","Condo":"Condo","Manufactured":"Manufactured","Any":"Any residential"};
let ownerScan={state:"CA",city:"",zip:"",propertyType:"Single Family",yearsOwned:15,maxYearBuilt:null,absenteeOnly:false},ownerLeads=[],ownerStatus="",listingLeads=[],listingStatus="";
function ownerScanValues(form){
 const v=new FormData(form),year=num(String(v.get("maxYearBuilt")||""));
 return {state:String(v.get("state")||""),city:String(v.get("city")||"").trim(),zip:String(v.get("zip")||"").trim(),propertyType:String(v.get("propertyType")||"Single Family"),
  yearsOwned:Number(v.get("yearsOwned")),maxYearBuilt:Number.isInteger(year)?year:null,absenteeOnly:v.has("absenteeOnly")};
}
function ownerScanCard(){
 const s=ownerScan;
 const states=marketStates.map(([code,,name])=>'<option value="'+code+'" '+(s.state===code?"selected":"")+'>'+name+'</option>').join("");
 const types=Object.entries(scanTypeLabels).map(([value,label])=>'<option value="'+esc(value)+'" '+(s.propertyType===value?"selected":"")+'>'+label+'</option>').join("");
 const years=[[0,"Any length"],[5,"5+ years"],[10,"10+ years"],[15,"15+ years"],[20,"20+ years"],[25,"25+ years"],[30,"30+ years"]].map(([value,label])=>'<option value="'+value+'" '+(s.yearsOwned===value?"selected":"")+'>'+label+'</option>').join("");
 return card("Off-market owner scan",'<p>Scans county property records for owners who are more likely to sell at a discount: absentee and out-of-state owners, long-time owners with likely high equity, estates and heirs, trusts, bank-owned homes and older houses. These homes are usually <strong>not listed for sale</strong>.</p>'+
 '<form id="owner-scan"><div class="grid3"><label class="field"><span>State</span><select name="state">'+states+'</select></label>'+
 '<label class="field"><span>City</span><input name="city" value="'+esc(s.city)+'" maxlength="100" placeholder="e.g. San Bernardino"></label>'+
 '<label class="field"><span>or ZIP code</span><input name="zip" value="'+esc(s.zip)+'" inputmode="numeric" maxlength="5" pattern="[0-9]{5}"></label>'+
 '<label class="field"><span>Property type</span><select name="propertyType">'+types+'</select></label>'+
 '<label class="field"><span>Owned at least</span><select name="yearsOwned">'+years+'</select></label>'+
 '<label class="field"><span>Built in or before (optional)</span><input name="maxYearBuilt" type="number" min="1800" max="2100" value="'+esc(s.maxYearBuilt??"")+'" placeholder="e.g. 1980"></label></div>'+
 '<label class="check"><input type="checkbox" name="absenteeOnly" '+(s.absenteeOnly?"checked":"")+'> Absentee owners only (owner does not live there)</label>'+
 '<div><button class="primary" name="mode" value="owners" '+(!provider.rentcast?"disabled":"")+'>Scan owners (1 RentCast request)</button> <button class="secondary" name="mode" value="listings" '+(!provider.rentcast?"disabled":"")+'>Scan foreclosure, short-sale and stale listings (1 request)</button></div></form>'+
 '<p class="muted">A ZIP code scan beats a whole city for big cities. Each scan reads up to 500 records and shows the strongest matches. These are signals to verify, not proof the owner will sell. RentCast has no vacancy, tax-default or pre-foreclosure data. Mailing addresses are public record and fit direct mail. Calling or texting owners needs Do-Not-Call and TCPA compliance first.</p>'+
 (provider.rentcast?"":'<p><strong>Connect RentCast in Settings to scan.</strong></p>'));
}
function ownerLeadRow(lead,index){
 const saved=rows.find(row=>propertyKey(row.address)===propertyKey(lead.address));
 const facts=[lead.propertyType,lead.bedrooms?lead.bedrooms+" bd":"",lead.bathrooms?lead.bathrooms+" ba":"",lead.squareFootage?lead.squareFootage.toLocaleString("en-US")+" sqft":"",lead.yearBuilt?"built "+lead.yearBuilt:""].filter(Boolean).join(" · ");
 const sale=lead.lastSaleDate?"Last sold "+lead.lastSaleDate+(lead.lastSalePrice?" for "+money(lead.lastSalePrice):""):"No sale date on record";
 const owner=lead.ownerNames.length?esc(lead.ownerNames.join(", "))+(lead.mailingAddress?' · mails to '+esc(lead.mailingAddress):""):"Owner not on record";
 return '<div class="deal-row"><div><strong>'+esc(lead.address)+'</strong> <span class="badge">Score '+esc(lead.score)+'</span><small>'+esc(facts)+'</small><small>'+esc(sale)+(lead.assessedValue?' · assessed '+money(lead.assessedValue):"")+'</small>'+
 '<small><strong>Signals:</strong> '+esc(lead.signals.join(" · "))+'</small><small><strong>Owner:</strong> '+owner+'</small></div>'+
 (saved?'<button class="secondary" data-select="'+esc(saved.id)+'">Open deal</button>':'<button class="secondary" data-owner-lead="'+index+'">Save lead</button>')+'</div>';
}
function listingLeadRow(l,index){
 const saved=rows.find(row=>propertyKey(row.address)===propertyKey(l.formattedAddress));
 return '<div class="deal-row"><div><strong>'+esc(l.formattedAddress)+'</strong><small>'+money(l.price)+(l.daysOnMarket!=null?' · '+esc(l.daysOnMarket)+' days on market':"")+(l.listingType?' · '+esc(l.listingType):"")+'</small><small><strong>Signals:</strong> '+esc((l.signals||[]).join(" · "))+'</small><small>'+listingLink(l.formattedAddress,l.listingUrl||l.sourceUrl,l.mlsNumber)+'</small></div>'+
 (saved?'<button class="secondary" data-select="'+esc(saved.id)+'">Open deal</button>':'<button class="secondary" data-listing-lead="'+index+'">Save lead</button>')+'</div>';
}
function ownerResults(){
 let h="";
 if(ownerStatus||ownerLeads.length)h+=card("Off-market owner leads",'<p class="muted">'+esc(ownerStatus)+'</p>'+ownerLeads.map(ownerLeadRow).join(""));
 if(listingStatus||listingLeads.length)h+=card("Distressed listings",'<p class="muted">'+esc(listingStatus)+'</p>'+listingLeads.map(listingLeadRow).join(""));
 return h;
}
async function saveScannedLead({address,sourceUrl="",asking=null,signals=[],sellerName="",sellerNotes="",note="",sqft=null,propertyType=""}){
 const p=await api("/api/properties","POST",{address,sourceUrl:safeListingUrl(sourceUrl),asking});
 rows=[p,...rows.filter(x=>x.id!==p.id)];
 select(p.id);
 draft.discoverySignals=signals.slice(0,10);
 if(sellerName&&!draft.seller.name)draft.seller.name=sellerName.slice(0,500);
 if(sellerNotes&&!draft.seller.notes.includes(sellerNotes))draft.seller.notes=[draft.seller.notes,sellerNotes].filter(Boolean).join("\n").slice(0,10000);
 if(note&&!draft.notes.includes(note))draft.notes=[draft.notes,note].filter(Boolean).join("\n").slice(0,10000);
 if(!draft.sqft&&Number.isInteger(sqft))draft.sqft=sqft;
 if(propertyType)draft.listingPropertyType=propertyType;
 await save();
 banner("Lead saved. Research it here to get a value estimate.");
}

// ---- Repair estimate and 70% rule ----
const rehabLevels=[["cosmetic","Cosmetic (paint, flooring, fixtures)",25],["moderate","Moderate (kitchen, baths, some systems)",50],["heavy","Heavy (roof, HVAC, electrical, plumbing)",85],["gut","Full gut / structural",125]];
function seventyRule(arv,repairs,fee,pct=70){
 if(!Number.isFinite(arv)||arv<=0||!Number.isFinite(repairs)||repairs<0)return null;
 const investor=Math.round(arv*pct/100-repairs);
 return {investor,seller:Number.isFinite(fee)?investor-fee:investor};
}
function repairEstimator(d){
 const sqft=d.sqft>0?d.sqft:null;
 const options=rehabLevels.map(([key,label,rate])=>'<option value="'+key+'" '+(d.rehabLevel===key?"selected":"")+'>'+esc(label)+' · $'+rate+'/sqft'+(sqft?' ≈ '+money(sqft*rate):"")+'</option>').join("");
 const basis=supportedOfferArv(d);
 const rule=basis?seventyRule(basis.value,d.repairs,d.fee):null;
 const status=basis?basis.source:("Add a supported after-repair value to see an offer ceiling."+(isManufactured(d)?" Confirm whether the land is owned or leased and enter ARV evidence.":""));
 return '<div class="grid2"><label class="field"><span>Repair estimate level</span><select id="rehab-level">'+options+'</select></label><div><button class="secondary" type="button" data-act="estimate-repairs" '+(sqft?"":"disabled")+'>Use this repair estimate</button><small>'+(sqft?"Rough estimate only. Get a contractor walkthrough before you offer.":"Enter subject square feet first.")+'</small></div></div>'+
 '<div class="result"><span>70% rule: most an investor pays (ARV × 70% − repairs)</span><strong>'+money(rule?.investor)+'</strong></div><div class="result"><span>Your max offer to the seller (after your fee)</span><strong>'+money(rule?.seller)+'</strong></div><p class="muted">'+esc(status)+'</p>';
}

// ---- Calculator suite ----
let calc={arv:300000,repairs:40000,pct:70,fee:10000,contract:150000,assign:165000,wholesaleCosts:1500,price:200000,down:20,rate:7,years:30,rent:2200,taxes:2400,insurance:1200,vacancy:5,maintenance:8,management:8,hoa:0,purchase:180000,rehab:45000,resale:300000,months:5,monthly:1500,buyClosing:2,sellClosing:8};
function calcResults(){
 const c=calc,n=v=>Number.isFinite(v)?v:0;
 const mao=n(c.arv)*n(c.pct)/100-n(c.repairs);
 const loan=n(c.price)*(1-n(c.down)/100),r=n(c.rate)/1200,months=n(c.years)*12;
 const pi=months?(r?loan*r/(1-Math.pow(1+r,-months)):loan/months):0;
 const opex=n(c.taxes)/12+n(c.insurance)/12+n(c.hoa)+n(c.rent)*(n(c.vacancy)+n(c.maintenance)+n(c.management))/100;
 const cashFlow=n(c.rent)-opex-pi,noi=(n(c.rent)-opex)*12,cashIn=n(c.price)*n(c.down)/100;
 const flipCost=n(c.purchase)*(1+n(c.buyClosing)/100)+n(c.rehab)+n(c.months)*n(c.monthly)+n(c.resale)*n(c.sellClosing)/100;
 const flipProfit=n(c.resale)-flipCost,flipCash=n(c.purchase)*(1+n(c.buyClosing)/100)+n(c.rehab)+n(c.months)*n(c.monthly);
 const out=(label,value)=>'<div class="result"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';
 const pct=v=>Number.isFinite(v)?v.toFixed(1)+"%":"—";
 return {
  offer:out("Most an investor pays",money(Math.round(mao)))+out("Your max offer to the seller",money(Math.round(mao-n(c.fee)))),
  wholesale:out("Your profit",money(Math.round(n(c.assign)-n(c.contract)-n(c.wholesaleCosts))))+out("Spread as % of contract",pct(n(c.contract)?(n(c.assign)-n(c.contract))/n(c.contract)*100:NaN)),
  rental:out("Mortgage payment (P&I)",money(Math.round(pi)))+out("Monthly cash flow",money(Math.round(cashFlow)))+out("Cap rate",pct(n(c.price)?noi/n(c.price)*100:NaN))+out("Cash-on-cash return",pct(cashIn?(cashFlow*12)/cashIn*100:NaN)),
  flip:out("Total cost",money(Math.round(flipCost)))+out("Profit",money(Math.round(flipProfit)))+out("Return on cash",pct(flipCash?flipProfit/flipCash*100:NaN))
 };
}
function calculatorPage(){
 const f=(key,label)=>'<label class="field"><span>'+esc(label)+'</span><input type="number" step="any" min="0" data-calc="'+key+'" value="'+esc(calc[key])+'"></label>';
 const r=calcResults();
 const box=(id,title,fields,note)=>card(title,'<div class="grid2">'+fields.map(([k,l])=>f(k,l)).join("")+'</div><div id="calc-'+id+'">'+r[id]+'</div><p class="muted">'+note+'</p>');
 return heading("Calculators","Quick numbers for any deal. Nothing here is saved.")+'<div class="grid2">'+
  box("offer","Max offer (70% rule)",[["arv","After-repair value (ARV)"],["repairs","Repair estimate"],["pct","Investor rule (%)"],["fee","Your assignment fee"]],"Most flippers pay no more than 70% of ARV minus repairs. In expensive California markets some buyers go to 75–80%.")+
  box("wholesale","Wholesale assignment profit",[["contract","Your contract price with the seller"],["assign","Price the investor pays"],["wholesaleCosts","Your costs (marketing, EMD fees)"]],"Before taxes. Confirm the contract allows assignment.")+
  box("rental","Rental cash flow",[["price","Purchase price"],["down","Down payment (%)"],["rate","Interest rate (%)"],["years","Loan term (years)"],["rent","Monthly rent"],["taxes","Property taxes per year"],["insurance","Insurance per year"],["hoa","HOA per month"],["vacancy","Vacancy (% of rent)"],["maintenance","Maintenance (% of rent)"],["management","Management (% of rent)"]],"For buy-and-hold buyers. Excludes closing costs and capital reserves.")+
  box("flip","Fix-and-flip profit",[["purchase","Purchase price"],["rehab","Rehab cost"],["resale","Resale price (ARV)"],["months","Months held"],["monthly","Holding cost per month"],["buyClosing","Buy closing costs (%)"],["sellClosing","Selling costs incl. agents (%)"]],"Shows what your end buyer earns, so you can price the deal for them.")+'</div>';
}
let filterResize;
function render(){
 const filterTop=$("property-filter-fields")?.scrollTop||0;
 const filtersOpen=$("property-filter-details")?.open??true;
 filterResize?.disconnect();
 filterResize=null;
 $("nav").innerHTML=pages.map((p,i)=>'<button class="nav '+(p===page?"active":"")+'" data-nav="'+p+'"><span style="font-size:20px;width:22px">'+symbols[i]+'</span>'+p+'</button>').join("");
 $("crumb").textContent="Workspace / "+page;$("status").textContent=provider.rentcast?"Data connected":"Data setup needed";
 let h="";
 const p=current(),c=draft?evaluate(draft):null;
 if(page==="Overview"){
  const active=rows.filter(x=>["Qualified","Offer prepared","Under contract","Buyer review","Closing"].includes(x.data.stage));
  h=heading("Deal command center","Find, evaluate and move properties through your wholesale pipeline.") +actionQueue()+'<section class="hero"><div class="hero-decoration"></div><div class="hero-content"><div class="eyebrow">PROPERTY INTAKE</div><h2>Every deal starts with an address.</h2><p>Check an address to start a deal, or browse for leads.</p>'+intake()+'<div class="deal-jumps"><button class="secondary" data-nav="Discover">Find deals</button></div></div></section><div class="stats">'+stat("Properties tracked",rows.length,"Your property portfolio")+stat("Active opportunities",active.length,"Qualified or in progress")+stat("Target fee pipeline",money(active.reduce((n,x)=>n+x.data.fee,0)),"Unrealized targets")+stat("Closed deals",rows.filter(x=>x.data.stage==="Closed").length,"Marked closed")+'</div><div class="dashboard-grid">'+card("Highest-potential saved deals",highestPotential()||'<div class="empty-state"><h3>No properties yet</h3><p>Add an address above to build your pipeline.</p></div>')+card("Action center",rows.slice(0,4).map(rowHTML).join("")+'<div class="action-item"><span class="action-circle amber"></span><div><strong>Property data '+(provider.rentcast?'connected':'setup')+'</strong><small>'+(provider.rentcast?'Live research available':'RentCast API key required')+'</small></div></div><button class="secondary full" data-nav="Settings">Review integrations</button>')+'</div>'+discoveryCard();
 } else if(page==="Properties"){
  h=heading("Properties","All submitted opportunities and research records.")+card("Add property",intake())+card("Saved properties",rows.length?rows.map(rowHTML).join(""):'<p class="muted">No saved properties yet.</p>');
 }else if(page==="Discover"){
  h=heading("Find distressed deals","Start with off-market owners in California, or any state. Then check advertised fixers.")+ownerScanCard()+ownerResults()+card("Advertised fixers (web search)",'<form id="discover">'+marketPicker()+field("ZIP code (optional)","filter-zip",searchFilters.zip,"text",'name="zip" inputmode="numeric" maxlength="5" pattern="[0-9]{5}"')+propertyFilters()+buyBoxControls()+'<button class="primary" name="mode" value="in-site">Find fixer leads</button> <button class="secondary" name="mode" value="public">Build free search links</button></form><p class="muted">Choose a state for a statewide search, or narrow it to a city or county. Nationwide samples multiple markets. In-site search uses the connected OpenAI account and is limited to 30 searches per UTC month. Free links remain available.</p>');
  h+=usageCard();
  if(searched){
   const market=[searchCity,searchState,searchFilters.zip].filter(Boolean).join(", ")||"United States";
   const searches=[
    ["Single-family fixers for sale",market+' "single family" house for sale ("fixer upper" OR "full rehab" OR "major repairs" OR "needs a new roof") -condo -manufactured'],
    ["County public sale and code records",market+' county (probate real estate sale OR tax deed auction OR vacant building code enforcement) official'],
    ["Local investor inventories",market+' real estate investor ("off market" OR "fix and flip") properties for sale']
   ];
   if(webSearchStatus||webLeads.length){
    const passed=new Set(workspace?.data.passed||[]);
    const results=webLeads.map((lead,i)=>({lead,i})).filter(({lead})=>showPassed||!passed.has(propertyKey(lead.address)));
    const hidden=webLeads.length-results.length;
    h+=card("Fixer leads",'<p class="muted">'+esc(webSearchStatus||"Review the listing for current availability and condition.")+'</p>'+
     (webLeads.some(lead=>passed.has(propertyKey(lead.address)))?'<button class="secondary" data-toggle-passed="1">'+(showPassed?"Hide passed leads":"Show passed leads ("+hidden+")")+'</button>':"")+
     results.map(({lead,i})=>reviewLeadRow(lead,i,passed.has(propertyKey(lead.address)))).join(""));

   }
   h+=card("Search sources",searches.map(([label,query])=>'<p><a target="_blank" rel="noopener noreferrer" href="'+sourceSearch(query)+'">'+esc(label)+'</a></p>').join("")+'<p class="muted">Review results on the original site. Save a promising address with its listing or record URL.</p><button class="secondary" data-nav="Properties">Save a shortlisted property</button>');
  }
  h+=card("Off-market research sources",'<p class="muted">Official research portals — manual access, not live feeds. Verify parcel, ownership, current sale status and authority before making an offer. Tax auctions are a separate acquisition strategy, not automatically assignable deals.</p><div class="deal-row"><div><strong>San Bernardino County</strong><small>Estate administration, tax sales and assessor records</small></div><div><a target="_blank" rel="noopener noreferrer" href="https://wp.sbcounty.gov/sheriff/divisions/public-administrator/">Estate administration</a> · <a target="_blank" rel="noopener noreferrer" href="https://www.sbcountyatc.gov/tax-collector">Tax collector</a> · <a target="_blank" rel="noopener noreferrer" href="https://arc.sbcounty.gov/public-records-request/">Assessor records</a></div></div><div class="deal-row"><div><strong>Riverside County</strong><small>Tax sale inventory and auction information</small></div><a target="_blank" rel="noopener noreferrer" href="https://countytreasurer.org/tax-collector/tax-sale-information">Tax sales</a></div><div class="deal-row"><div><strong>California</strong><small>Statewide public auction directory</small></div><a target="_blank" rel="noopener noreferrer" href="https://sco.ca.gov/ardtax_public_auction.html">Auction resources</a></div><p class="muted">Nationwide expansion: county probate notices, tax sales, code enforcement and authorized off-market feeds are not yet automated. Add an independently verified address and source URL in Properties.</p>');
 }else if(page==="Buyers")h=buyerDirectory();
 else if(page==="Calculators")h=calculatorPage();
 else if(page==="Pipeline")h=heading("Deal pipeline","Track each opportunity from research to closing.")+'<div class="pipeline">'+stages.map(s=>'<section class="card column"><h3>'+s+' <span class="badge">'+rows.filter(x=>x.data.stage===s).length+'</span></h3>'+rows.filter(x=>x.data.stage===s).map(rowHTML).join("")+'</section>').join("")+'</div>';
 else if(page==="Deal analyzer"||page==="People"||page==="Documents"){
  h=heading(page,p?esc(p.address):"Choose a property to begin.")+(p&&draft?picker():promptEmpty());
  if(p&&draft&&c&&page==="Deal analyzer"){
   h+=card("1. Deal summary",'<div id="deal-workspace-summary">'+workspaceSummary(draft)+'</div>');
   h+='<div class="dashboard-grid equal" id="deal-math">'+card("Valuation & renovation",'<div class="grid2">'+field("Asking price","asking",draft.asking,"number")+field("Subject square feet","sqft",draft.sqft,"number")+field("Value after repairs (blank to use comps)","arv",draft.arv,"number")+field("Estimated repairs","repairs",draft.repairs,"number")+'</div>'+field("ARV evidence","arvSource",draft.arvSource)+field("Repair evidence","repairSource",draft.repairSource)+'<div id="repair-estimator">'+repairEstimator(draft)+'</div>')+card("Offer economics",'<div class="grid2">'+[["Buyer closing costs","closingCosts"],["Holding costs","holdingCosts"],["Resale costs","resaleCosts"],["Investor profit target","investorProfit"],["Assignment fee","fee"],["Opening discount (%)","openingDiscount"]].map(([l,k])=>field(l,k,draft[k],"number")).join("")+'</div><div class="result"><span>Spread at asking price</span><strong id="spread">'+money(dealWorkspaceMath(draft).sellerCeiling===null?null:c.spread)+'</strong></div>')+'</div>';
   h+=card("Comparable sales",'<p class="muted">Three sourced, renovated sold comps are required for a comp estimate. Verify condition and similarity.</p>'+draft.comps.map((x,i)=>'<div class="deal-row"><div><strong>'+esc(x.address)+'</strong><small>'+money(x.price)+' · '+x.sqft+' sqft · '+esc(x.soldDate)+' · '+esc(x.source)+'</small></div><button class="secondary" data-comp-remove="'+i+'">Remove</button></div>').join("")+'<form id="comp"><div class="grid3">'+field("Address","comp-address","","text",'name="address" required')+field("Sold price","comp-price","","number",'name="price" required min="1"')+field("Square feet","comp-sqft","","number",'name="sqft" required min="1"')+field("Sold date","comp-date","","date",'name="soldDate" required')+field("Source","comp-source","","text",'name="source" required')+'<label class="check"><input type="checkbox" name="renovated"> Renovated condition verified</label></div><button class="secondary">＋ Add comp</button></form>');
   h+='<div id="deal-buyers">'+directoryMatches(p,draft)+'</div><div id="deal-paperwork">'+assignmentCard(draft)+'</div>';
   h+='<div id="deal-evidence"><div id="deal-snapshot">'+dealSnapshot(draft)+'</div>'+listingReview(p,draft)+blockerCard(draft)+upfrontCard(draft)+briefingCard(draft)+'</div>';
   h+=screeningCard(draft);
   h+=card("Property intelligence",'<button class="secondary" data-act="research" '+(!provider.rentcast?"disabled":"")+'>Research this property (up to 2 requests)</button><p class="muted">'+(draft.provider?'Data retrieved '+esc(draft.provider.fetchedAt):"No provider evidence stored. Connect RentCast or enter verified evidence manually.")+'</p>'+(draft.provider?'<details><summary>Raw provider data and comparable listings</summary><pre>'+esc(JSON.stringify(draft.provider,null,2))+'</pre></details><p class="muted">Provider market estimate must be reviewed before entering ARV.</p>':""));
   h+=outreachCard(p,draft);
   h+=card("Next decision",'<div class="grid2"><label class="field"><span>Stage</span><select data-key="stage">'+stages.map(s=>'<option '+(s===draft.stage?'selected':'')+'>'+s+'</option>').join("")+'</select></label>'+field("Next action","nextStep",draft.nextStep)+field("Deadline","deadline",draft.deadline,"date")+'</div><label class="field"><span>Research & negotiation notes</span><textarea rows="4" data-key="notes">'+esc(draft.notes)+'</textarea></label><button class="primary" data-act="save">Save deal</button>');
  }else if(p&&draft&&page==="People"){
   h+=contactDesk(p,draft,c)+directoryMatches(p,draft)+contactHistoryCard(draft);
   h+=card("Seller information",'<div class="grid2">'+field("Owner / seller","seller.name",draft.seller.name)+field("Authorized contact","seller.contact",draft.seller.contact)+'</div>'+field("Ownership & contact history","seller.notes",draft.seller.notes)+'<label class="check"><input type="checkbox" data-key="seller.verified" '+(draft.seller.verified?"checked":"")+'> Ownership verified</label><p class="muted">Skip tracing requires a provider.</p>');
   h+=card("Potential cash buyers",draft.buyers.map((x,i)=>'<div class="deal-row"><div><strong>'+esc(x.name)+'</strong><small>'+esc(x.contact)+' · '+money(x.maxPrice)+' · '+(x.verified?"Qualified":"Unverified")+'</small><small>'+esc(x.notes)+'</small>'+buyerStatusField(x,i)+'</div><span class="badge">'+(x.verified&&draft.asking!==null&&c.buyerCeiling!==null&&x.maxPrice!==null&&Math.min(x.maxPrice,c.buyerCeiling)>=draft.asking+draft.fee?"Possible match":"Needs review")+'</span><button class="secondary" data-buyer-remove="'+i+'">Remove</button></div>').join("")+'<form id="buyer"><div class="grid2">'+field("Name","buyer-name","","text",'name="name" required')+field("Business contact","buyer-contact","","text",'name="contact"')+field("Maximum purchase price","buyer-price","","number",'name="maxPrice"')+field("Criteria / verification","buyer-notes","","text",'name="notes"')+'</div><label class="check"><input name="verified" type="checkbox"> Buyer qualified</label><button class="secondary">＋ Add buyer</button></form><p class="muted">Add a buyer here or reuse a buyer from another deal above.</p><button class="primary" data-act="save">Save contact changes</button>');
  }else if(p&&draft&&page==="Documents"){
   h+=card("Preliminary offer worksheet",'<p class="muted">Planning worksheet for professional review. State-specific purchase and assignment agreements require reviewed templates.</p><pre class="document">'+esc(documentText())+'</pre><button class="primary" data-act="download" '+(!ready()?"disabled":"")+'>Download worksheet</button>');
  }
 }else if(page==="Learning")h=heading("Learning center","Learn each step while working on your deals.")+'<div class="grid2">'+[["Acquisition","Verify ownership and seller circumstances, then evaluate property evidence."],["Comps & ARV","Use similar recent closed sales and verify renovated condition."],["Offer economics","Subtract repairs, resale, holding, closing costs and investor profit from ARV. Reserve your target fee."],["Disposition","Verify buyer criteria, funding and current interest."],["Contracts & closing","Obtain local review of assignability, disclosures, deadlines, escrow and title."],["Follow-ups","Track agreed next steps, dates and permitted communications."]].map(([t,b])=>card(t,'<p>'+b+'</p>')).join("")+'</div>';
 else if(page==="Settings")h=heading("Settings & integrations","Your project configuration and development roadmap.")+usageCard()+'<div class="grid2">'+card("Project configuration",'<dl><dt>Market</dt><dd>Nationwide, US</dd><dt>Monthly target</dt><dd>$100</dd><dt>Automation</dt><dd>Maximum permitted</dd><dt>Sourcing</dt><dd>On-market + off-market (planned)</dd><dt>Property types</dt><dd>All; type-specific underwriting required</dd><dt>Assignment fee</dt><dd>Flexible by deal</dd><dt>Outreach</dt><dd>Automated permitted initial outreach and follow-ups (planned)</dd><dt>Languages</dt><dd>English and Spanish</dd><dt>Acquisition</dt><dd>Assignment-first; minimal upfront capital</dd><dt>Purchase ceiling</dt><dd>Based on deal economics</dd><dt>Buyer network</dt><dd>Build our network and discover new buyers</dd><dt>Discovery</dt><dd>Public source search; automatic scans paused</dd></dl>')+card("Data & automation",'<div class="integration"><strong>RentCast API</strong><span class="badge">'+(provider.rentcast?"Connected":"Key required")+'</span></div><div class="integration"><strong>Request cap</strong><span class="badge">'+provider.monthlyLimit+'/month (shared with AI)</span></div><div class="integration"><strong>AI deal briefing</strong><span class="badge">Available with OpenAI key</span></div>'+["Seller skip tracing","Cash buyer discovery","Contract templates and e-signature","Recurring search workflows"].map(x=>'<div class="integration"><strong>'+x+'</strong><span class="badge">Planned</span></div>').join(""))+'</div>'+card("Connect property data",'<p>Configure the server secret RENTCAST_API_KEY and set RENTCAST_MONTHLY_REQUEST_LIMIT to the provider plan. Set spending limits at the provider too.</p><a class="secondary" href="https://www.rentcast.io/api" target="_blank" rel="noreferrer">RentCast API</a>')+card("Development roadmap",'<p>1. Validate real property research and comps.<br>2. Add automated market scans and screening.<br>3. Build seller and cash buyer discovery.<br>4. Integrate AI negotiation, approvals and messages.<br>5. Add state-specific reviewed contracts, signing and closing.<br>6. Validate all workflows and cost limits.</p>');
 $("view").innerHTML=h;
 if($("property-filter-details"))$("property-filter-details").open=filtersOpen;
 bindFilterScrollbar(filterTop);
}

// Screening scenarios, deliberately not verified ARV or repair quotes.
const motivationLabels={price_reduction:"Price reduction",days_on_market:"Time on market",relisted:"Relisted",estate_sale:"Estate sale",seller_urgency:"Advertised urgency"};
function motivationDetails(lead){
 const reason=lead?.sellerReason;
 const signals=Array.isArray(lead?.motivationSignals)?lead.motivationSignals:[];
 return '<small><strong>Seller reason:</strong> '+(reason?'Listing says “'+esc(reason)+'”':"Not disclosed in the source")+'</small>'+
  (signals.length?'<small><strong>Motivation signals:</strong> '+signals.map(signal=>esc((motivationLabels[signal.kind]||"Listing signal")+": "+signal.evidence)).join(" · ")+'</small>':"");
}
function listingReview(p,d){
 const deal=evaluate(d);
 const fit=deal.spread===null?"Needs review. Check listing terms, condition, comparable closed sales and costs.":deal.spread>0?"Potential assignment room at asking: "+money(deal.spread)+". Compare with your fee target.":"Current inputs show no assignment room at asking.";
 const evidence=Array.isArray(d.discoverySignals)&&d.discoverySignals.length?'<p><strong>Why it surfaced</strong> '+esc(d.discoverySignals.join(" · "))+'</p>':"";
 const checks=isManufactured(d)||/manufactured|mobile home/i.test(d.listingPropertyType||"")?'<p>Confirm whether land is included, lot rent and park approval if applicable, and title status.</p>':"";
 const sellerListing=d.sellerListing?'<div class="deal-row"><div>'+motivationDetails(d.sellerListing)+'<small>'+listingLink(p.address,d.sellerListing.sourceUrl)+'</small></div></div>':"";
 return card("Listing and deal fit",'<p>'+listingLink(p.address,d.sourceUrl,d.listingMlsNumber)+(d.listingMlsNumber?' · MLS '+esc(d.listingMlsNumber):'')+'</p><p>'+esc(fit)+'</p>'+evidence+checks+sellerListing+'<label class="field"><span>Direct listing URL</span><input type="url" data-key="sourceUrl" value="'+esc(d.sourceUrl||"")+'" placeholder="Paste a listing you verified"></label><button class="secondary" data-act="save">Save listing link</button>');
}
const buyerStatuses=["New","Contacted","Interested","Ready to buy","Passed"];
function buyerStatusField(buyer,index){
 return '<label class="field"><span>Buyer status</span><select data-buyer-status="'+index+'">'+buyerStatuses.map(status=>'<option '+((buyer.status||"New")===status?"selected":"")+'>'+status+'</option>').join("")+'</select></label>'+field("Buyer follow-up","buyer-followup-"+index,buyer.followUp||"","date",'data-buyer-follow-up="'+index+'"');
}
function buyerDirectory(){
 const title=heading("Buyer directory","Store buying criteria once and match buyers to saved deals.");
 if(!workspace)return title+card("Buyer directory",'<p>'+esc(workspaceError||"Loading buyer directory…")+'</p>');
 const b=workspace.data.buyers.find(buyer=>buyer.id===editingBuyer)||{};
 const labels={new:"New",contacted:"Contacted",interested:"Interested",ready:"Ready to buy",passed:"Passed"};
 const select=(name,label,values)=>'<label class="field"><span>'+label+'</span><select name="'+name+'">'+Object.entries(values).map(([key,text])=>'<option value="'+key+'" '+(b[name]===key?"selected":"")+'>'+text+'</option>').join("")+'</select></label>';
 const input=(key,label,type="text",attributes="")=>field(label,"directory-"+key,b[key]??"",""+type,'name="'+key+'" '+attributes);
 const stateOptions=Object.fromEntries([["","Any state"],...marketStates.map(([code,,label])=>[code,label])]);
 const form='<form id="directory-buyer"><input type="hidden" name="id" value="'+esc(b.id||"")+'"><div class="grid2">'+input("name","Buyer name","text",'required maxlength="160"')+input("contact","Business contact","text",'maxlength="240"')+
 select("status","Status",labels)+input("followUp","Follow-up date","date")+select("state","Target state",stateOptions)+
 field("Target ZIPs, separated by commas","directory-zips",b.zips?.join(", ")||"","text",'name="zips" maxlength="175"')+
 input("minPrice","Minimum buyer price","number")+input("maxPrice","Maximum buyer price","number")+
 select("repairTolerance","Repair tolerance",{unknown:"Unknown",standard:"Standard fixer",major:"Major rehab accepted"})+
 input("closeDays","Days buyer needs to close","number",'max="365" step="1"')+input("notes","Criteria and verification notes","text",'maxlength="1000"')+'</div><div class="grid2">'+Object.entries(propertyLabels).map(([key,value])=>
 '<label class="check"><input type="checkbox" name="types" value="'+key+'" '+(b.types?.includes(key)?"checked":"")+'>'+value+'</label>').join("")+
 '<label class="check"><input type="checkbox" name="qualified" '+(b.qualified?"checked":"")+' > Buyer qualified</label><label class="check"><input type="checkbox" name="fundsVerified" '+(b.fundsVerified?"checked":"")+'> Funds verified</label></div><button class="primary">Save buyer</button></form>';
 const list=workspace.data.buyers.map(buyer=>'<div class="deal-row"><div><strong>'+esc(buyer.name)+'</strong><small>'+esc([labels[buyer.status],buyer.state,buyer.zips.join(", "),buyer.followUp?"Follow-up "+buyer.followUp:""].filter(Boolean).join(" · "))+'</small></div><button class="secondary" data-directory-edit="'+esc(buyer.id)+'">Edit buyer</button></div>').join("");
 const importPreview=buyerImport.length?'<p>'+buyerImport.length+' buyers ready to import as unqualified. Confirm their criteria before matching.</p><button class="primary" data-save-import="1">Import buyers</button> <button class="secondary" data-cancel-import="1">Cancel</button>':"";
 const template="data:text/csv;charset=utf-8,"+encodeURIComponent("name,contact,state,zips,max_price,notes\n");
 const importer=card("Import buyers from CSV",'<p><a download="buyer-import-template.csv" href="'+esc(template)+'">Download CSV template</a></p><form id="buyer-import"><label class="field"><span>Buyer CSV</span><input type="file" name="csv" accept=".csv,text/csv" required></label><button class="secondary">Preview import</button></form>'+importPreview);
 return title+importer+card("Saved buyers",list||'<p>No buyers saved yet.</p>')+card(b.id?"Edit buyer":"Add a buyer",form+(b.id?'<button class="secondary" data-directory-edit="">Add another buyer</button>':""));
}
function workspaceSummary(d){
 const math=dealWorkspaceMath(d),decision=dealWorkspaceDecision(d,math);
 const next=assignmentDates(d.assignmentTracker)[0];
 const metric=(label,value)=>'<div><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';
 const details=[
  ["After-repair value basis",math.basis?.source||"Not supported yet"],
  ["Repairs",money(d.repairs)],["Buyer closing costs",money(d.closingCosts)],
  ["Holding costs",money(d.holdingCosts)],["Resale costs",money(d.resaleCosts)],
  ["End buyer’s target profit",money(d.investorProfit)],["Your target assignment fee",money(d.fee)]
 ].map(([label,value])=>'<dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd>').join("");
 const range=math.downsideCeiling===null||math.sellerCeiling<=0?"":"<p>If repairs cost $10,000 more, the seller ceiling is <strong>"+(math.downsideCeiling>0?money(math.downsideCeiling):"not viable")+"</strong>.</p>";
 return '<div class="deal-verdict"><span class="badge">'+esc(decision.verdict)+'</span><p>'+esc(decision.reason)+' <strong>'+esc(decision.next)+'</strong></p></div>'+
  '<div class="deal-metrics">'+metric("Value after repairs",money(math.basis?.value))+metric("Buyer price ceiling",math.buyerCeiling>0?money(math.buyerCeiling):"—")+
  metric("Seller offer ceiling",math.sellerCeiling>0?money(math.sellerCeiling):"—")+metric("Target assignment fee",money(d.fee))+'</div>'+
  '<p class="muted">Planning estimates, not a firm offer. Check costs and repair evidence, including any zero amounts.</p>'+
  (next?'<p><strong>Next closing milestone:</strong> '+esc(next.label)+' · <time datetime="'+esc(next.date)+'">'+esc(next.date)+'</time></p>':'')+
  '<div class="deal-jumps"><a class="primary" href="#'+decision.target+'">Go to next step</a><a class="secondary" href="#deal-buyers">Find matching buyers</a><a class="secondary" href="#deal-paperwork">Track paperwork</a></div>'+
  '<details class="deal-details"><summary>Show the math</summary><dl>'+details+'</dl>'+range+
  (d.repairSource?.trim()?'<p class="muted">Repair evidence: '+esc(d.repairSource)+'</p>':'<p class="muted">Repair evidence not recorded.</p>')+
  '<a href="#deal-math">Edit amounts and evidence</a></details>';
}
function assignmentCard(d){
 const t=d.assignmentTracker||{},checks=t.checks||{},milestones=t.milestones||{};
 const checkList=assignmentChecks.map(([key,label])=>'<label class="check"><input type="checkbox" name="'+key+'" '+(checks[key]?"checked":"")+'>'+esc(label)+'</label>').join("");
 const dates=assignmentMilestones.map(([key,label])=>'<div class="deal-milestone">'+field(label+" date","assignment-"+key,milestones[key]?.date,"date",'name="'+key+'-date"')+
  '<label class="check"><input type="checkbox" name="'+key+'-done" '+(milestones[key]?.done?"checked":"")+'>'+esc(label)+' complete</label></div>').join("");
 return card("3. Paperwork & dates",'<p class="muted">Track paperwork you already have. Nothing is generated, signed, or sent here. Confirm applicable rules and approved forms before marketing or signing.</p><form id="assignment-tracker">'+
  field("Signed seller contract price (optional)","assignment-price",t.contractPrice,"number",'name="contractPrice" max="100000000" step="0.01"')+
  '<div class="deal-checks">'+checkList+'</div><div class="grid2">'+dates+'</div><button class="primary">Save paperwork and dates</button></form>');
}
function directoryMatches(property,d){
 if(!workspace)return card("2. Find matching buyers",'<p class="muted">'+esc(workspaceError||"Buyer directory is loading.")+'</p>');
 const matches=workspaceBuyerMatches(workspace.data.buyers,property.address,d);
 const statuses={new:"No interest recorded",contacted:"Contacted",interested:"Interested",ready:"Ready to buy"};
 const list=matches.slice(0,15).map(({buyer,needs,reasons})=>'<div class="deal-row deal-match"><div><strong>'+esc(buyer.name)+'</strong><small>'+esc(reasons.join(" · ")||"Criteria not confirmed")+'</small>'+
  (needs.length?'<small>Verify '+esc(needs.join(", "))+'</small>':"")+'<small>Directory: '+esc(statuses[buyer.status]||"No interest recorded")+
  ' · '+(buyer.fundsVerified?"Funds marked verified":"Funds not verified")+'</small></div><button class="secondary" data-directory-link="'+esc(buyer.id)+'">Link to deal</button></div>').join("");
 const linked=d.buyers||[];
 const linkedList=linked.map(b=>'<div class="deal-row"><div><strong>'+esc(b.name)+'</strong><small>Deal status: '+esc(b.status||"New")+'</small></div></div>').join("");
 const price=matches[0]||null;
 return card("2. Find matching buyers",'<p class="muted">Matches are screened against your buyer directory, not commitments. Linking never contacts a buyer.'+
  (price?.price!=null?" Price used for matching: "+esc(money(price.price))+" ("+esc(price.priceSource)+").":"")+'</p>'+
  (list||'<p>No unlinked buyers match the available criteria. Review your directory or the deal inputs.</p>')+
  (linkedList?'<h3>Linked to this deal</h3>'+linkedList:"")+
  '<div class="deal-jumps"><button class="secondary" data-nav="Buyers">Open buyer directory</button><button class="secondary" data-nav="People">Manage deal contacts</button></div>');
}
function blockerCard(d){
 const items=dealBlockers(d);
 return card("What could stop this deal?",items.length?'<ul>'+items.map(item=>'<li>'+esc(item)+'</li>').join("")+'</ul>':'<p>The basic checks are documented. Confirm title, current costs and closing terms before committing.</p>');
}
function upfrontCard(d){
 const risk=d.upfrontRisk||{};
 const total=upfrontExposure(risk);
 const fields=[["earnestAtRisk","Earnest money you could lose"],["inspection","Inspection and due diligence"],["other","Other nonrefundable costs"]];
 return card("Cash at risk before closing",'<form id="upfront-risk"><div class="grid3">'+fields.map(([key,label])=>field(label,"risk-"+key,risk[key],"number",'name="'+key+'" step="0.01" max="100000000"')).join("")+
 '</div><p class="muted">'+(total===null?"Enter a verified amount for each line. Use zero for costs that don’t apply.":"Estimated cash at risk: "+money(total))+'</p><button class="secondary">Save upfront costs</button></form>');
}
function contactHistoryCard(d){
 const options=values=>values.map(value=>'<option>'+esc(value)+'</option>').join("");
 const history=(d.contactHistory||[]).slice().reverse().map(entry=>'<div class="deal-row"><div><strong>'+esc(entry.party+" · "+entry.outcome)+'</strong><small>'+esc(entry.date+" · "+entry.channel)+'</small><small>'+esc(entry.notes)+'</small></div></div>').join("");
 const status=d.seller.doNotContact?'<p><strong>Seller marked do not contact.</strong></p>':"";
 return card("Contact history and follow-ups",status+'<form id="contact-history"><div class="grid2">'+
  '<label class="field"><span>Who</span><select name="party">'+options(contactParties)+'</select></label>'+
  '<label class="field"><span>Channel</span><select name="channel">'+options(contactChannels)+'</select></label>'+
  '<label class="field"><span>Outcome</span><select name="outcome">'+options(contactOutcomes)+'</select></label>'+
  '<label class="field"><span>Contact date</span><input name="date" type="date" required value="'+businessDay()+'"></label>'+
  '<label class="field"><span>Next seller follow-up</span><input name="followUp" type="date"></label></div>'+
  '<label class="field"><span>Notes</span><textarea name="notes" maxlength="1500" rows="3"></textarea></label><button class="primary">Log contact</button></form>'+
  '<div class="grid2">'+field("Scheduled seller follow-up","seller.followUp",d.seller.followUp,"date")+
  '<label class="check"><input type="checkbox" data-key="seller.doNotContact" '+(d.seller.doNotContact?"checked":"")+'> Do not contact seller</label></div><button class="secondary" data-act="save">Save follow-up settings</button>'+
  (history||'<p class="muted">No contact history for this deal yet.</p>'));
}
function outreachCard(property,d){
 const address=property.address;
 const seller="Hi, I’m looking at "+address+". Is it still available? Can you confirm what comes with the sale, what repairs are needed, and your preferred timeline? Thanks.";
 const sellerEs="Hola, me interesa la propiedad en "+address+". ¿Sigue disponible? ¿Podría confirmar qué incluye la venta, qué reparaciones necesita y cuál es su plazo ideal? Gracias.";
 const buyer="Hi, I’m reviewing a fixer at "+address+". Does this location and repair scope fit your buy box? If so, what price range and closing timeline would you consider? I can share the listing and verified details.";
 const buyerEs="Hola, estoy revisando una propiedad que necesita reparaciones en "+address+". ¿La ubicación y el alcance de las reparaciones encajan con sus criterios de compra? ¿Qué rango de precio y plazo de cierre consideraría?";
 const draftBox=(id,title,value)=>'<label class="field"><span>'+title+'</span><textarea id="'+id+'" rows="3" readonly>'+esc(value)+'</textarea></label><button class="secondary" data-copy-draft="'+id+'">Copy draft</button>';
 return card("Outreach drafts",'<details><summary>Seller and buyer messages in English and Spanish</summary>'+(d.seller.doNotContact?'<p>Seller marked do not contact.</p>':draftBox("seller-en","Seller · English",seller)+draftBox("seller-es","Seller · Spanish",sellerEs))+draftBox("buyer-en","Buyer · English",buyer)+draftBox("buyer-es","Buyer · Spanish",buyerEs)+'</details>');
}
function contactDesk(property,d,c){
 const location=property.address.split(",").slice(-2).join(",").trim();
 const state=property.address.match(/,\s*([A-Z]{2})(?:\s+\d{5}(?:-\d{4})?)?\s*$/i)?.[1]?.toUpperCase();
 const buyerKey=buyer=>String(buyer.contact||buyer.name).trim().toLowerCase();
 const known=new Set(d.buyers.map(buyerKey));
 const candidates=[];
 for(const row of rows){
  if(row.id===property.id||!state||row.address.match(/,\s*([A-Z]{2})(?:\s+\d{5}(?:-\d{4})?)?\s*$/i)?.[1]?.toUpperCase()!==state)continue;
  for(const buyer of row.data.buyers||[]){
   const key=buyerKey(buyer);
   if(!buyer.verified||known.has(key))continue;
   known.add(key);candidates.push({buyer,row});
  }
 }
 const buyerTarget=d.asking===null?null:d.asking+d.fee;
 candidates.sort((a,b)=>Number(b.buyer.maxPrice!==null&&b.buyer.maxPrice>=buyerTarget)-Number(a.buyer.maxPrice!==null&&a.buyer.maxPrice>=buyerTarget));
 const list=candidates.slice(0,12).map(({buyer,row})=>'<div class="deal-row"><div><strong>'+esc(buyer.name)+'</strong><small>Budget '+money(buyer.maxPrice)+' · Saved on '+esc(row.address)+'</small></div><button class="secondary" data-buyer-from="'+esc(row.id)+'" data-buyer-index="'+row.data.buyers.indexOf(buyer)+'">Link buyer</button></div>').join("");
 const buyerSearch=sourceSearch(location+' cash real estate investor association home buyers');
 const sellerSearch=sourceSearch('"'+property.address+'" listing agent county assessor parcel');
 return card("Seller and buyer research",'<p><a href="'+sellerSearch+'" target="_blank" rel="noopener noreferrer">Find listing agent or parcel records</a> · <a href="'+buyerSearch+'" target="_blank" rel="noopener noreferrer">Find local buyer and investor sources</a></p>'+
 (d.sellerListing?motivationDetails(d.sellerListing):"")+'<h3>Qualified buyers from your deals in this state</h3>'+
 (list||'<p class="muted">No additional qualified buyers saved for this state.</p>')+
 '<p class="muted">'+(buyerTarget===null||c.buyerCeiling===null?"Verify buyer budget, location and criteria before outreach.":"At your asking price and fee, the buyer price is "+money(buyerTarget)+". Confirm their criteria for this deal.")+'</p>');
}
function briefingCard(d){
 const briefing=d.aiBriefing;
 const groups=[["evidence","Property evidence"],["valuation","Value and offer analysis"],["risks","Risks and missing evidence"],["checklist","Due diligence"],["negotiation","Negotiation preparation"]];
 const content=briefing?.sections?'<p>'+esc(briefing.summary)+'</p><div class="grid2">'+groups.map(([key,title])=>{
  const items=briefing.sections[key];
  return Array.isArray(items)&&items.length?'<div><h3>'+title+'</h3><ul>'+items.map(item=>'<li>'+esc(item)+'</li>').join("")+'</ul></div>':"";
 }).join("")+'</div>':'<pre class="document">'+esc(briefing?.summary||"")+'</pre>';
 const next=briefing?.nextAction?'<p><strong>Suggested next action</strong> '+esc(briefing.nextAction)+'</p>':"";
 const land=isManufactured(d)?'<label class="field"><span>Verified land status</span><select data-key="landStatus">'+[["","Unknown"],["owned","Land included"],["leased","Leased lot / home only"]].map(([value,label])=>'<option value="'+value+'" '+((d.landStatus||"")===value?"selected":"")+'>'+label+'</option>').join("")+'</select></label><p class="muted">Verify against the listing or title documents. Use a manual ARV supported by closed manufactured-home sales with matching land status. Provider scenarios are disabled for manufactured homes.</p><button class="secondary" data-act="save">Save land status</button>':"";
 return card("AI research and next steps",'<button class="primary" data-act="ai" '+(!d.provider?"disabled":"")+'>'+(briefing?"Refresh AI briefing":"Generate AI briefing")+'</button>'+land+(briefing?'<p class="muted">Saved for this property · '+esc(briefing.generatedAt)+'</p>'+next+content:'<p class="muted">Generate the briefing to save property evidence, valuation notes, risks and next steps here.</p>'));
}
function dealSnapshot(d){
 const r=Array.isArray(d.provider?.record)?d.provider.record[0]:d.provider?.record,v=d.provider?.valuation,s=screening(d);
 const valid=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
 const asking=valid(d.asking)?d.asking:null, market=valid(v?.price)?v.price:null, gap=!isManufactured(d)&&asking!==null&&market!==null?asking-market:null;
 const moderate=s.scenarios.find(x=>x.label==="Moderate");
 const fee=typeof d.fee==="number"&&Number.isFinite(d.fee)&&d.fee>=0?d.fee:null;
 const max=moderate&&fee!==null?Math.max(0,moderate.ceiling-fee):null;
 const discount=typeof d.openingDiscount==="number"&&d.openingDiscount>=0&&d.openingDiscount<=100?d.openingDiscount:null;
 const opening=max!==null&&discount!==null?Math.floor(max*(1-discount/100)):null;
 const verdict=asking===null||max===null?"More evidence needed":asking>max?"Above illustrative seller ceiling":"Potential fit — verify before offering";
 const facts=[["Property type",r?.propertyType||"Unknown"],["Year built",r?.yearBuilt??"Unknown"],["Bedrooms / bathrooms",(r?.bedrooms??"—")+" / "+(r?.bathrooms??"—")],["Square feet",d.sqft??r?.squareFootage??"—"],["Asking price",money(asking)],["Provider market estimate",money(market)],["Provider value range",money(v?.priceRangeLow)+" to "+money(v?.priceRangeHigh)],["Asking vs market",gap===null?"—":money(gap)+" ("+((gap/market)*100).toFixed(1)+"%)"]];
 return card("Property decision summary",'<p><strong>'+esc(verdict)+'</strong></p><div class="grid2">'+facts.map(([k,val])=>'<div><span class="muted">'+esc(k)+'</span><p><strong>'+esc(val)+'</strong></p></div>').join("")+'</div>'+(moderate?'<h3>Illustrative moderate scenario — not a firm offer</h3><div class="grid2">'+[["Exit assumption (not ARV)",moderate.exit],["Repair allowance",moderate.repairs],["Combined cost allowance",moderate.costs],["Investor profit allowance",moderate.profit],["Buyer ceiling",moderate.ceiling],["Target assignment fee",fee],["Maximum seller price",max],["Illustrative opening price",opening]].map(([k,n])=>'<div><span class="muted">'+esc(k)+'</span><p><strong>'+money(n)+'</strong></p></div>').join("")+'</div>':"")+'<p class="muted">Calculated from saved property evidence and assumptions. Verified ARV, repair costs and actual offer figures remain separate; nothing is submitted or overwritten.</p>');
}
function screening(d){
 const v=d.provider?.valuation, r=Array.isArray(d.provider?.record)?d.provider.record[0]:d.provider?.record;
 const positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
 const value=positive(v?.price)?v.price:null, sqft=positive(d.sqft)?d.sqft:positive(r?.squareFootage)?r.squareFootage:null;
 const type=String(r?.propertyType||"Unknown"), residential=/^(single family|townhouse|condo|manufactured)$/i.test(type);
 if(isManufactured(d))return {value,type,scenarios:[],reason:"Manufactured home. Verify land status and use matching closed sales before estimating ARV or an offer."};
 if(!value||!sqft||!residential)return {value,type,scenarios:[],reason:"Comparable valuation, size or supported residential type missing. Land, multifamily and commercial require separate underwriting."};
 const low=positive(v.priceRangeLow)?Math.min(v.priceRangeLow,value):value*.9;
 const high=positive(v.priceRangeHigh)?Math.max(v.priceRangeHigh,value):value*1.1;
 const scenarios=[["Light",high,20],["Moderate",value,45],["Heavy",low,80]].map(([label,exit,rate])=>{
 const repairs=Math.round(sqft*rate),costs=Math.round(exit*.11),profit=Math.max(30000,Math.round(exit*.1)),ceiling=Math.floor(exit-repairs-costs-profit);
 return {label,exit:Math.round(exit),repairs,costs,profit,ceiling,fee:d.asking==null?null:Math.max(0,ceiling-d.asking)};
 });
 return {value,type,scenarios,reason:"Illustrative exit-price scenarios based on the provider market estimate, not verified renovated value. Repair rates ($20/$45/$80 per sqft) and 11% combined transaction/holding costs are editable planning assumptions, not quotes. Verify condition, comps, costs and buyer demand before offering."};
}
function screeningCard(d){
 const s=screening(d),v=d.provider?.valuation, comps=Array.isArray(v?.comparables)?v.comparables:[];
 return card("Automated preliminary screening",'<p><strong>Provider market estimate:</strong> '+money(s.value)+' · '+esc(s.type)+'</p><p class="muted">'+esc(s.reason)+'</p>'+ (s.scenarios.length?'<div class="grid3">'+s.scenarios.map(x=>'<div class="card"><h3>'+esc(x.label)+'</h3><p>Illustrative exit: '+money(x.exit)+'</p><p>Repair allowance: '+money(x.repairs)+'</p><p>Cost allowance: '+money(x.costs)+'</p><p>Investor profit: '+money(x.profit)+'</p><p>Buyer ceiling before fee: '+money(x.ceiling)+'</p><strong>Fee room at asking: '+money(x.fee)+'</strong></div>').join("")+'</div><p class="muted">Screening only. No offer is authorized or saved automatically.</p>':"")+(comps.length?'<details><summary>Provider comparable candidates ('+comps.length+')</summary>'+comps.slice(0,20).map(x=>'<p>'+esc(x.formattedAddress||"Address unavailable")+' · '+money(x.price)+' · '+esc(x.squareFootage||"—")+' sqft · '+esc(x.status||"Status unknown")+'</p>').join("")+'</details>':""));
}

function ready(){const c=evaluate(draft);return c.maxOffer!==null&&c.maxOffer>0&&draft.repairSource.trim()&&(draft.arv===null?c.compArv!==null:draft.arvSource.trim())}
function documentText(){const c=evaluate(draft);return ["PRELIMINARY OFFER WORKSHEET — FOR REVIEW ONLY","Property: "+current().address,"Seller: "+(draft.seller.name||"To be verified"),"Opening offer: "+money(c.opening),"Maximum seller offer: "+money(c.maxOffer),"Target assignment fee: "+money(draft.fee),"ARV evidence: "+(draft.arvSource||"Selected renovated comps"),"Repair evidence: "+draft.repairSource,"Proposed terms for professional review: price, inspection, earnest money, assignment rights, disclosures, closing date, title review.","Obtain attorney-reviewed local documents and authorization before execution."].join("\n\n")}
async function save(d=draft,p=current()){
 if(!p||!d)return;
 const r=await api("/api/properties","PUT",{id:p.id,revision:p.revision,data:d});
 rows=rows.map(x=>x.id===r.id?r:x);
 if(selected===r.id){draft=structuredClone(r.data);render();banner("Changes saved.");}
}
async function collect(){
 const property=current();
 if(!property||!draft)return;
 const data=draft;
 const r=await api("/api/research","POST",{kind:"property",address:property.address});
 const record=Array.isArray(r.record)?r.record[0]:r.record;
 data.provider={record:r.record,valuation:r.valuation,fetchedAt:r.fetchedAt};
 if(record){
  if(!data.sqft&&Number.isFinite(record.squareFootage))data.sqft=record.squareFootage;
  if(!data.seller.name&&Array.isArray(record.owner?.names))data.seller.name=record.owner.names.join(", ");
 }
 if(data.stage==="New")data.stage="Researching";
 await save(data,property);
 if(selected===property.id)banner(r.warning?"Research saved. "+r.warning:"Property research saved.");
}
async function add(address,sourceUrl="",lead=null){
 const p=await api("/api/properties","POST",{address,sourceUrl:safeListingUrl(sourceUrl),asking:lead?.asking??null});
 rows=[p,...rows.filter(x=>x.id!==p.id)];
 select(p.id);
 if(lead){
  draft.sellerListing={sellerReason:lead.sellerReason??null,motivationSignals:lead.motivationSignals||[],sourceUrl:safeListingUrl(sourceUrl)};
  if(lead.propertyType)draft.listingPropertyType=lead.propertyType;
  if(lead.landStatus)draft.listingLandStatus=lead.landStatus;
  if(!draft.sqft&&lead.sqft)draft.sqft=lead.sqft;
  draft.listingRepairSeverity=lead.complex?"major":"standard";
  const note="Listing-reported condition: "+lead.conditionEvidence;
  const notes=[draft.notes,note].filter(Boolean).join("\n");
  draft.sourceUrl=safeListingUrl(draft.sourceUrl)||safeListingUrl(sourceUrl);
  if(!String(draft.notes||"").includes(note)&&notes.length<=10000)draft.notes=notes;
  await save();
 }
 banner("Property saved.");
}
async function run(fn){if(busy)return;busy=true;document.body.classList.add("is-busy");$("view").setAttribute("aria-busy","true");try{await fn()}catch(e){banner(e.message,true)}finally{busy=false;document.body.classList.remove("is-busy");$("view").removeAttribute("aria-busy")}}
document.addEventListener("click",e=>{
 const b=e.target.closest("button");if(!b)return;
 if(b.dataset.nav){nav(b.dataset.nav);return}if(b.dataset.select){select(b.dataset.select);return}
 if(b.dataset.dueDeal){select(b.dataset.dueDeal,b.dataset.duePage);return;}
 if(b.dataset.dueBuyer){editingBuyer=b.dataset.dueBuyer;nav("Buyers");return;}

 if(b.dataset.filterName){
  const input=b.form?.elements.namedItem(b.dataset.filterName);
  if(input){
   input.value=b.dataset.filterValue;
   input.dispatchEvent(new Event("change",{bubbles:true}));
  }
  return;
 }
 if(b.dataset.buyBox){
  if(b.dataset.buyBox==="save"){const filters=filterValues(b.form);searchFilters=filters;run(()=>saveWorkspace({...workspace.data,buyBox:filters}));}
  else{searchFilters=b.dataset.buyBox==="load"&&workspace?.data.buyBox?structuredClone(workspace.data.buyBox):resetBuyBox();render();}
  return;
 }
 if(b.dataset.togglePassed){showPassed=!showPassed;render();return;}
 if(b.dataset.reviewLead!==undefined){const i=Number(b.dataset.reviewLead);reviewLead=reviewLead===i?null:i;render();return;}
 if(b.dataset.passLead!==undefined){
  const lead=webLeads[Number(b.dataset.passLead)];
  if(lead&&workspace)run(()=>{const key=propertyKey(lead.address);const passed=new Set(workspace.data.passed);if(passed.has(key))passed.delete(key);else passed.add(key);return saveWorkspace({...workspace.data,passed:[...passed].slice(-500)});});
  return;
 }
 if(b.dataset.cancelImport){buyerImport=[];render();return;}
 if(b.dataset.saveImport)run(async()=>{
  if(!workspace||!buyerImport.length)return;
  const key=buyer=>buyer.contact.trim().toLowerCase()||buyer.name.trim().toLowerCase()+"|"+buyer.state;
  const seen=new Set(workspace.data.buyers.map(key));
  const additions=buyerImport.filter(buyer=>{const id=key(buyer);if(seen.has(id))return false;seen.add(id);return true;});
  if(workspace.data.buyers.length+additions.length>200)throw Error("Import would exceed the 200-buyer limit.");
  if(additions.length)await saveWorkspace({...workspace.data,buyers:[...workspace.data.buyers,...additions.map(buyer=>({...buyer,id:crypto.randomUUID()}))]});
  buyerImport=[];render();banner(additions.length+" buyers imported. Existing contacts skipped.");
 });
 if(b.dataset.directoryEdit!==undefined){editingBuyer=b.dataset.directoryEdit||null;render();return;}
 if(b.dataset.directoryLink){
  const buyer=workspace?.data.buyers.find(item=>item.id===b.dataset.directoryLink);
  if(buyer&&draft)run(async()=>{
   if(draft.buyers.length>=100)throw Error("This deal has reached its buyer limit.");
   if(draft.buyers.some(item=>item.directoryId===buyer.id))return;
   draft.buyers.push({directoryId:buyer.id,name:buyer.name,contact:buyer.contact,maxPrice:buyer.maxPrice,notes:buyer.notes,verified:buyer.qualified,status:"New",followUp:buyer.followUp});
   await save();
  });
  return;
 }
 if(b.dataset.copyDraft){
  const box=$(b.dataset.copyDraft);
  if(box){box.select();if(navigator.clipboard)navigator.clipboard.writeText(box.value).then(()=>banner("Draft copied.")).catch(()=>banner("Draft selected. Use your browser’s Copy command."));}
  return;
 }
 if(b.dataset.ownerLead!==undefined){const l=ownerLeads[Number(b.dataset.ownerLead)];if(l)run(()=>saveScannedLead({address:l.address,signals:l.signals,sellerName:l.ownerNames.join(", "),sellerNotes:l.mailingAddress?"Owner mailing address (public record): "+l.mailingAddress:"",note:"Owner scan: "+(l.lastSaleDate?"last sold "+l.lastSaleDate+(l.lastSalePrice?" for "+money(l.lastSalePrice):""):"no sale date on record")+(l.ownerOccupied===false?" · absentee owner":""),sqft:l.squareFootage,propertyType:l.propertyType}));return}
 if(b.dataset.listingLead!==undefined){const l=listingLeads[Number(b.dataset.listingLead)];if(l)run(()=>saveScannedLead({address:l.formattedAddress,sourceUrl:l.listingUrl||l.sourceUrl||"",asking:Number.isFinite(l.price)&&l.price>0?l.price:null,signals:l.signals||[],note:"Listing scan: "+(l.signals||[]).join(" · "),sqft:Number.isInteger(l.squareFootage)?l.squareFootage:null,propertyType:l.propertyType||""}));return}
 if(b.dataset.act==="estimate-repairs"&&draft){const level=rehabLevels.find(([key])=>key===($("rehab-level")?.value||"moderate"));if(level&&draft.sqft>0){draft.rehabLevel=level[0];draft.repairs=Math.round(draft.sqft*level[2]);draft.repairSource="Rough estimate: "+level[1]+" at $"+level[2]+"/sqft × "+draft.sqft+" sqft. Verify with a contractor walkthrough.";render();banner("Repair estimate filled in. Save the deal to keep it.");}return}
 if(b.dataset.marketRetry){void loadMarketOptions(marketState);return}
 if(b.dataset.webLead!==undefined){const lead=webLeads[Number(b.dataset.webLead)];if(lead)run(()=>add(lead.address,lead.sourceUrl,lead));return}
 if(b.dataset.buyerFrom){run(async()=>{const source=rows.find(row=>row.id===b.dataset.buyerFrom);const buyer=source?.data.buyers?.[Number(b.dataset.buyerIndex)];if(!draft||!buyer||draft.buyers.length>=100)return;draft.buyers.push({...buyer});await save();});return}
 if(b.dataset.compRemove!==undefined){draft.comps.splice(Number(b.dataset.compRemove),1);render();return}if(b.dataset.buyerRemove!==undefined){draft.buyers.splice(Number(b.dataset.buyerRemove),1);render();return}
 if(b.dataset.act==="ai")run(async()=>{const p=current();if(!p)return;const id=p.id;if(JSON.stringify(draft)!==JSON.stringify(p.data))await save();if(selected!==id)return;banner("Generating AI briefing…");const a=await api("/api/analysis","POST",{id});if(selected!==id)return; if(current().revision!==a.revision)throw Error("Property changed; generate again.");draft.aiBriefing=a;await save();banner("AI briefing saved.");});if(b.dataset.act==="save")run(()=>save());if(b.dataset.act==="research")run(()=>collect());if(b.dataset.act==="download"&&ready()){const a=document.createElement("a");const url=URL.createObjectURL(new Blob([documentText()],{type:"text/plain"}));a.href=url;a.download="offer-worksheet.txt";a.click();URL.revokeObjectURL(url)}
});
document.addEventListener("input",e=>{
 if(e.target.dataset.calc){calc[e.target.dataset.calc]=Number(e.target.value);const r=calcResults();for(const id of Object.keys(r)){const box=$("calc-"+id);if(box)box.innerHTML=r[id];}return;}
 const el=e.target,k=el.dataset.key;if(!draft||!k||k.startsWith("comp-")||k.startsWith("buyer-")||k.startsWith("risk-")||["city","state"].includes(k))return;
 let value=el.type==="checkbox"?el.checked:el.type==="number"?num(el.value):el.value;
 if(el.type==="number"&&!["asking","arv","repairs"].includes(k))value=value??0;
 if(k.startsWith("seller."))draft.seller[k.split(".")[1]]=value;else draft[k]=value;
 if($("deal-snapshot"))$("deal-snapshot").innerHTML=dealSnapshot(draft);
 if($("spread"))$("spread").textContent=money(dealWorkspaceMath(draft).sellerCeiling===null?null:evaluate(draft).spread);
 const relevant=["asking","sqft","arv","arvSource","landStatus","repairs","repairSource","closingCosts","holdingCosts","resaleCosts","investorProfit","fee","stage"];
 if(relevant.includes(k)&&$("deal-workspace-summary")){
  const detail=$("deal-workspace-summary").querySelector("details")?.open;
  $("deal-workspace-summary").innerHTML=workspaceSummary(draft);
  if(detail)$("deal-workspace-summary").querySelector("details").open=true;
  if(["asking","fee"].includes(k)&&$("deal-buyers"))$("deal-buyers").innerHTML=directoryMatches(current(),draft);
 }
 if($("repair-estimator")&&["sqft","arv","arvSource","landStatus","repairs","fee"].includes(k)){
  const fresh=document.createElement("div");fresh.innerHTML=repairEstimator(draft);$("repair-estimator").replaceChildren(...fresh.childNodes);
 }
});
document.addEventListener("change",e=>{
 if(e.target.id==="picker")select(e.target.value,page);
 if(draft&&e.target.dataset.buyerStatus!==undefined){
  const buyer=draft.buyers[Number(e.target.dataset.buyerStatus)];
  if(buyer&&buyerStatuses.includes(e.target.value))buyer.status=e.target.value;
  return;
 }
 if(draft&&e.target.dataset.buyerFollowUp!==undefined){
  const buyer=draft.buyers[Number(e.target.dataset.buyerFollowUp)];
  if(buyer)buyer.followUp=e.target.value;
  return;
 }
 if(e.target.form?.id==="discover")searchFilters=filterValues(e.target.form);
 if(e.target.id==="market-state"){
  marketState=e.target.value;marketArea="";
  void loadMarketOptions(marketState);
 }
 if(e.target.id==="market-area")marketArea=e.target.value;
});
document.addEventListener("submit",e=>{
 e.preventDefault();const f=new FormData(e.target),id=e.target.id;
 if(id==="intake")run(()=>add(f.get("address"),f.get("url")));
 if(id==="buyer-import")run(async()=>{
  const file=f.get("csv");
  if(!file||typeof file.text!=="function"||file.size>200000)throw Error("Choose a buyer CSV under 200 KB.");
  buyerImport=parseBuyerCsv(await file.text());render();
 });
 if(id==="assignment-tracker")run(async()=>{
  if(!draft)return;
  const checks=Object.fromEntries(assignmentChecks.map(([key])=>[key,f.has(key)]));
  const milestones=Object.fromEntries(assignmentMilestones.map(([key,label])=>{
   const date=String(f.get(key+"-date")||""),done=f.has(key+"-done");
   if((date||done)&&!isDateOnly(date))throw Error("Enter a valid "+label.toLowerCase()+" date.");
   return [key,{date,done}];
  }));
  await save({...draft,assignmentTracker:{contractPrice:num(String(f.get("contractPrice")||"")),checks,milestones}});
 });
 if(id==="upfront-risk")run(async()=>{
  if(!draft)return;
  const upfrontRisk=Object.fromEntries(["earnestAtRisk","inspection","other"].map(key=>[key,num(String(f.get(key)||""))]));
  await save({...draft,upfrontRisk});
 });
 if(id==="contact-history")run(async()=>{
  if(!draft)return;
  const date=String(f.get("date")||""),party=String(f.get("party")||""),channel=String(f.get("channel")||""),outcome=String(f.get("outcome")||"");
  const followUp=String(f.get("followUp")||""),notes=String(f.get("notes")||"").trim();
  if(!isDateOnly(date)||date>businessDay())throw Error("Enter a contact date no later than today.");
  if(followUp&&(!isDateOnly(followUp)||followUp<date||party!=="Seller"))throw Error("A seller follow-up must be on or after the seller contact date.");
  if((draft.contactHistory||[]).length>=100)throw Error("This deal has reached its 100-entry contact history limit.");
  const updated=structuredClone(draft);
  updated.contactHistory=[...(updated.contactHistory||[]),{date,party,channel,outcome,notes}];
  if(party==="Seller"&&outcome==="Opted out"){updated.seller.doNotContact=true;updated.seller.followUp="";}
  else if(party==="Seller"&&followUp&&!updated.seller.doNotContact)updated.seller.followUp=followUp;
  await save(updated);
 });
 if(id==="directory-buyer")run(async()=>{
  if(!workspace)return;
  const value=key=>String(f.get(key)||"").trim();
  const old=workspace.data.buyers.find(item=>item.id===value("id"));
  const buyer={id:old?.id||crypto.randomUUID(),name:value("name"),contact:value("contact"),notes:value("notes"),
   status:value("status"),followUp:value("followUp"),state:value("state"),zips:[...new Set(value("zips").split(/[ ,]+/).filter(Boolean))],
   types:f.getAll("types"),minPrice:num(value("minPrice")),maxPrice:num(value("maxPrice")),repairTolerance:value("repairTolerance"),qualified:f.has("qualified"),closeDays:num(value("closeDays")),fundsVerified:f.has("fundsVerified")};
  const buyers=old?workspace.data.buyers.map(item=>item.id===old.id?buyer:item):[...workspace.data.buyers,buyer];
  await saveWorkspace({...workspace.data,buyers});
  editingBuyer=null;render();banner("Buyer saved.");
 });
 if(id==="owner-scan")run(async()=>{
  ownerScan=ownerScanValues(e.target);
  if(e.submitter?.value==="listings"){
   if(!ownerScan.city||!ownerScan.state)throw Error("Listing scans need a city and state.");
   listingStatus="Scanning listings…";listingLeads=[];render();
   try{const r=await api("/api/research","POST",{kind:"discover",city:ownerScan.city.replace(/(^|[\s-])\p{L}/gu,m=>m.toUpperCase()),state:ownerScan.state,minimumDays:90});
    listingLeads=(r.listings||[]).slice(0,40);listingStatus="Checked "+r.scanned+" active listings. "+(listingLeads.length?"Showing foreclosures, short sales and listings with 90+ days on market plus a price cut.":"None matched. Try a bigger city.");
   }catch(error){listingStatus=error.message;}
   render();return;
  }
  if(!ownerScan.zip&&!ownerScan.city)throw Error("Enter a city or a ZIP code to scan.");
  ownerStatus="Scanning property records…";ownerLeads=[];render();
  try{const r=await api("/api/research","POST",{kind:"owner-scan",...ownerScan});
   ownerLeads=r.leads||[];ownerStatus="Checked "+r.scanned+" property records. "+(ownerLeads.length?"Showing the "+ownerLeads.length+" strongest matches, highest score first.":"None scored high enough. Try a shorter ownership length, another ZIP, or turn off absentee-only.");
  }catch(error){ownerStatus=error.message;}
  render();
 });
 if(id==="discover")run(async()=>{
  searchFilters=filterValues(e.target);
  searchCity=String(f.get("area")||"").split(":").slice(1).join(":");searchState=String(f.get("state")||"");
  searched=true;webLeads=[];webSearchStatus="";reviewLead=null;showPassed=false;
  if(e.submitter?.value==="public"){render();return;}
  webSearchStatus="Searching for advertised fixers…";render();
  try{
   const result=await api("/api/fixer-search","POST",{market:searchCity,state:searchState,zip:searchFilters.zip,filters:searchFilters});
   webLeads=result.leads;
   webSearchStatus=webLeads.length?"":"No matching leads with usable source links and condition evidence in this search.";
  }catch(error){webSearchStatus=error.message;}
  render();
 });
 if(id==="comp"){draft.comps.push({address:f.get("address"),price:Number(f.get("price")),sqft:Number(f.get("sqft")),soldDate:f.get("soldDate"),source:f.get("source"),renovated:f.has("renovated")});render()}
 if(id==="buyer")run(async()=>{if(draft.buyers.length>=100)throw Error("This deal has reached its buyer limit.");draft.buyers.push({name:f.get("name"),contact:f.get("contact"),maxPrice:num(f.get("maxPrice")),notes:f.get("notes"),verified:f.has("verified")} );await save();});
});
$("menu").addEventListener("click",()=>document.querySelector(".sidebar").classList.toggle("open"));
$("scrim").addEventListener("click",()=>document.querySelector(".sidebar").classList.remove("open"));
document.addEventListener("keydown",e=>{if(e.key==="Escape")document.querySelector(".sidebar").classList.remove("open")});
render();run(async()=>{const [p,s]=await Promise.all([api("/api/properties"),api("/api/research"),loadWorkspace(),refreshUsage()]);rows=p;provider=s;if(p.length){selected=p[0].id;draft=structuredClone(p[0].data)}render();});



