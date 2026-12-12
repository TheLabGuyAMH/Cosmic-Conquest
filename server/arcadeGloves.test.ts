import assert from "node:assert/strict";
import { test } from "node:test";
import { ARCADE_HERO as H, ARCADE_STEP_MS as tick, routeFor } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { hunterFrame } from "../client/src/arcade/hunter.js";
import { hunterParts, runningPose, solveLeg } from "../client/src/arcade/stride.js";
import { rollingFrame } from "../client/src/arcade/machinery.js";

const rest = {fire:false,jump:false,dash:false,left:false,right:false,special:false};
function duel(wide = true, boss = ARCADE_BOSSES["red-sands"]) {
  const s = newSim(boss,"normal",157,wide);
  s.reel = 0;
  s.act = 2;
  return s;
}

test("an upward shot at the end of a backward step stays on the last row", () => {
  const s = duel();
  s.arena.boss.y -= 80;
  s.hero.stride = -7.105427357601002e-15;
  s.hero.stepTravel = -H.speed*tick/1000;
  for(const alpha of [0,.25,.75,1]) assert.equal(runningPose(s,alpha).frame,8);
  s.hero.stride = -.01;
  assert.equal(runningPose(s).frame,11);
});

test("both boots stay planted as the belt lowers and the hunter rises in six ticks", () => {
  for (const wide of [true,false]) {
    const s = duel(wide);
    const points = [];
    const poses = new Set<number>();
    for(let n=0;n<=19;n++) {
      step(s,{...rest,fire:true,drop:n>0 && n<=13});
      const a = hunterFrame(s,true);
      assert.ok(a.articulated);
      points.push(a.height);
      const shoes = hunterParts(a).filter(p=>p.sheet==="runner" && p.frame===14);
      assert.equal(shoes.length,2);
      assert.ok(shoes.every(p=>Math.abs(p.y+5.72*a.scale)<.001));
      assert.ok(Math.abs(shoes[0].x-shoes[1].x-36*a.scale)<.001);
      if(n>0 && n<19) {
        assert.ok(a.flight && a.key==="guard");
        poses.add(a.frame);
        const ankle = a.flight.near;
        assert.ok(solveLeg(a.height,ankle.x,ankle.y-a.height,ankle.tilt,true).kneeY < -4);
      }
    }
    assert.equal(s.hero.duckMs,0);
    assert.ok(poses.size>=6 && Math.min(...points)<27 && points.at(-1)! > 37);
    assert.ok(points.slice(1).every((v,i)=>Math.abs(v-points[i])<5));
  }
});

test("a travelling duck keeps footwork, and a dash or jump breaks out on the first tick",()=>{
  for (const action of ["jump","dash"]) {
    const s = duel();
    for(let n=0;n<12;n++) step(s,{...rest,right:true,drop:true});
    assert.ok(s.hero.stepTravel>0 && s.hero.stride>0 && s.hero.duckMs===100);
    step(s,{...rest,[action]:true,drop:true});
    assert.equal(s.hero.duckMs,0);
    assert.ok(s.events.includes(action as "jump"|"dash"));
    assert.notEqual(hunterFrame(s,false).key,"guard");
  }
});

test("contact in a somersault starts a rebound from the current ankles and turn",()=>{
  for(const wide of [true,false]) for (const wait of [5,12,18,24,31]) {
    const s = duel(wide), h = s.hero;
    for(let n=0;n<wait;n++)step(s,{...rest,jump:n===0,jumpHeld:true});
    // At contact the clock has advanced but the launch impulse has not.
    const prior = hunterFrame({...s,t:s.t+tick},false);
    assert.ok(prior.articulated && prior.flight);
    const x = h.x+H.width/2,y = h.y+H.height/2;
    s.projectiles.push({x,y,px:x,py:y,vx:0,vy:0,r:7,pink:true});
    step(s,{...rest,jump:true});
    const slap = hunterFrame(s,false);
    assert.ok(slap.articulated && slap.flight && slap.key==="guard");
    assert.deepEqual(slap.flight,prior.flight);
    assert.ok(h.vy<0);
    const frames = new Set<number>();
    for(let i=0;i<20;i++) {
      step(s,{...rest,fire:true});
      const a = hunterFrame(s,true);
      assert.ok(a.articulated);
      if(a.key==="guard") frames.add(a.frame);
      for(const p of hunterParts(a)) assert.ok(Number.isFinite(p.x+p.y+p.angle));
      if (s.events.includes("shot")) {
        assert.ok(Math.abs(s.shots.at(-1)!.px-(h.x+H.width/2+a.handX))<.001);
      }
    }
    assert.ok(frames.size>=5);
    assert.equal(h.contact,undefined);
    assert.equal(s.stats.parries,1);
  }
});

test("a missed slap follows the original ballistic arc and lowers the hands",()=>{
  const s=duel(), plain=duel();
  for(let n=0;n<34;n++) {
    step(s,{...rest,jump:n===0||n===11,jumpHeld:true});
    step(plain,{...rest,jump:n===0,jumpHeld:true});
    assert.equal(s.hero.y,plain.hero.y);
    assert.equal(s.hero.clearance,plain.hero.clearance);
    const a=hunterFrame(s,false);
    if(n===18) assert.equal(a.key,"guard");
    if(n===24) assert.equal(a.key,"tumble");
  }
  assert.equal(s.meter,0);
});

test("all fifteen low hazards roll at deck level, with a safe hop and an unsafe standing lane",()=>{
  for(const boss of Object.values(ARCADE_BOSSES)) for(const phase of [1,2,3]) {
    const world = routeFor(boss.bounty).frame;
    for(const jump of [false,true]) {
      const s=duel(true,boss);
      s.phase=phase;
      const index=boss.phases[phase-1].attacks.findIndex(a=>a.kind==="wave");
      assert.ok(index>=0);
      s.attack={state:"telegraph",ms:1,index,fired:0,nextMs:0};
      step(s,rest);
      step(s,rest);
      const p=s.projectiles.at(-1)!;
      assert.equal(p.motion,"wave");
      assert.equal(p.y+p.h!,s.arena.ground);
      const art=rollingFrame(p,world,p.x,0);
      assert.ok(art.frame>=4*world && art.frame<4*world+4);
      assert.ok(Math.abs(art.size*82/144-p.h!)<.001);
      assert.ok(p.w!>.65*p.h! && p.w!<=1.2*p.h!);
      p.x = s.hero.x + H.width/2-p.vx*.34;
      for(let i=0;i<31;i++)step(s,{...rest,jump:jump && i===0,jumpHeld:true});
      assert.equal(s.stats.hitsTaken,jump ? 0 : 1);
    }
  }
});

test("a passing rival turns the hunter through the front view with both boots planted",()=>{
  for (const wide of [true,false]) for (const duck of [true,false]) {
    const s = duel(wide);
    for(let n=0; n<8; n++) step(s,{...rest,drop:duck});
    s.hero.x=130;
    s.crossing={age:340,travel:700,high:true};
    s.arena.boss.y-=58;
    const frames=[];
    for (let i=7; i>=-7; i-=2) {
      s.arena.boss.x = s.hero.x+11-42 + i*(wide?10:6.5);
      const a=hunterFrame(s,true);
      assert.ok(a.articulated && a.key==="pivot");
      frames.push(a.frame);
      const soles=hunterParts(a).filter(p=>p.sheet==="runner" && p.frame===14);
      assert.ok(soles.every(p=>Math.abs(p.y+5.72*a.scale)<.001));
      if(Math.abs(i)===1 && duck) assert.ok(Math.abs(a.handX)<3);
    }
    assert.deepEqual(frames,[0,1,2,3,3,2,1,0].map(f=>f+(duck?4:8)));
  }
});
