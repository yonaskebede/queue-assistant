// Run with node --test tests/project-action-grid.test.js. No Spotify or network calls.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
const start=source.indexOf('  const projectActions=element("div","",discovery);');
const end=source.indexOf('  // Fixed-duration branded preview',start);
function setup(linkedPlaylist,initialMode=10){
 const calls=[],details={open:false},p={id:"test-crate"},discovery={children:[]},generate={disabled:false},expanded=new Set();
 function element(tag,text,parent){
  const n={tag,textContent:text,children:[],attrs:{},setAttribute(k,v){this.attrs[k]=v;}};
  parent?.children.push(n);return n;
 }
 const ctx={element,p,discovery,generate,linkedPlaylist,selectedMode:initialMode,expanded,batchActive:false,
  $:id=>id==="unique-history"?details:null,openRefinePage:(p,m)=>calls.push(["refine",p.id,m]),
  openPlaylistTracks:p=>calls.push(["tracks",p.id]),openCreatePlaylist:p=>calls.push(["create",p.id]),
  notice:(m,temp)=>calls.push(["notice",m,temp])};
 vm.runInNewContext(source.slice(start,end),ctx);
 const buttons=discovery.children[0].children;
 return {ctx,calls,buttons,details,generate};
}
test("project grid renders the four approved actions in order and preserves existing routes",()=>{
 const {ctx,calls,buttons,details,generate}=setup("playlist-id",20);
 assert.deepEqual(buttons.map(b=>b.children[1].textContent),["Refine","History","Spotify tracks","Stats"]);
 assert.ok(buttons.every(b=>b.type==="button"&&b.children[0].attrs["aria-hidden"]==="true"));
 const [refine,history,tracks,stats]=buttons;
 refine.onclick();assert.deepEqual(calls.pop(),["refine","test-crate",20]);
 history.onclick();assert.equal(details.open,true);assert.equal(history.attrs["aria-expanded"],"true");
 history.onclick();assert.equal(details.open,false);assert.equal(history.attrs["aria-expanded"],"false");
 tracks.onclick();assert.deepEqual(calls.pop(),["tracks","test-crate"]);
 stats.onclick();assert.deepEqual(calls.pop(),["notice","Stats are coming soon.",true]);
 assert.equal(calls.length,0);
 generate.disabled=true;refine.onclick();stats.onclick();assert.equal(calls.length,0);
 generate.disabled=false;ctx.batchActive=true;refine.onclick();stats.onclick();assert.equal(calls.length,0);
});
test("unlinked mood crates retain the create-playlist action",()=>{
 const {calls,buttons}=setup("");
 assert.equal(buttons[2].children[1].textContent,"Create Spotify playlist");
 buttons[2].onclick();assert.deepEqual(calls.pop(),["create","test-crate"]);
});
test("grid preserves two columns and the approved 20px Discover / 16px label hierarchy",()=>{
 assert.match(source,/\.project-discovery-actions\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\);gap:9px/);
 assert.match(source,/\.project-discovery-actions button\{[^\n]*min-height:86px;[^\n]*font:700 16px\/1\.2 Rubik[^\n]*border-radius:12px/);
 assert.match(source,/\.project-discovery-actions button\{font-size:14px\}/);
 assert.match(source,/\.discovery-deck \.deck-generate\{[^\n]*font-weight:800;font-size:20px\}/);
 assert.match(source,/\.project-discovery-actions \.project-action-icon>svg\{width:52px;height:38px/);
});
