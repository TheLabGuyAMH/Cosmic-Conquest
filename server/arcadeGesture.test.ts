import assert from "node:assert/strict";
import { test } from "node:test";
import { ARCADE_STEP_MS } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { aimX, aimY, gesture, throwOrigin } from "../client/src/arcade/gesture.js";
import { counter, recoil } from "../client/src/arcade/spill.js";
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
  counter(s);
  const frames = new Set<number>();
  for(let i=0; i<42; i++) {
    const frame = recoil(s)?.pose;
    if(frame !== undefined) frames.add(frame);
    step(s,idle);
  }
  assert.deepEqual([...frames],[0,1,2,3,4,5,6,7]);
  assert.equal(recoil(s),undefined);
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
  assert.ok(Math.abs(shot.py+(aimX(s)-shot.px)*slope-aimY(s)) < .01);
  for (let i=0;i<8;i++) {
    const y = aimY(s);
    step(s,idle);
    assert.ok(Math.abs(aimY(s)-y) <= 6.001);
    assert.equal(shot.vy/shot.vx,slope);
  }
  assert.ok(aimY(s)>standing+28);
});

// Check the actual frame visible after each simulation tick. In particular,
// a short volley and a long one must both pass the elbow before each toss.
test("the lead foot plants once, then every pitch turns through a full cycle", () => {
  const intervals = new Set<number>();
  for (const boss of Object.values(ARCADE_BOSSES)) for (const phase of [1,2]) {
    const list = boss.phases[phase-1].attacks;
    for (const [index, attack] of list.entries()) {
      if (attack.kind !== "aimed" && attack.kind !== "wave") continue;
      for (const wide of [true,false]) {
        const s = newSim(boss,"normal",29,wide);
        s.act = 2;
        s.reel = 0;
        s.phase = phase;
        s.attack = { index,state:"telegraph",ms:attack.telegraphMs,nextMs:0,fired:0 };
        const wave = attack.kind === "wave";
        const pitch = wave ? [10,25,26,27,28,8,9,24] : [2,19,20,21,22,1,17,18];
        let frames: number[] = [], plants = 0;
        let fired = 0, start = 0;
        for (let k=0;k<300;k++) {
          s.hero.hurtMs = 400;
          step(s,idle);
          const frame = gesture(s);
          if (s.events.includes("plant")) {
            assert.equal(frame,wave ? 9 : 1);
            plants++;
          }
          if (s.events.includes("throw")) {
            assert.equal(frame,pitch[0]);
            if (fired++ === 0) {
              assert.equal(plants,1);
              start = s.t;
            } else {
              intervals.add(attack.intervalMs);
              assert.deepEqual(frames,pitch,boss.bounty+" interval "+attack.intervalMs);
              const gap = (fired-1)*attack.intervalMs;
              assert.ok(Math.abs(s.t-start-gap)<=ARCADE_STEP_MS+.001);
            }
            if (fired === attack.count) break;
            frames=[];
          }
          if (typeof frame==="number" && frames.at(-1)!==frame) frames.push(frame);
        }
        assert.equal(fired,attack.count);
        assert.equal(plants,1);
      }
    }
  }
  assert.ok(intervals.has(450) && intervals.has(320) && intervals.has(900));
});

test("a floor sweep shifts the target onto the leading shoulder, then back between the feet",()=>{
  for (const boss of Object.values(ARCADE_BOSSES)) for (const wide of [true,false]) {
    const list=boss.phases[0].attacks;
    const index=list.findIndex(a=>a.kind==="wave");
    const s=newSim(boss,"normal",29,wide);
    s.act=2;
    s.reel=0;
    s.attack={index,state:"telegraph",ms:list[index].telegraphMs,nextMs:0,fired:0};
    const shoulder=()=>aimX(s)-s.arena.boss.x;
    const initial=shoulder();
    const track=[initial];
    for(let i=0;i<90;i++) {
      step(s,idle);
      track.push(shoulder());
      if (s.attack.state==="rest" && !s.throwMs) break;
    }
    assert.ok(Math.min(...track)<initial-15);
    assert.ok(Math.abs(shoulder()-initial)<2);
    assert.ok(track.slice(1).every((v,i)=>Math.abs(v-track[i])<5.001));
  }
});

test("a card that stops the wind-up also stops the footfall and hand release",()=>{
  const boss=ARCADE_BOSSES["red-sands"];
  const s=newSim(boss,"normal",31,true);
  s.reel=0;
  s.act=2;
  s.meter=1;
  s.attack={index:2,state:"telegraph",ms:600,nextMs:0,fired:0};
  const events=new Set<string>();
  for(let n=0;n<52;n++) {
    step(s,{...idle,special:n===0});
    for (const e of s.events) events.add(e);
  }
  assert.ok(events.has("parry"));
  assert.ok(!events.has("plant")&&!events.has("throw"));
  assert.equal(s.projectiles.length,0);
});

test("the same reaction time can stop a volley from either back line, but a late card only damages",()=>{
  for (const wide of [true,false]) for (const late of [false,true]) {
    const s=newSim(ARCADE_BOSSES["red-sands"],"normal",31,wide);
    s.reel=0;
    s.act=2;
    s.meter=1;
    s.attack={index:2,state:"telegraph",ms:600,nextMs:0,fired:0};
    const when=late ? 32 : 12;
    const health=s.bossHp;
    let speed=0,thrown=false,countered=false;
    for(let i=0; i<58; i++) {
      step(s,{...idle,special:i===when});
      const card=s.shots.find(shot=>shot.big);
      if (card) {
        const v=Math.hypot(card.vx,card.vy);
        if (i===when) speed=v;
        assert.ok(Math.abs(v-speed)<.001);
      }
      if (s.events.includes("throw")) thrown=true;
      if (s.events.includes("parry")) countered=true;
    }
    assert.equal(s.stats.specials,1);
    assert.equal(s.meter,0);
    assert.equal(health-s.bossHp,10);
    assert.equal(thrown,late);
    assert.equal(countered,!late);
  }
});
