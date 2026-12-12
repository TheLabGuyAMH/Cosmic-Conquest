import assert from "node:assert/strict";
import { test } from "node:test";
import { ARCADE_STEP_MS } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { aimY, gesture, throwOrigin } from "../client/src/arcade/gesture.js";
import { newSim, step } from "../client/src/arcade/sim.js";

const idle = { fire:false, jump:false, dash:false, special:false, left:false, right:false };

test("each rider releases from the illustrated grip, including repeat throws", () => {
  const release = {aimed:2, spread:7, wave:10, rain:6};
  for (const wide of [true,false]) {
    for (const boss of Object.values(ARCADE_BOSSES)) {
      const actions = new Set<string>();
      for (const phase of [1,2]) {
        for (const [index, attack] of boss.phases[phase-1].attacks.entries()) {
          const kind = attack.kind;
          if (kind !== "aimed" && kind !== "spread" && kind !== "wave" && kind !== "rain") continue;
          const s = newSim(boss,"normal",13,wide);
          s.act = 2;
          s.phase = phase;
          s.reel = 0;
          s.attack = {index,state:"telegraph",ms:attack.telegraphMs,nextMs:0,fired:0};
          const frames = new Set<number>();
          let count = 0;
          const throws = kind === "spread" ? 1 : attack.count;
          for (let k=0; k<300 && count < throws; k++) {
            step(s,idle);
            const frame = gesture(s);
            if (frame !== undefined) frames.add(frame);
            if (!s.events.includes("throw")) continue;
            count++;
            assert.equal(frame,release[kind],boss.bounty+" "+kind);
            const origin = throwOrigin(s,attack);
            const p = s.projectiles.at(-1)!;
            if (kind === "rain") {
              assert.ok(p.age! < 0 && p.y === 62);
            } else if (kind === "wave") {
              assert.equal(p.px,origin.x-10);
              assert.equal(p.y+p.h!,s.arena.ground);
            } else {
              assert.equal(p.px,origin.x);
              assert.equal(p.py,origin.y);
              assert.ok(p.px < s.arena.boss.x && p.py >= 40);
            }
          }
          assert.equal(count,throws);
          assert.ok(frames.size >= 3);
          actions.add(kind);
        }
      }
      assert.deepEqual([...actions].sort(),Object.keys(release).sort());
    }
  }
});

test("the warning holds the rain still without delaying its flight", () => {
  const s = newSim(ARCADE_BOSSES["red-sands"],"normal",5,true);
  s.act = 2;
  s.reel = 0;
  s.attack = {index:s.boss.phases[0].attacks.findIndex(a=>a.kind==="rain"),state:"telegraph",ms:5,nextMs:0,fired:0};
  step(s,idle);
  step(s,idle);
  const drop = s.projectiles[0];
  const x = drop.x;
  for (let ticks=1; ticks<=33; ticks++) {
    assert.equal(drop.x,x);
    const flight = -10 + drop.vy*ticks*ARCADE_STEP_MS/1000;
    assert.ok(Math.abs(drop.y-Math.max(62,flight)) < .0001);
    step(s,idle);
  }
});

test("Quill locks one column per slam and sounds a single warning before it falls", () => {
  const s = newSim(ARCADE_BOSSES["red-sands"],"normal",2,false);
  s.act = 2;
  s.reel = 0;
  s.attack = {index:0,state:"telegraph",ms:5,nextMs:0,fired:0};
  step(s,idle);
  step(s,idle);
  const stamp = s.projectiles.find(p=>p.motion==="stamp")!;
  const start = stamp.x;
  let knocks = 0;
  for (let i=0;i<36;i++) {
    step(s,{...idle,right:true});
    if(s.events.includes("lock")) {
      knocks++;
      assert.ok(stamp.age! <= -180);
    }
    assert.equal(stamp.x,start);
    if (stamp.age! < 0) assert.equal(stamp.y,74);
  }
  assert.ok(stamp.y>74 && start<s.hero.x);
  assert.equal(knocks,1);
});

test("stunned rivals clutch, bend and stand again before another attack", () => {
  const s = newSim(ARCADE_BOSSES["heart-of-luna"],"normal",5,true);
  s.act = 2;
  s.reel = 0;
  s.staggerMs = 650;
  const frames = new Set<number>();
  for(let i=0; i<42; i++) {
    const frame = gesture(s);
    if(frame !== undefined) frames.add(frame);
    step(s,idle);
  }
  assert.deepEqual([...frames],[12,13,14,11,15]);
  assert.equal(gesture(s),undefined);
});

test("aim tracks the ribs through the low release while old shots keep their path", () => {
  const s = newSim(ARCADE_BOSSES["red-sands"],"normal",3,true);
  s.act = 2;
  s.reel = 0;
  for (let i=0;i<15;i++) step(s,idle);
  const standing = aimY(s);
  assert.ok(standing<s.arena.ground-100);
  s.attack = {index:s.boss.phases[0].attacks.findIndex(a=>a.kind==="wave"),state:"telegraph",ms:18,nextMs:0,fired:0};
  step(s,{...idle,fire:true});
  const shot = s.shots[0];
  const slope = shot.vy/shot.vx;
  assert.ok(Math.abs(shot.py+(s.arena.boss.x+36-shot.px)*slope-aimY(s)) < .01);
  for (let i=0;i<8;i++) {
    const y = aimY(s);
    step(s,idle);
    assert.ok(Math.abs(aimY(s)-y) <= 6.001);
    assert.equal(shot.vy/shot.vx,slope);
  }
  assert.ok(aimY(s)>standing+28);
});
