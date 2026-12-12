import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_HERO as H, ARCADE_STEP_MS as tick } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { hunterFrame, finishMotion } from "../client/src/arcade/hunter.js";
import { hunterParts, solveLeg } from "../client/src/arcade/stride.js";
import { crewMotion } from "../client/src/arcade/crew.js";
import { advanceRoute } from "../client/src/arcade/pursuit.js";
import { beforeMove, moveHunter } from "../client/src/arcade/movement.js";

const idle = { fire:false, jump:false, left:false, right:false, dash:false, special:false };
function arena(wide = true) {
  const s = newSim(ARCADE_BOSSES["heart-of-luna"],"normal",42,wide);
  s.hero.x = s.hero.px = s.arena.width*.38;
  s.reel = 0;
  return s;
}

function checkJoints(art: ReturnType<typeof hunterFrame>) {
  assert.ok(art.articulated && art.flight && art.key === "rush");
  for (const foot of [art.flight.far,art.flight.near]) {
    const distance = Math.hypot(foot.x,foot.y);
    assert.ok(distance > 1 && distance <= 43, String(distance));
    const bottom = Math.max(14*Math.sin(foot.tilt),-4*Math.sin(foot.tilt))+5.8*Math.cos(foot.tilt);
    assert.ok(foot.y+bottom <= art.height+.1, JSON.stringify(foot));
  }
  assert.ok(hunterParts(art).every(p=>Number.isFinite(p.x+p.y+p.angle)));
}

test("a left or right dash follows the glove through push, glide and recovery",()=>{
  for (const wide of [false,true]) for (const dir of [-1,1]) for (const air of [false,true]) {
    const s = arena(wide);
    const h = s.hero;
    if (air) for(let n=0;n<10;n++) step(s,{...idle,jump:n===0,jumpHeld:true});
    const frames = new Set<number>();
    for (let i=0;i<11;i++) {
      step(s,{...idle,fire:true,dash:i===0,left:dir<0,right:dir>0});
      if (!h.dashMs) break;
      assert.equal(h.dashDir,dir);
      const drawn = hunterFrame(s,true);
      if (i===0) {
        assert.ok(dir*drawn.handX > 0);
        assert.equal(s.shots[0].px,h.x+H.width/2+dir*drawn.handX);
        assert.equal(s.shots[0].py,h.y+H.height-drawn.handY);
      }
      for (const alpha of [0,.25,.5,.75,1]) {
        const pose = hunterFrame(s,true,undefined,alpha);
        checkJoints(pose);
        frames.add(pose.frame);
      }
    }
    assert.deepEqual([...frames],[0,1,2,3,4,5,6,7]);
    assert.equal(h.dashMs,0);
    assert.notEqual(hunterFrame(s,true).key,"rush");
  }
});

test("steer after five impact ticks, interrupt with an action, remain invulnerable",()=>{
  for (const action of ["steer","jump","dash","parry"]) {
    const s=arena();
    const h=s.hero;
    s.projectiles.push({x:h.x+11,y:h.y+22,px:h.x,py:h.y,vx:-1,vy:0,r:8,pink:false});
    step(s,idle);
    assert.equal(hunterFrame(s,false).frame,8);
    for(let n=0;n<6 && s.hitStopMs>0;n++) step(s,idle);
    if(action!=="steer") {
      moveHunter(s,{...idle,jump:action==="jump",dash:action==="dash"},beforeMove(s),action==="parry");
      assert.equal(h.recoilMs,0);
      assert.equal(h.dashMs>0,action==="dash");
    } else {
      for(let n=0;n<16;n++) {
        if (h.recoilMs) checkJoints(hunterFrame(s,false));
        step(s,{...idle,right:true});
        if(n<5) assert.equal(h.vx,-100);
        if(n===5) assert.ok(h.vx>-100);
      }
      assert.equal(h.recoilMs,0);
      assert.ok(h.grounded);
    }
    assert.ok(h.hurtMs>0);
  }
});

test("loss folds onto the deck only after the fall, without changing game state",()=>{
  for(const rise of [0,70,160]) {
    const s=arena();
    s.over="lost";
    s.hero.y-=rise;
    const before=JSON.stringify(s);
    for(let ms=0;ms<=1100;ms+=5) {
      const f=finishMotion(s,ms);
      const art=hunterFrame(s,false,f);
      checkJoints(art);
      assert.equal(art.frame>=13,f.contact>=0);
      if (art.articulated && art.flight && f.contact >= 0) {
        for (const ankle of [art.flight.far,art.flight.near]) {
          const leg=solveLeg(art.height,ankle.x,ankle.y-art.height,ankle.tilt,false);
          assert.ok(leg.kneeY <= -5,"the knee must stay above the deck");
        }
      }
      if (f.contact>190) assert.ok(art.articulated && art.height===26 && art.frame===15);
    }
    assert.equal(JSON.stringify(s),before);
  }
});

test("the key accelerates steadily and the clock lands, loads and tucks at its apex",()=>{
  assert.equal(crewMotion(1,800,false).pace,.62);
  assert.equal(crewMotion(1,1000,false).pace,1);
  assert.equal(crewMotion(1,1200,false).pace,1.38);
  assert.equal(crewMotion(3,940,false).lift,0);
  assert.equal(crewMotion(3,1010,false).frame,0);
  assert.equal(crewMotion(3,1390,false).lift,47);
  assert.equal(crewMotion(3,1390,false).frame,2);
  for (let world=0;world<5;world++) {
    const frames=new Set<number>();
    for(let n=0;n<160;n++) {
      const m=crewMotion(world,n*tick,false);
      assert.ok(m.frame>=0 && m.frame<5 && m.lift>=0 && m.pace>0);
      frames.add(m.frame);
    }
    assert.equal(frames.size,world===2 ? 4 : 5);
  }
});

test("light runners have one entrance cue and throwers keep the warning clear",()=>{
  for(const heavy of [true,false]) {
    const s=arena();
    s.beat=5;
    s.runners.push({x:400,y:0,px:400,py:0,age:0,castMs:0,high:false,hp:4,flash:0,fired:!heavy});
    for(let i=0;i<76;i++) advanceRoute(s,tick);
    assert.deepEqual(s.events,[heavy ? "throw":"arrive"]);
  }
});
