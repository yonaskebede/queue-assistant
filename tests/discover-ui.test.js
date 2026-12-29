// Run with node --test tests/discover-ui.test.js. No Spotify or browser calls.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
const app=read("index.html"),showcase=read("discover.html"),css=read("brand-discovery-v2.css");
const appSvg=JSON.parse(app.match(/generate\.insertAdjacentHTML\("beforeend",(".*?")\);/)[1]);
const publicSvg=showcase.match(/<svg class="brand-dig-icon brand-loader"[\s\S]*?<\/svg>/)[0];
const normalize=s=>s.replace(/(?:app|public)-discovery-loader/g,"loader").replace(/width="(?:128|190)" height="(?:87|130)"/,'width="" height=""').replace(/ style="[^"]*"/,"");
test("Discover active selection restores the original glyph size without changing touch targets",()=>{
 assert.match(app,/\.analyze-mode svg\{width:37\.4px;height:37\.4px;display:block;transition:width \.15s ease,height \.15s ease\}/);
 assert.match(app,/\.analyze-mode\[aria-pressed="true"\] svg\{width:44px;height:44px\}/);
 assert.match(app,/\.brand-count-glyph\{display:block;height:22\.1px;/);
 assert.match(app,/\.count-circle\[aria-pressed="true"\] \.brand-count-glyph\{height:26px\}/);
 assert.match(app,/width:57px;height:57px;flex:0 0 57px/);
 assert.match(app,/width:52px;flex-basis:52px/);
 assert.match(app,/\.deck-generate \.brand-dig-icon\{width:211\.2px/);
 assert.match(app,/@media\(prefers-reduced-motion:reduce\)\{[^\n]*\.brand-count-glyph\{transition:none\}\}/);
});
test("both Discover loaders use matching wrap geometry with overlapping top and bottom bar joins",()=>{
 assert.equal(normalize(appSvg),normalize(publicSvg));
 const mask=appSvg.match(/<mask id="app-discovery-loader-wrap-ring"[\s\S]*?<\/mask>/)[0];
 assert.match(mask,/<rect x="30" y="65" width="280" height="150" rx="25" fill="white"\/>/);
 assert.match(mask,/<rect x="55" y="90" width="230" height="100" rx="12.5" fill="black"\/>/);
 assert.ok(mask.includes("<path d=\"M126.861 88.5 h52 L177.587 91.5 H125.587 Z M204.861 88.5 h52 L255.587 91.5 H203.587 Z M84.413 188.5 h52 L135.140 191.5 H83.140 Z M162.413 188.5 h52 L213.140 191.5 H161.140 Z\" fill=\"white\"/>"));
 assert.ok(appSvg.includes("M254.724 65 H266.836 L255.587 91.5 H254.087 L254.724 90 Z"));
 assert.match(appSvg,/M256\.224 77\.5 H55 A12\.5 12\.5 0 0 0 42\.5 90/);
 assert.match(css,/36\.828645% \{ opacity: 1; \}/);
 assert.match(css,/0%, 36\.828645% \{ stroke-dashoffset: 100; \}/);
 assert.match(css,/66\.240409%, 100% \{ stroke-dashoffset: 0; \}/);
 assert.match(css,/91\.815857%, 100% \{ transform: translateY\(0\); \}/);
 assert.match(app,/DISCOVERY_PREVIEW_MS=2346/);
 assert.match(read("discover-demo.js"),/PREVIEW_MS = 2346/);
});
