import assert from "node:assert/strict";
import test from "node:test";
import {demoRouter} from "./demo.mjs";

test("demo flow uses isolated fictional leads and stores edits only for that instance",async()=>{
 const app=demoRouter();
 const request=(path,method="GET",body)=>app(new Request("http://127.0.0.1"+path,{method,body:body&&JSON.stringify(body)}));
 const result=await (await request("/api/fixer-search","POST",{state:"OH",zip:"43604"})).json();
 assert.equal(result.leads.length,1);
 assert.match(result.leads[0].sourceUrl,/example\.invalid/);
 const noMatch=await (await request("/api/fixer-search","POST",{state:"OH",zip:"43605"})).json();
 assert.deepEqual(noMatch.leads,[]);
 const saved=await (await request("/api/properties","POST",{
  address:"222 Fictional Ave, Toledo, OH 43604",asking:50000
 })).json();
 const write={id:saved.id,revision:saved.revision,data:{...saved.data,notes:"sample note"}};
 assert.equal((await request("/api/properties","PUT",write)).status,200);
 assert.equal((await request("/api/properties","PUT",write)).status,409);
 assert.equal((await (await request("/api/properties")).json()).length,2);
 assert.equal((await (await demoRouter()(new Request("http://127.0.0.1/api/properties"))).json()).length,1);
 const prefs={revision:0,data:{buyBox:null,buyers:[],passed:[]}};
 assert.equal((await request("/api/workspace","PUT",prefs)).status,200);
 assert.equal((await request("/api/workspace","PUT",prefs)).status,409);
 assert.equal((await (await request("/api/usage")).json()).shared.used,0);
});
