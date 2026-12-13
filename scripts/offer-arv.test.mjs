import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { empty, supportedOfferArv } from "../lib/deals.js";

const estimate = {valuation:{price:273000}};
const comps = [240000,250000,260000].map(price=>({
  renovated:true, source:"Fictional sold record", soldDate:"2026-11-22", sqft:1000, price
}));
const deal = overrides=>({...empty, sqft:1000, comps:[], provider:estimate, ...overrides});
const mobile = {listingPropertyType:"Manufactured", arv:250000, arvSource:"Documented fictional sale"};

test("provider estimates alone and undocumented manual values cannot produce an offer basis", ()=>{
  assert.equal(supportedOfferArv(deal({})),null);
  assert.equal(supportedOfferArv(deal({arv:250000,arvSource:"  ",comps})),null);
});

test("qualifying sold comps produce an accurately labeled ARV, separate from the provider estimate", ()=>{
  assert.deepEqual(supportedOfferArv(deal({comps})),{value:250000,source:"Renovated sold comps"});
  assert.equal(supportedOfferArv(deal({comps:comps.slice(0,2)})),null);
});

test("documented manual ARV takes priority over comp and provider estimates", ()=>{
  assert.deepEqual(supportedOfferArv(deal({comps,arv:245000,arvSource:"Documented fictional sale"})),
    {value:245000,source:"Entered ARV with evidence"});
});

test("manufactured homes require known land status and documented manual ARV", ()=>{
  assert.equal(supportedOfferArv(deal({listingPropertyType:"Manufactured"})),null);
  assert.equal(supportedOfferArv(deal(mobile)),null);
  assert.equal(supportedOfferArv(deal({...mobile,landStatus:"owned",arv:null,comps})),null);
  for(const landStatus of ["owned","leased"]){
    assert.deepEqual(supportedOfferArv(deal({...mobile,landStatus})),
      {value:250000,source:"Entered ARV with evidence"});
  }
});

test("Deal Analyzer renders no seller offer for a provider-only manufactured home", ()=>{
  const read = path=>fs.readFileSync(new URL(path,import.meta.url),"utf8");
  const shared = read("../lib/deals.js").replace(/^export /gm,"");
  const client = read("../web/client.js").split('\n$("menu").addEventListener')[0];
  const render = input=>vm.runInNewContext(shared+"\n"+client+"\nrepairEstimator(input)",{
    input, document:{addEventListener(){}}
  });
  const fixture = deal({listingPropertyType:"Manufactured",repairs:50000,fee:15000});
  const blocked = render(fixture);
  assert.match(blocked,/Your max offer to the seller[^<]*<\/span><strong>—<\/strong>/);
  assert.doesNotMatch(blocked,/\$126,100/);
  const allowed = render({...fixture,...mobile,landStatus:"owned"});
  assert.match(allowed,/Your max offer to the seller[^<]*<\/span><strong>\$110,000<\/strong>/);
  assert.match(allowed,/Entered ARV with evidence/);
});
