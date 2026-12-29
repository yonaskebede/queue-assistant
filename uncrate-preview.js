/* Uncrate: read-only source selection and an explicitly illustrative matching journey.
 * No recommendations are inferred from real sources and no Spotify writes occur. */
(() => {
  "use strict";
  const EXAMPLES = {
    playlist: {
      source: "Liked from Radio", total: 10, matched: 6,
      groups: [
        {name:"Jazz", tracks:[
          ["Cantaloupe Island","Herbie Hancock"],["Blue in Green","Miles Davis"],
          ["Footprints","Wayne Shorter"],["The Sidewinder","Lee Morgan"]]},
        {name:"Funky", tracks:[["Get Up Offa That Thing","James Brown"],["I Want Your Love","CHIC"]]}
      ]
    },
    song: {
      source:"Someone to Call My Lover — Janet Jackson", total:1, matched:1,
      groups:[
        {name:"Y2K Pop & R&B", tracks:[["Someone to Call My Lover","Janet Jackson"]]},
        {name:"Feel-good Pop", tracks:[["Someone to Call My Lover","Janet Jackson"]]}
      ]
    }
  };
  const suggested = name => /liked\s*from\s*radio|holding\s*(cell|pen)|unsort|to\s*sort|inbox|temp(?:orary)?|misc(?:ellaneous)?|to\s*file|unfiled|to\s*organize/i.test(name);
  const validId = id => typeof id === "string" && /^[A-Za-z0-9]{22}$/.test(id);
  function mount(host, options = {}) {
    let alive = true, epoch = 0, kind = "playlist", selection = new Set(), example = EXAMPLES.playlist;
    const doc = host.ownerDocument;
    function el(tag, text, parent, cls) {
      const node = doc.createElement(tag);
      if (text !== null && text !== undefined) node.textContent = text;
      if (cls) node.className = cls;
      if (parent) parent.append(node);
      return node;
    }
    function button(text, action, parent, secondary = false, cls = "") {
      const b = el("button",text,parent,"uncrate-button"+(secondary?" uncrate-secondary":"")+(cls?" "+cls:""));
      b.type = "button"; b.addEventListener("click",action); return b;
    }
    const current = token => alive && token === epoch;
    function section(title) {
      epoch++;
      host.replaceChildren();
      const panel = el("div",null,host,"uncrate-panel");
      const heading = el("h2",title,panel,"uncrate-title");
      heading.tabIndex = -1;
      return {panel,heading,token:epoch};
    }
    const focus = node => {if(alive){node.focus({preventScroll:true});node.scrollIntoView?.({block:"nearest"});}};
    function note(panel, text) {
      return el("p",text,panel,"uncrate-note");
    }
    function footer(panel) {return el("div",null,panel,"uncrate-footer");}
    function chooseMode(doFocus=false) {
      const {panel,heading}=section("Uncrate");
      note(panel,"Find the right home for your music.");
      const choices=el("div",null,panel,"uncrate-choices");
      for(const [mode,title,description] of [
        ["playlist","Choose a playlist","Redistribute songs from an existing playlist."],
        ["song","Choose a song","Find where an individual song fits."]
      ]) {
        const choice=button("",()=>sourcePicker(mode),choices,true,"uncrate-choice");
        const info=el("span",null,choice);
        el("strong",title,info);el("small",description,info);
        const caret=el("span","›",choice,"uncrate-caret");caret.setAttribute("aria-hidden","true");
      }
      note(panel,"Pending native AI. Explore the example journey without changing your playlists.");
      if(options.onExit) button("← Back to home",options.onExit,panel,true);
      if(doFocus)focus(heading);
    }
    function sourcePicker(mode) {
      kind=mode;
      const {panel,heading,token}=section(mode==="playlist"?"Choose a playlist":"Choose a song");
      note(panel,mode==="playlist"?
        "Try a holding-cell playlist, Liked from Radio (if you have it), or a playlist you want to clear out.":
        "Search Spotify by song or artist.");
      const demo=button(mode==="playlist"?"Try example: Liked from Radio":"Try example: Someone to Call My Lover",
        ()=>startExample(mode),panel,false,"uncrate-example-button");
      demo.setAttribute("aria-label","Try an illustrative "+mode+" example");
      if(options.request) {
        const picker=el("div",null,panel,"uncrate-picker");
        const label=el("label",mode==="playlist"?"Search your Spotify playlists":"Search Spotify songs",picker);
        const input=el("input",null,label);input.type="search";
        input.placeholder=mode==="playlist"?"Search your playlists":"Song or artist";
        input.autocomplete="off";
        const status=el("p","",picker,"uncrate-note");status.setAttribute("role","status");
        const list=el("div",null,picker,"uncrate-source-list");
        if(mode==="playlist") {
          let rows=[],offset=0,more=true,busy=false;
          const load=button("Load more playlists",()=>fetchPage(),picker,true);load.hidden=true;
          function render() {
            if(!current(token))return;
            const q=input.value.trim().toLowerCase();
            const visible=rows.filter(x=>x.name.toLowerCase().includes(q))
              .sort((a,b)=>Number(suggested(b.name))-Number(suggested(a.name))||a.name.localeCompare(b.name));
            list.replaceChildren();
            if(!visible.length&&!busy)el("p",rows.length?"No matching loaded playlists.":"No playlists loaded.",list,"uncrate-note");
            for(const item of visible) {
              const b=button("",()=>pending(mode,item),list,true,"uncrate-source-row");
              el("strong",item.name,b);
              if(suggested(item.name))el("small","Suggested source",b,"uncrate-suggested");
            }
            load.hidden=!more||busy;load.disabled=busy;
          }
          async function fetchPage() {
            if(busy||!current(token)||!more)return;
            busy=true;load.disabled=true;status.textContent="Loading Spotify playlists…";
            try {
              while(more&&current(token)){
                const data=await options.request("me/playlists?limit=50&offset="+offset);
                if(!current(token))return;
                const items=Array.isArray(data?.items)?data.items:[];
                for(const item of items)if(validId(item?.id)&&typeof item.name==="string"&&!rows.some(x=>x.id===item.id))rows.push({id:item.id,name:item.name});
                offset+=items.length;more=!!data?.next&&items.length>0;
                status.textContent=rows.length+" playlists loaded"+(more?" · Searching remaining playlists…":"");
                render();
              }
              load.textContent="Load more playlists";
            }catch(e){
              if(current(token)){status.textContent=e?.status===429?"Spotify request limit reached. Try again later.":"Could not load playlists. Check your Spotify connection and retry.";load.textContent="Retry playlists";}
            }finally{if(current(token)){busy=false;render();}}
          }
          input.addEventListener("input",render);
          fetchPage();
        }else {
          let queryVersion=0,busy=false;
          const search=button("Search Spotify",()=>searchSongs(),picker,false);
          async function searchSongs(){
            const q=input.value.trim();
            if(!q||busy||!current(token))return;
            const version=++queryVersion;busy=true;search.disabled=true;list.replaceChildren();status.textContent="Searching Spotify…";
            try{
              const data=await options.request("search?type=track&limit=10&q="+encodeURIComponent(q));
              if(!current(token)||version!==queryVersion)return;
              const items=(Array.isArray(data?.tracks?.items)?data.tracks.items:[]).filter(t=>validId(t?.id)&&typeof t.name==="string");
              status.textContent=items.length?items.length+" results":"No matching songs.";
              for(const track of items){
                const artists=(Array.isArray(track.artists)?track.artists:[]).map(a=>a?.name).filter(x=>typeof x==="string").join(", ");
                const b=button("",()=>pending(mode,{id:track.id,name:track.name,artist:artists}),list,true,"uncrate-source-row");
                el("strong",track.name,b);el("small",artists,b);
              }
            }catch(e){if(current(token)&&version===queryVersion)status.textContent=e?.status===429?"Spotify request limit reached. Try again later.":"Could not search Spotify. Check your connection and retry.";}
            finally{if(current(token)&&version===queryVersion){busy=false;search.disabled=false;}}
          }
          input.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();searchSongs();}});
          input.addEventListener("input",()=>{if(busy){queryVersion++;busy=false;search.disabled=false;}list.replaceChildren();status.textContent="";});
        }
      }else note(panel,"Connect to Crated with Spotify to choose your own music.");
      button("← Back to Uncrate",()=>chooseMode(true),panel,true);
      focus(heading);
    }
    function pending(mode,item){
      const {panel,heading}=section(item.name);
      if(item.artist)note(panel,item.artist);
      el("strong","Pending native AI",panel,"uncrate-pending");
      note(panel,"Your "+mode+" is selected. Personalized matching will be available when CratedAI is integrated. The example below uses predefined music, not your selected source.");
      button("Try example journey",()=>startExample(mode),panel);
      button("← Choose another "+mode,()=>sourcePicker(mode),panel,true);
      focus(heading);
    }
    function startExample(mode){
      kind=mode;example=EXAMPLES[mode];selection=new Set();journey(0);
    }
    function journey(step){
      const homes=example.groups.length;
      const songSummary=homes===0?"No potential matches were found.":"Found "+homes+" potential "+(homes===1?"home":"homes")+" for this song.";
      const titles=[kind==="song"?songSummary:"Found a potential home.","Where your music belongs.","Make them yours.","Placements approved."];
      const {panel,heading}=section(titles[step]);
      panel.classList.add("uncrate-journey");
      const meta=el("div",null,panel,"uncrate-session");el("span","Example session",meta);
      el("span","Step "+Math.min(step+1,3)+" of 3",meta);
      const progress=el("div",null,panel,"uncrate-progress");progress.setAttribute("aria-hidden","true");
      for(let i=0;i<3;i++)el("span",null,progress,i<=step?"is-complete":"");
      note(panel,example.source);
      // Keep the title below the visual progress and source label.
      panel.append(heading);
      const placements=example.groups.reduce((n,g)=>n+g.tracks.length,0);
      if(step===0){
        const number=el("div",null,panel,"uncrate-match-count");
        el("span",String(kind==="song"?homes:example.matched),number,"uncrate-big-number");
        if(kind==="playlist")el("span"," / "+example.total,number,"uncrate-total");
        panel.append(heading);
        if(kind==="playlist"||homes>0){
          const count=kind==="song"?homes:example.total;
          const matched=kind==="song"?homes:example.matched;
          const marks=el("div",null,panel,"uncrate-match-marks");marks.style.setProperty("--count",String(count));
          marks.setAttribute("role","img");marks.setAttribute("aria-label",kind==="song"?homes+" potential "+(homes===1?"playlist":"playlists"):matched+" of "+count+" songs with a potential match");
          for(let i=0;i<count;i++)el("span",null,marks,i<matched?"is-matched":"");
        }
        if(kind==="playlist")note(panel,(example.total-example.matched)+" songs didn't have a strong match and will stay where they are.");
        const f=footer(panel);button("← Back",()=>sourcePicker(kind),f,true);
        if(kind==="playlist")button("See their new homes →",()=>journey(1),f);
        else if(homes>0)button(homes===1?"See potential home →":"See potential homes →",()=>journey(1),f);
        else button("Start over",()=>chooseMode(true),f);
      }else if(step===1){
        note(panel,placements+" suggested "+(placements===1?"placement":"placements")+" across "+homes+" "+(homes===1?"playlist":"playlists")+".");
        const max=Math.max(...example.groups.map(g=>g.tracks.length));
        for(const group of example.groups){
          const row=el("div",null,panel,"uncrate-dest");
          const art=el("span",null,row,"uncrate-dest-art");art.setAttribute("aria-hidden","true");
          const info=el("div",null,row);el("strong",group.name,info);el("small",group.tracks.length+" recommended "+(group.tracks.length===1?"track":"tracks"),info);
          const bar=el("div",null,info,"uncrate-dest-bar");bar.setAttribute("aria-hidden","true");el("span",null,bar).style.width=100*group.tracks.length/max+"%";
          el("span",String(group.tracks.length),row,"uncrate-dest-count");
        }
        const f=footer(panel);button("← Back",()=>journey(0),f,true);button("Review recommendations →",()=>journey(2),f);
      }else if(step===2){
        const controls=el("div",null,panel,"uncrate-review-header");note(controls,"Choose which tracks to add.");
        const all=button("Approve all",()=>{},controls,true,"uncrate-approve-all");
        const checks=[],playButtons=[];
        let playbackStatus;
        example.groups.forEach((group,gi)=>{
          const h=el("h3",null,panel,"uncrate-group");el("span",group.name,h);el("small",String(group.tracks.length),h);
          group.tracks.forEach(([name,artist],ti)=>{
            const key=gi+":"+ti,row=el("div",null,panel,"uncrate-track");
            const song=el("div",null,row);el("strong",name,song);el("small",artist,song);
            const play=button("▶",()=>{
              playButtons.forEach(b=>b.classList.toggle("is-requested",b===play));
              playbackStatus.hidden=false;
              playbackStatus.textContent=name+" — Spotify playback is not connected in this example.";
            },row,true,"uncrate-play");
            play.setAttribute("aria-label","Play "+name);playButtons.push(play);
            const label=el("label",null,row,"uncrate-check");
            const check=el("input",null,label);check.type="checkbox";check.checked=selection.has(key);
            check.setAttribute("aria-label","Approve "+name+" for "+group.name);
            check.addEventListener("change",()=>{check.checked?selection.add(key):selection.delete(key);update();});
            checks.push({key,check});
          });
        });
        playbackStatus=el("p","",panel,"uncrate-playback-status");playbackStatus.hidden=true;playbackStatus.setAttribute("role","status");
        note(panel,"The original playlist stays unchanged.");
        const f=footer(panel);button("← Back",()=>journey(1),f,true);
        const add=button("",()=>journey(3),f);
        function update(){
          all.textContent=selection.size===placements?"Clear all":"Approve all";
          add.textContent=kind==="song"?"Add to "+selection.size+" "+(selection.size===1?"playlist":"playlists"):"Add "+selection.size+" "+(selection.size===1?"song":"songs");
          add.disabled=selection.size===0;
          checks.forEach(({key,check})=>check.checked=selection.has(key));
        }
        all.addEventListener("click",()=>{if(selection.size===placements)selection.clear();else checks.forEach(x=>selection.add(x.key));update();});
        update();
      }else {
        el("div",String(selection.size),panel,"uncrate-match-count uncrate-big-number");panel.append(heading);
        for(const [gi,g] of example.groups.entries()) {
          const n=g.tracks.filter((_,ti)=>selection.has(gi+":"+ti)).length;
          if(n)note(panel,n+" to "+g.name);
        }
        note(panel,"This is a demo. No Spotify playlists were changed.");
        button("Start over",()=>chooseMode(true),panel);
      }
      if(step<3)note(panel,"Pending native AI · Illustrative matches only.");
      focus(heading);
    }
    chooseMode();
    return {dispose(){alive=false;epoch++;host.replaceChildren();}};
  }
  window.CratedUncrate = Object.freeze({mount});
})();
