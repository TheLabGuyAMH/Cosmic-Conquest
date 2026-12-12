import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { aimSide, crossingPose, leadingEdge } from "../client/src/arcade/crossing.js";
import { driverPose } from "../client/src/arcade/rivals.js";

const idle = { left:false, right:false, jump:false, fire:false, special:false, dash:false };
const cases = Object.values(ARCADE_BOSSES);

function faceOff(boss: typeof cases[number], wide: boolean, high: boolean) {
  const sim = newSim(boss, "normal", 8, wide);
  sim.act = 2;
  sim.reel = 0;
  sim.attack.index = boss.phases[0].attacks.findIndex(a=>a.kind === (high ? "swoop" : "slide"));
  assert.ok(sim.attack.index > 0);
  sim.attack.ms = 0;
  return sim;
}

test("high and low passes cross the stage, hurt only on the way in and respect ducking and jumping", () => {
  for (const boss of cases) for (const wide of [true,false]) for (const high of [true,false]) {
    for (const dodge of [false,true]) {
      const sim = faceOff(boss,wide,high);
      const b = sim.arena.boss;
      const home = b.x;
      const frames = new Set<number>();
      let warnings = 0, live = 0, launched = false, jumped = false, returned = false;
      sim.hero.x = wide ? 167 : 93;
      for (let i=0;i<290;i++) {
        const c = sim.crossing;
        const jump = !!c && dodge && !high && !jumped && c.age > c.travel*.36;
        if (jump) jumped = true;
        step(sim,{...idle,drop:dodge && high,jump,jumpHeld:dodge});
        if (sim.attack.state === "telegraph") warnings++;
        if (sim.events.includes(high ? "swoop" : "slide")) launched = true;
        if (leadingEdge(sim)) live++;
        const pose = crossingPose(sim);
        if (pose) frames.add(pose.frame);
        if (sim.events.includes("hurt")) assert.ok(leadingEdge(sim));
        assert.ok(b.y+b.h <= sim.arena.ground+.001);
        assert.ok(Math.abs(b.x-b.px) < 16 && Math.abs(b.y-b.py)<16,
          [boss.bounty,wide,high,b.x-b.px,b.y-b.py].join(" "));
        if (dodge) assert.equal(sim.hero.x,wide ? 167 : 93);
        if (launched && !sim.crossing) { returned = true; break; }
      }
      assert.ok(returned && warnings>=65 && live>32);
      for (const frame of [4,5,6,8,9,10,11,high?10:7]) assert.ok(frames.has(frame));
      assert.equal(sim.hero.hp, dodge ? 3 : 2, [boss.bounty,wide,high,dodge].join(" "));
      assert.equal(b.x,home);
      assert.equal(b.y+b.h,sim.arena.ground);
    }
  }
});

test("the hunter can turn, hit the rival behind them, and keep the arena through the return",()=>{
  for (const wide of [true,false]) for (const high of [true,false]) {
    const sim = faceOff(cases[0],wide,high);
    sim.hero.x = wide ? 293 : 154;
    let sawLeft = false, leftHit = false, inAir = false;
    for (let i=0;i<270;i++) {
      const reply = aimSide(sim)<0;
      step(sim,{...idle,fire:reply});
      if (reply && sim.shots.some(s=>s.vx<0)) sawLeft = true;
      if (sim.events.includes("hit") && aimSide(sim)<0 && !leftHit) {
        leftHit = true;
        sim.bossHp = sim.bossMaxHp*.64;
      }
      if (sim.crossing) {
        assert.equal(sim.phase,1);
        if (leftHit && sim.arena.boss.y+94 < sim.arena.ground-115) inAir = true;
      }
      if (sim.phase===2) break;
    }
    assert.ok(sawLeft && leftHit && inAir);
    assert.equal(sim.phase,2);
    assert.equal(aimSide(sim),1);
    assert.ok(!sim.crossing);
  }
});

test("cards stop a pass before takeoff, and the seven cockpit drawings react to the throw clock",()=>{
  for (const boss of cases) for (const high of [true,false]) {
    const sim = faceOff(boss,true,high);
    sim.meter = 1;
    step(sim,idle);
    step(sim,{...idle,special:true});
    let countered = false;
    for (let n=0;n<104;n++) {
      step(sim,idle);
      assert.ok(!sim.crossing);
      if (sim.staggerMs>0) countered = true;
    }
    assert.ok(countered);
  }
  const sim = faceOff(cases[0],true,false);
  sim.attack.state="telegraph";
  const poses = new Set<number>();
  for (let ms=950;ms>0;ms-=17) {
    sim.attack.ms=ms;
    poses.add(driverPose(sim,false));
  }
  sim.attack.state="rest";
  for (let ms=380;ms>=0;ms-=17) {
    sim.throwMs=ms;
    poses.add(driverPose(sim,false));
  }
  sim.staggerMs=650;
  poses.add(driverPose(sim,false));
  assert.deepEqual([...poses].sort(),[0,1,2,3,4,5,6]);
});


test("a phone jump has room for early and late input, and the swoop catches a jump through the torso",()=>{
  for (const mode of ["easy","normal"] as const) {
    const times = mode === "easy" ? [380,570] : [260,490];
    for (const high of [false,true]) for (const time of times) {
      const sim = faceOff(cases[0],false,high);
      sim.mode = mode;
      sim.hero.x = 93;
      let launched = false;
      for (let i=0;i<190;i++) {
        const jump = !launched && (sim.crossing?.age ?? 0) >= time;
        if (jump) launched = true;
        step(sim,{ ...idle, jump, jumpHeld:true });
      }
      assert.ok(launched);
      assert.equal(sim.stats.hitsTaken, Number(high));
    }
  }
});

test("the opening crew passes the hunter before the rival reaches the same lane",()=>{
  for (const wide of [true,false]) for (const boss of cases) {
    const sim = newSim(boss,"normal",52,wide);
    sim.act = 2;
    sim.reel = 0;
    let active = 0;
    for (let i=0;i<467;i++) {
      step(sim,idle);
      const edge = leadingEdge(sim);
      if (!edge) continue;
      active++;
      const crew = sim.projectiles.find(p=>p.crew);
      if (crew) assert.ok(crew.x+42 < edge.x);
    }
    assert.ok(active>0);
  }
});
