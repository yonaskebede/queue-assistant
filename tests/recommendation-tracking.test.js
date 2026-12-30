const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const T=require("../recommendation-tracking.js");
const A="a".repeat(22),B="b".repeat(22),P="p".repeat(22),uri=id=>"spotify:track:"+id,track=id=>({uri:uri(id),type:"track"});
function fixture(){
 const map=new Map(),remote=new Map();let owner="owner-a",n=0,offline=false;
 const params={storage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)},getOwner:()=>owner,newId:()=>String(++n),now:()=>new Date(1700000000000+n).toISOString(),push:async(o,rows)=>{if(offline)throw Error("offline");for(const r of rows)remote.set(o+":"+r.id,r);},pull:async o=>{if(offline)throw Error("offline");return [...remote.values()].filter(r=>r.user_id===o);}};
 return {params,map,remote,store:T.createStore(params),owner:o=>owner=o,offline:v=>offline=v};
}
test("canonical IDs reject absent, episodes, and local tracks",()=>{assert.equal(T.trackId(track(A)),A);assert.equal(T.trackId(undefined),null);assert.equal(T.trackId({uri:"spotify:episode:"+A}),null);assert.equal(T.trackId({uri:"spotify:local:abc"}),null);});
test("queue, preview, save, removal remain distinct and counts deduplicate saves",async()=>{const f=fixture(),s=f.store;s.record("crate","queued","Song",track(A));s.record("crate","player_opened","Song",track(A));assert.equal(T.savedCount(s.list("crate"),P),0);s.record("crate","playlist_saved","Song",track(A),P);s.record("crate","playlist_removed",null,track(A),P);s.record("crate","playlist_saved","Song",track(A),P);assert.equal(T.savedCount(s.list("crate"),P),1);assert.equal(await s.sync(),true);assert.equal(f.remote.size,5);assert.equal(await s.sync(),true);assert.equal(f.remote.size,5);});
test("offline pending survives reload without losing the event",async()=>{const f=fixture();f.offline(true);f.store.record("crate","playlist_saved","Song",track(A),P);assert.equal(await f.store.sync(),false);assert.equal(f.store.status(),"offline");const reload=T.createStore(f.params);assert.equal(reload.list("crate").length,1);f.offline(false);assert.equal(await reload.sync(),true);assert.equal(f.remote.size,1);});
test("owner switches isolate local and cloud activity",async()=>{const f=fixture();f.store.record("crate","queued","A",track(A));f.owner("owner-b");assert.deepEqual(f.store.list("crate"),[]);f.store.record("crate","queued","B",track(B));assert.equal(await f.store.sync(),true);assert.equal(f.store.list("crate")[0].track_id,B);f.owner("owner-a");assert.equal(f.store.list("crate")[0].track_id,A);assert.equal(await f.store.sync(),true);assert.equal(f.remote.size,2);});
test("a stale cloud response cannot cross accounts",async()=>{const f=fixture();let release;const store=T.createStore({...f.params,pull:()=>new Promise(r=>release=r)});const running=store.sync();f.owner("owner-b");store.reset();release([{id:"old",user_id:"owner-a",project_id:"crate",occurred_at:"2026-01-01T00:00:00Z"}]);assert.equal(await running,false);assert.deepEqual(store.list("crate"),[]);});
test("malformed events and missing playlist IDs aren't written",()=>{const {store}=fixture();assert.equal(store.record("crate","playlist_saved","Song",track(A)),null);assert.equal(store.record("crate","queued","",track(A)),null);assert.equal(store.record("crate","queued","Song",null),null);assert.deepEqual(store.list("crate"),[]);});
function spotify({secondVersion="s",incomplete=false,unavailable=false}={}){let n=0;return async url=>{if(url.includes("fields=snapshot_id"))return {snapshot_id:++n===1?"s":secondVersion};if(url.includes("offset=0"))return {items:[{item:{...track(A),linked_from:track(B)}}],total:2,next:"next"};return {items:incomplete?[]:unavailable?[{item:null}]:[{item:{uri:"spotify:episode:"+B,type:"episode"}}],total:2,next:null};};}
test("full snapshot paginates and includes relinked IDs; episodes ignored",async()=>{const snap=await T.fetchSnapshot(spotify(),P);assert.equal(snap.total,2);assert.equal(snap.tracks.length,1);assert.equal(snap.complete,true);assert.deepEqual([...snap.ids],[A,B]);});
test("partial and changed snapshots never report absence",async()=>{await assert.rejects(T.fetchSnapshot(spotify({incomplete:true}),P),/Incomplete/);await assert.rejects(T.fetchSnapshot(spotify({secondVersion:"new"}),P),/changed/);const snap=await T.fetchSnapshot(spotify({unavailable:true}),P);assert.equal(T.membership(uri("c".repeat(22)),[],snap),"unknown");});
test("membership is current, not inferred from save history; unresolved legacy lines unknown",async()=>{const {store}=fixture();const saved=store.record("crate","playlist_saved","Song",track(A),P);const snap=await T.fetchSnapshot(spotify(),P);assert.equal(T.membership("song",[saved],snap),"present");assert.equal(T.membership("Song",[saved],{ids:new Set(),complete:true}),"absent");assert.equal(T.membership("Old text without a match",[],snap),"unknown");assert.equal(T.membership("Song",[saved],null),"unknown");assert.equal(T.membership(uri(B),[],snap),"present");});
test("snapshot aborts when account/crate changes",async()=>{let active=true;await assert.rejects(T.fetchSnapshot(async()=>{active=false;return {snapshot_id:"s"};},P,()=>active),/changed/);});
test("integration preserves native AI preview and records saves only after confirmed Spotify POST",()=>{const s=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");assert.match(s,/recommendation-tracking\.js\?v=/);assert.match(s,/await api\("playlists\/"\+id\+"\/items","POST",\{uris:\[track\.uri\]\}\);\s*recordCrateActivity\(owner,project\.id,"playlist_saved"/);assert.match(s,/Pending native AI/);assert.match(s,/history-playlist-status/);assert.match(s,/snapshot\.complete/);});
test("SQL is additive, owner-scoped, and has no public write grant",()=>{const sql=fs.readFileSync(path.join(__dirname,"../database/recommendation-events.sql"),"utf8");assert.match(sql,/ENABLE ROW LEVEL SECURITY/);assert.match(sql,/FOREIGN KEY \(user_id, project_id\) REFERENCES public\.projects\(user_id, id\)/);assert.match(sql,/GRANT SELECT, INSERT .* TO authenticated/);assert.match(sql,/WITH CHECK \(\(SELECT auth\.uid\(\)\) = user_id\)/);assert.doesNotMatch(sql,/DROP TABLE|ALTER TABLE public\.projects/i);});

function retainedSnapshot(playlistId,tracks,complete=true){return {playlistId,tracks,complete};}
test("retained recommendations drop from ten to zero without erasing historical saves",()=>{
 const {store}=fixture();const ids=Array.from({length:10},(_,i)=>String(i).repeat(22));
 for(const id of ids)store.record("crate","playlist_saved","Recommendation "+id[0],track(id),P);
 let events=store.list("crate");
 assert.equal(T.retainedCount(events,P,retainedSnapshot(P,ids.map(track))),10);
 assert.equal(T.retainedCount(events,P,retainedSnapshot(P,ids.slice(1).map(track))),9);
 store.record("crate","playlist_removed",null,track(ids[0]),P);
 events=store.list("crate");
 assert.equal(T.retainedCount(events,P,retainedSnapshot(P,[])),0);
 assert.equal(T.savedCount(events,P),10);
 assert.equal(events.length,11);
});
test("current membership governs acceptance including external removal and re-add, without counting queue or duplicate saves",()=>{
 const {store}=fixture(),Q="q".repeat(22),C="c".repeat(22);
 store.record("crate","playlist_saved","Song A",track(A),P);
 store.record("crate","playlist_saved","Song A",track(A),P);
 store.record("crate","queued","Song B",track(B));
 store.record("crate","player_opened","Song B",track(B));
 store.record("crate","playlist_saved","Song C",track(C),Q);
 let events=store.list("crate");
 assert.equal(T.retainedCount(events,P,retainedSnapshot(P,[track(A),track(A),track(B),track(C)])),1);
 assert.equal(T.retainedCount(events,P,retainedSnapshot(P,[track(B),track(C)])),0);
 assert.equal(T.retainedCount(events,P,retainedSnapshot(P,[track(A)])),1);
 assert.equal(T.retainedCount(events,Q,retainedSnapshot(Q,[track(C)])),1);
});
test("relinked recordings are counted once when both saved aliases remain",()=>{
 const {store}=fixture();
 store.record("crate","playlist_saved","Song",track(A),P);
 store.record("crate","playlist_saved","Song",track(B),P);
 const t={...track(A),linked_from:track(B)};
 assert.equal(T.retainedCount(store.list("crate"),P,retainedSnapshot(P,[t,t])),1);
});
test("retained count is unknown rather than zero for unavailable, wrong, or partial snapshots",()=>{
 const {store}=fixture();store.record("crate","playlist_saved","Song",track(A),P);
 const events=store.list("crate");
 assert.equal(T.retainedCount(events,P,null),null);
 assert.equal(T.retainedCount(events,P,retainedSnapshot("q".repeat(22),[track(A)])),null);
 assert.equal(T.retainedCount(events,P,retainedSnapshot(P,[],false)),null);
 assert.equal(T.retainedCount(events,"",retainedSnapshot(P,[])),null);
});
test("History UI uses the retained metric, not lifetime saves",()=>{
 const s=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");
 assert.match(s,/trackingLib\.retainedCount\(events,id,entry\?\.snapshot\)/);
 assert.match(s,/Recommendations kept:/);
 assert.doesNotMatch(s,/Confirmed Crated saves \(since tracking began\)/);
});
