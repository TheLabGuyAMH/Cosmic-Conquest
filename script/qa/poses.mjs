// Use the shipped offline games and recorded inputs. Inspect real ink,
// including every hit between attacks, instead of trusting joint coordinates.
import puppeteer from "puppeteer-core";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const out = resolve(process.env.OUT || "script/qa/shots/poses");
mkdirSync(out, { recursive:true });
const runs = ["adventure","world-inputs"].flatMap(name =>
  JSON.parse(readFileSync("mars/"+name+".json","utf8")));
const browser = await puppeteer.launch({
  executablePath:process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless:true, args:["--autoplay-policy=no-user-gesture-required","--disable-background-networking"],
});
try {
  const launcher = await browser.newPage();
  await launcher.goto(pathToFileURL(resolve("dist/mars/Play Cosmic Conquest.html")).href);
  const games = await launcher.evaluate(()=>Array.from(document.links,a=>a.href));
  await launcher.close();
  assert.equal(games.length,5);
  for (const wide of [true,false]) for (const file of games) {
    const page = await browser.newPage();
    await page.setViewport(wide ? {width:1280,height:720} : {width:390,height:844,isMobile:true,hasTouch:true});
    await page.evaluateOnNewDocument(()=>window.__screening=true);
    await page.goto(file);
    await page.waitForFunction(()=>window.__screening?.state?.scene==="title");
    const id = await page.evaluate(()=>MEDIA.boss.bounty);
    const run = runs.find(r=>r.wide===wide && r.routed && r.mode==="normal" && (r.id??"red-sands")===id);
    const result = await page.evaluate(replay,run.tape);
    const name = id+(wide?"-wide":"-phone");
    const {strip,...metrics}=result;
    writeFileSync(out+"/"+name+".png",Buffer.from(strip,"base64"));
    console.log(name,metrics);
    await page.close();
    assert.equal(metrics.result,"won",name);
    assert.ok(metrics.poses>=5 && metrics.hits>0 && metrics.frames>=84,name);
    assert.ok(metrics.maxGap<1,name+" boots separated from the floor");
    assert.equal(metrics.misses,0,name+" sparks missed the figure");
  }
} finally {
  await browser.close();
}

async function replay(tape) {
  const r = window.__screening;
  await r.activate("go");
  for (let n=0; n<2; n++) {
    for (let i=0; i<3; i++) await r.activate("pick"+i);
    await r.activate("next");
  }
  for (const choice of [MEDIA.story?.puzzle.answer??1,MEDIA.story?.device.answer??0]) {
    await r.activate("pick"+choice);
    await r.activate("tag");
  }
  await r.activate("ride");
  const s = r.state.episode.sim;
  const canvas = document.querySelector("canvas");
  const ctx = canvas.getContext("2d"), draw = ctx.drawImage;
  const cells = new Map(), sources = new Map(), pictures = new Map();
  let figure, spark;
  const scratch = document.createElement("canvas");
  scratch.width=scratch.height=320;
  const ink = scratch.getContext("2d",{willReadFrequently:true});
  ctx.drawImage = function(img,sx,sy,sw,sh,...dest) {
    draw.apply(this,arguments);
    if (sw!==320 && sw!==128) return;
    if (!sources.has(img)) sources.set(img,Object.keys(MEDIA.art).find(k=>img.src===MEDIA.art[k]));
    const sheet=sources.get(img);
    if (sheet==="streaks" && dest[2]===38) spark=this.getTransform();
    if (sheet!=="flourish" && sheet!=="spill") return;
    if (figure) throw Error("More than one body");
    const id=sheet+(sy/sh*4+sx/sw);
    if (!cells.has(id)) {
      ink.clearRect(0,0,320,320);
      ink.drawImage(img,sx,sy,320,320,0,0,320,320);
      const pixels=ink.getImageData(0,0,320,320).data;
      const edge=[];
      for (let x=0;x<320;x++) for (let y=319;y>=0;y--) {
        if (pixels[(y*320+x)*4+3]<128) continue;
        edge.push([x+.5-160,y+1-160]);
        break;
      }
      cells.set(id,{pixels,edge});
    }
    figure={id,m:this.getTransform(),scale:dest[2]/sw,...cells.get(id)};
  };
  const changes=new Map(tape.split(" ").map(t=>[parseInt(t,10),t.replace(/^\d+/,"")]));
  const keys={L:"ArrowLeft",R:"ArrowRight",D:"ArrowDown",J:"ArrowUp",S:"ShiftLeft",X:"KeyX"};
  let prev="",frames=0,hits=0,misses=0,maxGap=0;
  for (let j=0;j<15000 && !s.over;j++) {
    const held=changes.get(j)??prev;
    for (const [key,code] of Object.entries(keys))
      if (prev.includes(key)!==held.includes(key)) r.useKey(code,held.includes(key));
    prev=held;
    r.tick();
    if (!s.stance || s.staggerMs || s.phase>2 || s.over) continue;
    figure=spark=undefined;
    r.draw();
    if (!figure) throw Error("Missing whole figure at tick "+j);
    const {id,m,scale,pixels,edge}=figure;
    const b=s.arena.boss;
    const floor=b.y+b.h;
    const shake=s.shakeMs>0 && !matchMedia("(prefers-reduced-motion: reduce)").matches ? 1.2*Math.cos(s.t/13) : 0;
    const bottom=Math.max(...edge.map(([x,y])=>m.f+(m.b*x+m.d*y)*scale))/2;
    maxGap=Math.max(maxGap,Math.abs(bottom-floor-shake));
    frames++;
    if (spark) {
      hits++;
      const pos=m.inverse().transformPoint({x:spark.e,y:spark.f});
      const x=Math.floor(pos.x/scale+160), y=Math.floor(pos.y/scale+160);
      if (x<0 || x>=320 || y<0 || y>=320 || pixels[(y*320+x)*4+3]<128) misses++;
    }
    // One unscaled body per pose, preferring an impact over a clean hold.
    if (!pictures.has(id) || (spark && !pictures.get(id).hit)) {
      const crop=ctx.getImageData(Math.round(m.e)-248,Math.round(floor*2)-408,496,432);
      pictures.set(id,{crop,hit:!!spark});
    }
  }
  const strip=document.createElement("canvas");
  strip.width=496*3;
  strip.height=432*Math.ceil(pictures.size/3);
  let i=0;
  for (const {crop} of pictures.values()) {
    strip.getContext("2d").putImageData(crop,(i%3)*496,Math.floor(i/3)*432);
    i++;
  }
  return {result:s.over,poses:i,frames,hits,misses,maxGap,strip:strip.toDataURL().split(",")[1]};
}
