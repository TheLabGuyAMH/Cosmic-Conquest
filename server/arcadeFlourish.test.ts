import { test } from "node:test";
import assert from "node:assert/strict";
import { routeFor } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { aimX, aimY } from "../client/src/arcade/gesture.js";
import { signature, flourishOrigin } from "../client/src/arcade/rivals.js";
import slots from "../client/src/generated/foley.json";

const idle = {fire:false, jump:false, dash:false, left:false, right:false, special:false};

test("every prop holds its scale and launches on the contact drawing, including repeats",()=>{
  for (const wide of [true,false]) for (const boss of Object.values(ARCADE_BOSSES)) {
    const world = routeFor(boss.bounty).frame;
    assert.ok(("gather"+world) in slots);
    for (const phase of [1,2]) {
      const s = newSim(boss,"normal",23,wide);
      s.act = 2;
      s.reel = 0;
      s.phase = phase;
      const a = s.boss.phases[phase-1].attacks[0];
      assert.ok("count" in a);
      let count=0, cue=0, peak=0;
      const scales = new Set<number>();
      const b = s.arena.boss;
      for (let tick=0;tick<360;tick++) {
        step(s,idle);
        if (s.events.includes("gather")) cue++;
        const m = signature(s);
        if (!m) {
          if (count) break;
          continue;
        }
        if (m.pose > 0) {
          assert.equal(aimY(s),b.y+b.h-m.height);
          assert.equal(aimX(s),b.x+42+m.lean);
        }
        scales.add(m.scale);
        const lift = s.arena.ground - b.y - b.h;
        peak = Math.max(peak,lift);
        // Give the approaching stride four ticks to brake.
        if (phase===1 && !count && m.t > -930 && m.t < -530) assert.ok(Math.abs(b.x-b.px)<.05);
        if (!s.events.includes("throw") && !s.events.includes("accent")) continue;
        count++;
        assert.equal(cue,1);
        assert.equal(m.t,0);
        assert.equal(m.pose,world===4 ? 11 : 9);
        if (world===1 || world===4) {
          if (phase===1) {
            assert.ok(peak>42);
            assert.ok(Math.abs(lift)<.01,boss.name+" "+lift);
            peak=0;
          }
        } else {
          const from = flourishOrigin(s,a.kind)!;
          const p = s.projectiles.find(p=>p.motion===a.kind && p.base===count-1)!;
          assert.equal(p.px,from.x);
          assert.equal(p.py,from.y);
          assert.ok(from.y>45 && from.x<b.x);
        }
      }
      assert.equal(scales.size,1);
      assert.equal(count,a.count);
    }
  }
});

test("a shot under a horizontal diver misses while a shot through the ribs connects",()=>{
  for (const wide of [true,false]) {
    const s=newSim(ARCADE_BOSSES["neptune-deep"],"normal",7,wide);
    s.act=2;
    s.reel=0;
    for(let i=0;i<180 && !signature(s)?.tuck;i++) step(s,idle);
    assert.ok(signature(s)?.tuck);
    const x=aimX(s), y=aimY(s);
    for(const dy of [34,0]) s.shots.push({x,y:y+dy,px:x,py:y+dy,vx:0,vy:0,big:false,damage:2});
    step(s,idle);
    assert.equal(s.stats.shotsHit,1);
    assert.equal(s.shots[0].y,y+34);
  }
});

test("Saturn locks a high gear then a low gear across the original lane at both widths",()=>{
  for (const wide of [true,false]) {
    const s = newSim(ARCADE_BOSSES["saturn-orrery"],"normal",22,wide);
    s.act=2;
    s.reel=0;
    // Isolate the trajectories. An actual hit removes the gear before
    // its centre can cross the line. The crew-pass test keeps hits on.
    s.hero.hurtMs=8000;
    const heights:number[]=[];
    const x = s.hero.x+11;
    for (let tick=0;tick<350 && heights.length<2;tick++) {
      // Step away after release to observe both paths all the way through.
      step(s,{...idle,right:tick>=205 && tick<242});
      for (const p of s.projectiles) {
        if (p.motion!=="orbit" || p.px<x || p.x>=x) continue;
        assert.equal(p.center,x);
        heights.push(s.arena.ground-p.y);
      }
    }
    assert.equal(heights.length,2);
    assert.ok(heights[0]>96 && heights[1]<16);
  }
});
