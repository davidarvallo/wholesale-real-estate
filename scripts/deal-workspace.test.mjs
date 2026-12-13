import test from "node:test";
import assert from "node:assert/strict";
import {
 empty, assignmentChecks, assignmentDates, assignmentMilestones, dealWorkspaceDecision,
 dealWorkspaceMath, followUpQueue, workspaceBuyerMatches
} from "../lib/deals.js";
import {validDeal} from "../lib/validation.js";

const deal = overrides=>({
 ...empty, comps:[], sqft:1200, asking:140000, arv:250000, arvSource:"Fictional closed sales",
 repairs:40000, repairSource:"Fictional contractor estimate", closingCosts:7000, holdingCosts:8000,
 resaleCosts:15000, investorProfit:25000, fee:10000, listingPropertyType:"Single Family",
 listingRepairSeverity:"standard", ...overrides
});
const tracker = (milestones={},contractPrice=null)=>({
 contractPrice,
 checks:Object.fromEntries(assignmentChecks.map(([key])=>[key,false])),
 milestones:Object.fromEntries(assignmentMilestones.map(([key])=>[key,milestones[key]||{date:"",done:false}]))
});
const buyer=(id,other={})=>({
 id,name:id,qualified:true,status:"new",state:"OH",zips:["43604"],types:["single_family"],
 repairTolerance:"standard",minPrice:null,maxPrice:160000,...other
});

test("summary uses full costs and the assignment fee, including the downside case",()=>{
 const {buyerCeiling,sellerCeiling,downsideCeiling}=dealWorkspaceMath(deal());
 assert.deepEqual({buyerCeiling,sellerCeiling,downsideCeiling},{buyerCeiling:155000,sellerCeiling:145000,downsideCeiling:135000});
 assert.equal(dealWorkspaceDecision(deal()).verdict,"Worth a closer look");
 assert.equal(dealWorkspaceDecision(deal({asking:150000})).verdict,"Negotiate or pass");
 assert.equal(dealWorkspaceDecision(deal({repairs:300000})).verdict,"Pass at these numbers");
});

test("the summary does not present unsupported ARV or lost land status as an offer",()=>{
 assert.equal(dealWorkspaceMath(deal({arvSource:"",provider:{valuation:{price:273000}}})).sellerCeiling,null);
 assert.equal(dealWorkspaceMath(deal({listingPropertyType:"Manufactured"})).sellerCeiling,null);
 assert.match(dealWorkspaceDecision(deal({listingPropertyType:"Manufactured"})).next,/land/);
 assert.equal(dealWorkspaceMath(deal({repairs:null})).sellerCeiling,null);
 assert.equal(dealWorkspaceDecision(deal({repairSource:""})).verdict,"Needs info");
});

test("matching explains fit, prioritizes verified funds, and excludes conflicts",()=>{
 const d=deal({assignmentTracker:tracker({closing:{date:"2026-12-27",done:false}},145000)});
 const list=[
  buyer("missing",{closeDays:null}),buyer("aligned",{closeDays:8}),
  buyer("funded",{closeDays:8,fundsVerified:true,status:"interested"}),
  buyer("slow",{closeDays:20}),buyer("wrong ZIP",{zips:["43605"]}),
  buyer("too low",{maxPrice:154000}),buyer("passed",{status:"passed"}),
  buyer("unqualified",{qualified:false}),buyer("linked")
 ];
 const result=workspaceBuyerMatches(list,"123 Fictional Ave, Toledo, OH 43604",{...d,buyers:[{directoryId:"linked"}]},"2026-12-17");
 assert.deepEqual(result.map(x=>x.buyer.id),["funded","aligned","missing"]);
 assert.equal(result[0].price,155000);
 assert.equal(result[0].priceSource,"Recorded contract price + fee");
 assert.ok(result[0].reasons.includes("Closing timeline fits"));
 assert.deepEqual(result[2].needs,["closing timeline"]);
});

test("paperwork validates, orders deadlines, and omits completed milestones from the home queue",()=>{
 const t=tracker({earnest:{date:"2026-12-11",done:true},closing:{date:"2026-12-22",done:false},
  inspection:{date:"2026-12-14",done:false},buyerDeposit:{date:"2026-12-15",done:false}},140000);
 assert.equal(validDeal(deal({assignmentTracker:t})),true);
 assert.equal(validDeal(deal({assignmentTracker:tracker({inspection:{date:"2026-02-30",done:false}})})),false);
 assert.equal(validDeal(deal({assignmentTracker:tracker({earnest:{date:"",done:true}})})),false);
 assert.deepEqual(assignmentDates(t).map(x=>x.key),["inspection","buyerDeposit","closing"]);
 const row={id:"fictional",address:"123 Fictional Ave",data:deal({assignmentTracker:t})};
 assert.deepEqual(followUpQueue([row],[],"2026-12-15").map(x=>x.title),["Inspection / due diligence","Buyer deposit"]);
 assert.deepEqual(followUpQueue([{...row,data:{...row.data,stage:"Closed"}}],[],"2026-12-15"),[]);
});
