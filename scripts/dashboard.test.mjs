import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import vm from "node:vm";

const client=fs.readFileSync(new URL("../web/client.js",import.meta.url),"utf8");
test("HTML gateway errors stay actionable and a rejected session points to sign-in",async()=>{
 const source=client.slice(client.indexOf("async function api("),client.indexOf("function banner("));
 let response=new Response("<html>gateway unavailable</html>",{status:502});
 const call=vm.runInNewContext(source+"\napi",{fetch:async()=>response,restoreSession:async()=>false});
 await assert.rejects(call("/api/properties"),/temporarily unavailable/);
 response=new Response("<html>unauthorized</html>",{status:401});
 await assert.rejects(call("/api/properties"),/Sign in required/);
 response=new Response("<html>bad success body</html>",{status:200});
 await assert.rejects(call("/api/properties"),/unreadable response/);
});
test("saved deals load when provider settings are unavailable",async()=>{
 const start=client.indexOf("async function initializeDashboard(");
 const source=client.slice(start,client.indexOf("render();run(initializeDashboard)",start));
 const state={rows:[],selected:null,draft:null,provider:{rentcast:false}};
 const fixture={id:"demo",data:{stage:"New"}};
 const banners=[];
 const context=vm.createContext({
  ...state,structuredClone,
  api:async path=>{if(path==="/api/properties")return [fixture];throw Error("Mock outage");},
  loadWorkspace:async()=>{},refreshUsage:async()=>{},render(){},
  banner:message=>banners.push(message)
 });
 await vm.runInContext(source+"\ninitializeDashboard()",context);
 assert.equal(context.selected,"demo");
 assert.equal(context.rows.length,1);
 assert.match(banners[0],/Saved deals are available/);
});
