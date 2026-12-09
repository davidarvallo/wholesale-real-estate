import fs from "node:fs";
const read = p=>fs.readFileSync(p,"utf8");
const shared=read("lib/deals.js").replace(/^export /gm,"");
const html=read("web/shell.html").replace("__STYLE__",()=>read("web/style.css")).replace("__SCRIPT__",()=>shared+"\n"+read("web/client.js"));
fs.mkdirSync("dist",{recursive:true});
fs.writeFileSync("dist/index.html",html);
console.log("Static application built.");
