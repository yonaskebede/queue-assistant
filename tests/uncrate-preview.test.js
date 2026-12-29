// Run with node --test tests/uncrate-preview.test.js. No live Spotify or cloud calls.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const root=path.join(__dirname,"..");
class Node {
  constructor(tag="div",doc){this.tag=tag;this.ownerDocument=doc;this.children=[];this.attrs={};this.listeners={};this.hidden=false;this.disabled=false;this.checked=false;this.textContent="";this.value="";this.className="";this.style={setProperty(){}};this.classList={add:c=>{this.className+=" "+c;},toggle:(c,on)=>{this.className=this.className.split(" ").filter(x=>x!==c).join(" ")+(on?" "+c:"");}};}
  append(n){if(n.parent)n.parent.children=n.parent.children.filter(x=>x!==n);n.parent=this;this.children.push(n);}
  replaceChildren(){this.children.forEach(n=>n.parent=null);this.children=[];}
  setAttribute(k,v){this.attrs[k]=String(v);}
  addEventListener(k,f){(this.listeners[k]??=[]).push(f);}
  fire(k,args={}){if(k==="click"&&this.disabled)return;for(const f of this.listeners[k]??[])f({preventDefault(){},...args});}
  focus(){}
}
const doc={createElement:tag=>new Node(tag,doc)};
const nodes=(n)=>[n,...n.children.flatMap(nodes)];
const by=(host,fn)=>nodes(host).find(fn);
const cls=(host,name)=>by(host,n=>n.className.split(" ").includes(name));
const byText=(host,value)=>by(host,n=>n.textContent===value);
const click=(host,value)=>{const n=byText(host,value);assert.ok(n,value);(n.tag==="button"?n:n.parent.tag==="button"?n.parent:n.parent.parent).fire("click");};
const content=n=>nodes(n).map(x=>x.textContent).join(" ");
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup(options={},songExample){
 const context={window:{}};
 let source=fs.readFileSync(path.join(root,"uncrate-preview.js"),"utf8");
 // Inject an illustrative result in the isolated VM only; production examples remain unchanged.
 if(songExample)source=source.replace("  const suggested =","  EXAMPLES.song = "+JSON.stringify(songExample)+";\n  const suggested =");
 vm.runInNewContext(source,context);
 const host=new Node("div",doc),view=context.window.CratedUncrate.mount(host,options);
 return {host,view};
}
test("playlist demo: 6/10, ranked destinations, independent playback and approval, no writes",()=>{
 const requests=[];
 const {host}=setup({request:p=>{requests.push(p);return Promise.resolve({items:[]})}});
 click(host,"Choose a playlist");
 click(host,"Try example: Liked from Radio");
 assert.match(content(host),/Found a potential home/);
 assert.match(content(host),/4 songs didn't have a strong match/);
 assert.equal(cls(host,"uncrate-match-marks").children.filter(n=>n.className==="is-matched").length,6);
 click(host,"See their new homes →");assert.match(content(host),/4 recommended tracks/);assert.match(content(host),/2 recommended tracks/);
 click(host,"Review recommendations →");
 let inputs=nodes(host).filter(n=>n.tag==="input"&&n.type==="checkbox");assert.equal(inputs.length,6);
 assert.ok(inputs.every(n=>!n.checked));
 cls(host,"uncrate-play").fire("click");
 assert.match(content(host),/Spotify playback is not connected in this example/);assert.ok(inputs.every(n=>!n.checked));
 inputs[0].checked=true;inputs[0].fire("change");assert.ok(byText(host,"Add 1 song"));
 click(host,"Approve all");assert.ok(inputs.every(n=>n.checked));assert.ok(byText(host,"Add 6 songs"));
 inputs[4].checked=false;inputs[4].fire("change");
 click(host,"← Back");click(host,"Review recommendations →");
 inputs=nodes(host).filter(n=>n.tag==="input"&&n.type==="checkbox");assert.equal(inputs.filter(n=>n.checked).length,5);
 click(host,"Add 5 songs");assert.match(content(host),/4 to Jazz/);assert.match(content(host),/1 to Funky/);assert.match(content(host),/No Spotify playlists were changed/);
 assert.ok(requests.every(p=>p.startsWith("me/playlists?")));
 click(host,"Start over");assert.match(content(host),/Choose a playlist/);
});
test("song demo: one matched song, two possible playlists and independent destinations",()=>{
 const {host}=setup();
 click(host,"Choose a song");click(host,"Try example: Someone to Call My Lover");
 assert.ok(byText(host,"Found 2 potential homes for this song."));
 assert.equal(cls(host,"uncrate-big-number").textContent,"2");
 assert.equal(cls(host,"uncrate-total"),undefined);
 assert.equal(cls(host,"uncrate-match-marks").children.length,2);
 click(host,"See potential homes →");assert.match(content(host),/2 suggested placements across 2 playlists/);
 click(host,"Review recommendations →");click(host,"Approve all");assert.ok(byText(host,"Add to 2 playlists"));click(host,"Add to 2 playlists");assert.match(content(host),/No Spotify playlists were changed/);
});
test("single-song summary handles zero, singular and multiple potential homes",()=>{
 for(const count of [0,1,4]){
  const {host}=setup({}, {source:"Example song — Example artist",total:1,matched:Number(count>0),
   groups:Array.from({length:count},(_,i)=>({name:"Playlist "+(i+1),tracks:[["Example song","Example artist"]]}))});
  click(host,"Choose a song");click(host,"Try example: Someone to Call My Lover");
  assert.equal(cls(host,"uncrate-big-number").textContent,String(count));
  assert.equal(cls(host,"uncrate-total"),undefined);
  if(count===0){
   assert.ok(byText(host,"No potential matches were found."));
   assert.equal(cls(host,"uncrate-match-marks"),undefined);
   assert.ok(!byText(host,"See potential homes →"));assert.ok(!byText(host,"See potential home →"));
   click(host,"Start over");assert.ok(byText(host,"Choose a song"));
  }else{
   assert.ok(byText(host,"Found "+count+" potential "+(count===1?"home":"homes")+" for this song."));
   assert.equal(cls(host,"uncrate-match-marks").children.length,count);
   click(host,count===1?"See potential home →":"See potential homes →");
   assert.ok(byText(host,count+" suggested "+(count===1?"placement":"placements")+" across "+count+" "+(count===1?"playlist":"playlists")+"."));
   click(host,"Review recommendations →");click(host,"Approve all");
   assert.ok(byText(host,"Add to "+count+" "+(count===1?"playlist":"playlists")));
  }
 }
});
test("real source selection ranks holding playlists and keeps matching pending",async()=>{
 const calls=[];const {host}=setup({request:async p=>{calls.push(p);return {items:[{id:"a".repeat(22),name:"Acoustic"},{id:"b".repeat(22),name:"Holding Cell"}],next:null};}});
 click(host,"Choose a playlist");await tick();
 const rows=cls(host,"uncrate-source-list").children;
 assert.equal(rows[0].children[0].textContent,"Holding Cell");assert.equal(rows[0].children[1].textContent,"Suggested source");
 rows[0].fire("click");assert.match(content(host),/Pending native AI/);assert.match(content(host),/not your selected source/);assert.ok(!byText(host,"Found a potential home."));
 click(host,"Try example journey");assert.match(content(host),/Liked from Radio/);assert.equal(calls.length,1);
});
test("real song search URL encodes user text, renders metadata, and does not claim matches",async()=>{
 const calls=[];const {host}=setup({request:async p=>{calls.push(p);return {tracks:{items:[{id:"a".repeat(22),name:"A & B",artists:[{name:"Artist"}]}]}};}});
 click(host,"Choose a song");const input=by(host,n=>n.tag==="input"&&n.type==="search");
 input.value="A & B";click(host,"Search Spotify");await tick();assert.ok(calls[0].endsWith("q=A%20%26%20B"));click(host,"A & B");assert.match(content(host),/Pending native AI/);assert.ok(!byText(host,"Make them yours."));
});
test("network failure can retry and departed sessions do not render stale results",async()=>{
 let calls=0,resolve;const {host,view}=setup({request:()=>{calls++;return calls===1?Promise.reject({status:429}):new Promise(r=>{resolve=r;});}});
 click(host,"Choose a playlist");await tick();assert.match(content(host),/Spotify request limit reached/);click(host,"Retry playlists");
 view.dispose();resolve({items:[{id:"a".repeat(22),name:"Private playlist"}]});await tick();assert.equal(host.children.length,0);
});
test("signed-in route restores safely and only passes read-only Spotify metadata requests",()=>{
 const source=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const cut=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
 const registry=new Map(),$=id=>{if(!registry.has(id))registry.set(id,new Node("div",doc));return registry.get(id);};
 const loc={href:"https://example.test/?view=uncrate",pathname:"/",search:"?view=uncrate",hash:""};
 const setLoc=u=>{const x=new URL(u,loc.href);Object.assign(loc,{href:x.href,pathname:x.pathname,search:x.search,hash:x.hash});};
 let mounts=0,disposes=0,request;
 const ctx={ $,URL,URLSearchParams,location:loc,history:{pushState(a,b,u){setLoc(u)},replaceState(a,b,u){setLoc(u)}},batchActive:false,accountId:"owner-a",activeProject:null,projects:[],cloudReady:true,
   window:{addEventListener(){},scrollTo(){},CratedUncrate:{mount(h,o){mounts++;request=o.request;return{dispose(){disposes++;h.replaceChildren();}}}}},
   closeListening(){},closePlaylistTracks(){},closeRefinePage(){},navigateHome(){},resetBatch(){},showHome(){ctx.closeUncratePage();$("home").hidden=false;},notice(){},api(p){return p;}};
 vm.createContext(ctx);vm.runInContext(cut("let routeRestoring=false,","function crateRecent(){")+cut("let uncrateView=null;","let refineView=null;"),ctx);
 const run=s=>vm.runInContext(s,ctx);
 assert.equal(run("readRoute().page"),"uncrate");run("restoreRoute(readRoute(),true)");
 assert.equal(mounts,1);assert.equal($("uncrate-page").hidden,false);assert.equal($("home").hidden,true);
 assert.equal(request("me/playlists?limit=50&offset=0"),"me/playlists?limit=50&offset=0");
 assert.throws(()=>request("playlists/1/tracks"),/Unsupported/);
 ctx.accountId="owner-b";assert.throws(()=>request("search?type=track&limit=10&q=a"),/closed/);
 run("closeUncratePage()");assert.equal(disposes,1);assert.equal($("uncrate-page").hidden,true);
 ctx.accountId=null;run("openUncratePage()");assert.equal(mounts,1);
});
test("playlist selector searches across pages automatically and ranks later holding-cell matches",async()=>{
 const calls=[];const {host}=setup({request:async p=>{calls.push(p);return calls.length===1?{items:[{id:"a".repeat(22),name:"Acoustic"}],next:"https://example.test/page2"}:{items:[{id:"b".repeat(22),name:"Liked from Radio"}],next:null}}});
 click(host,"Choose a playlist");await tick();
 assert.equal(calls.length,2);assert.ok(calls[1].includes("offset=1"));assert.equal(cls(host,"uncrate-source-list").children[0].children[0].textContent,"Liked from Radio");
});
