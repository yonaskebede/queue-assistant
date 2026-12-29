/* Crated recommendation activity and linked-playlist snapshots.
 * Records Crated actions only; never infers actual listening or exports Spotify catalog data. */
(function(root,factory){
 const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.CratedTracking=api;
})(typeof window!=="undefined"?window:globalThis,()=>{
 "use strict";
 const ID=/^[A-Za-z0-9]{22}$/;
 const KINDS=new Set(["matched","queued","player_opened","playlist_saved","playlist_removed"]);
 const trackId=t=>typeof t==="string"?t.match(/^spotify:track:([A-Za-z0-9]{22})$/)?.[1]||null:t&&typeof t.uri==="string"?trackId(t.uri):null;
 const lineKey=line=>String(line||"").trim().replace(/\s+/g," ").toLowerCase();
 const eventKey=e=>e.id;
 function mergeEvents(...lists){
  const map=new Map();for(const list of lists)for(const e of list||[])if(e?.id&&typeof e.occurred_at==="string")map.set(eventKey(e),e);
  return [...map.values()].sort((a,b)=>a.occurred_at.localeCompare(b.occurred_at)||a.id.localeCompare(b.id));
 }
 function createStore({storage,getOwner,push,pull,newId,now=()=>new Date().toISOString(),onChange=()=>{}}){
  const key=owner=>"crated.recommendation-events.pending."+owner;
  let owner=null,remote=[],pending=[],flight=null,status="idle",durable=true;
  function notify(){onChange(status);}
  function activate(){
   const next=getOwner();if(next===owner)return;
   owner=next;remote=[];pending=[];flight=null;status="idle";durable=true;
   if(owner)try{const saved=JSON.parse(storage.getItem(key(owner))||"[]");if(Array.isArray(saved))pending=saved.filter(e=>e.user_id===owner);}catch{durable=false;}
  }
  function readPending(){
   if(!owner)return [];
   try{const saved=JSON.parse(storage.getItem(key(owner))||"[]");if(Array.isArray(saved))pending=mergeEvents(saved.filter(e=>e.user_id===owner),pending);}
   catch{durable=false;}
   return pending;
  }
  function writePending(){
   if(!owner)return;
   try{storage.setItem(key(owner),JSON.stringify(pending));durable=true;}catch{durable=false;}
  }
  function record(projectId,kind,line,track,playlistId=null){
   activate();const id=trackId(track);
   if(!owner||!projectId||!KINDS.has(kind)||!id||(!lineKey(line)&&kind!=="playlist_removed")||((kind==="playlist_saved"||kind==="playlist_removed")&&!ID.test(playlistId||"")))return null;
   readPending();
   const event={id:newId(),user_id:owner,project_id:projectId,kind,line:line||null,track_id:id,playlist_id:playlistId||null,occurred_at:now()};
   pending=mergeEvents(pending,[event]);writePending();status=durable?"pending":"local-error";notify();return event;
  }
  function list(projectId){
   activate();return mergeEvents(remote,readPending()).filter(e=>e.project_id===projectId);
  }
  function sync(){
   activate();if(!owner)return Promise.resolve(false);if(flight)return flight;
   const captured=owner;
   const still=()=>getOwner()===captured&&owner===captured;
   status="syncing";notify();
   const task=(async()=>{
    try{
     // Resolve concurrently-added events on later sync passes; IDs make replay idempotent.
     const sent=readPending().slice();
     for(let i=0;i<sent.length;i+=100){if(!still())return false;await push(captured,sent.slice(i,i+100));}
     if(!still())return false;
     const received=await pull(captured);
     if(!still())return false;
     remote=mergeEvents(remote,sent,received.filter(e=>e.user_id===captured));
     const ids=new Set(sent.map(e=>e.id));pending=readPending().filter(e=>!ids.has(e.id));writePending();
     status=pending.length?(durable?"pending":"local-error"):"synced";notify();return true;
    }catch{if(still()){status=durable?"offline":"local-error";notify();}return false;}
   })();
   flight=task;task.then(ok=>{if(still()&&flight===task){flight=null;if(ok&&pending.length)void sync();}});return task;
  }
  return {record,list,sync,status:()=>{activate();return status;},reset:activate};
 }
 function resolvedId(line,events){
  const key=lineKey(line),found=[...events].reverse().find(e=>e.kind!=="playlist_removed"&&lineKey(e.line)===key);
  if(found)return found.track_id;
  const direct=String(line||"").match(/^(?:spotify:track:|https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/)([A-Za-z0-9]{22})(?:[?#][^\s]*)?$/i);
  return direct?.[1]||null;
 }
 async function fetchSnapshot(request,playlistId,isCurrent=()=>true){
  if(!ID.test(playlistId))throw Error("Invalid playlist");
  const check=()=>{if(!isCurrent())throw Error("Playlist changed");};
  const meta=()=>request("playlists/"+playlistId+"?fields=snapshot_id");
  check();const first=await meta();check();if(typeof first?.snapshot_id!=="string"||!first.snapshot_id)throw Error("No playlist version");
  const tracks=[],ids=new Set();let offset=0,total=null,complete=true;
  for(;;){
   const page=await request("playlists/"+playlistId+"/items?limit=50&offset="+offset+"&additional_types=track,episode");check();
   if(!Array.isArray(page?.items)||!Number.isInteger(page.total)||page.total<0||total!==null&&page.total!==total)throw Error("Incomplete playlist");
   total=page.total;
   for(const row of page.items){const t=row?.item??row?.track;const id=trackId(t);if(!id){if(!t||(!t.is_local&&t.type!=="episode"))complete=false;continue;}tracks.push(t);ids.add(id);const original=trackId(t.linked_from);if(original)ids.add(original);}
   offset+=page.items.length;
   if(!page.next){if(offset!==total)throw Error("Incomplete playlist");break;}
   if(!page.items.length||offset>=total)throw Error("Incomplete playlist");
  }
  const last=await meta();check();if(last?.snapshot_id!==first.snapshot_id)throw Error("Playlist changed during refresh");
  return {playlistId,snapshotId:first.snapshot_id,tracks,ids,total,complete,checkedAt:Date.now()};
 }
 function membership(line,events,snapshot){
  const id=resolvedId(line,events);if(!id||!snapshot)return "unknown";
  return snapshot.ids.has(id)?"present":snapshot.complete===false?"unknown":"absent";
 }
 function savedCount(events,playlistId){
  return new Set(events.filter(e=>e.kind==="playlist_saved"&&e.playlist_id===playlistId).map(e=>e.track_id)).size;
 }
 // A save is historical; acceptance means a Crated-saved recording is still in the currently linked playlist.
 // Require a complete, current snapshot so errors or inaccessible items cannot look like removals.
 function retainedCount(events,playlistId,snapshot){
  if(!playlistId||snapshot?.playlistId!==playlistId||snapshot.complete!==true||!Array.isArray(snapshot.tracks))return null;
  const saved=new Set(events.filter(e=>e.kind==="playlist_saved"&&e.playlist_id===playlistId).map(e=>e.track_id));
  const retained=new Set();
  for(const t of snapshot.tracks){
   const id=trackId(t),original=trackId(t?.linked_from);
   if(id&&(saved.has(id)||(original&&saved.has(original))))retained.add(original||id);
  }
  return retained.size;
 }
 return {createStore,fetchSnapshot,trackId,lineKey,resolvedId,membership,savedCount,retainedCount};
});
