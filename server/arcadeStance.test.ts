import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { shiftWeight, stanceDrawing } from "../client/src/arcade/stance.js";

const idle = { fire:false, jump:false, dash:false, special:false, left:false, right:false };

// Measure where the ink lands, not the old rig's invisible ankle. A
// tilted drawing rests on the outside edge of its supporting boot.
test("one complete figure stays on the deck through the call, steps, turns and shot reactions", () => {
  for (const wide of [true,false]) for (const fire of [true,false]) {
    const performances = new Set<string>();
    for (const boss of Object.values(ARCADE_BOSSES)) {
      const s = newSim(boss,"normal",38,wide);
      s.act = 2;
      s.reel = 1;
      const poses = new Set<string>();
      const b = s.arena.boss;
      let run = "";
      for (let i=0; i<85; i++) {
        step(s,{...idle,fire});
        if (s.attack.state !== "rest") break;
        assert.ok(s.stance);
        for (const alpha of [0,.5,1]) {
          const p = stanceDrawing(s,s.stance,alpha);
          assert.ok(p.sheet === "flourish" && [0,1,2,13,14,15].includes(p.frame) ||
                    p.sheet === "spill" && p.frame < 2 && boss.bounty === "neptune-deep");
          const scale = p.size/320;
          const floor = b.py+(b.y-b.py)*alpha+b.h;
          const bottom = p.y + 152*scale*Math.cos(p.angle);
          assert.ok(Math.abs(p.angle) < .11);
          assert.ok(Math.abs(bottom-floor) <= scale*(1+112*Math.abs(Math.sin(p.angle))));
          assert.ok(Math.abs(p.x-(b.px+(b.x-b.px)*alpha+42)) < 20);
          assert.equal(stanceDrawing(s,s.stance,alpha,true).angle,0);
          poses.add(p.sheet+p.frame);
          if (alpha===1) run += p.sheet+p.frame;
        }
      }
      assert.ok(poses.size>=3,boss.bounty);
      performances.add(run);
      assert.equal(s.stance,undefined);
      assert.ok(!s.events.includes("step"));
    }
    assert.equal(performances.size,5);
  }
});

test("a moving platform carries the performer and an attack cancels the rest drawing", () => {
  const s = newSim(ARCADE_BOSSES["red-sands"],"normal",25,true);
  s.act = 2;
  s.reel = 0;
  s.phase = 2;
  s.bossHp = s.bossMaxHp*.6;
  const b = s.arena.boss;
  for (let i=0;i<56;i++) {
    step(s,idle);
    assert.ok(s.stance);
    for(const alpha of [0,.25,.5,1]){
      const p=stanceDrawing(s,s.stance,alpha);
      assert.equal(p.x,b.px+(b.x-b.px)*alpha+42);
      assert.equal(p.angle,0);
    }
    assert.ok(!s.events.includes("step"));
  }
  s.phase = 1;
  b.px = b.x;
  b.x -= 9;
  shiftWeight(s);
  assert.ok(s.stance && s.stance.travel>0);
  s.attack.state = "telegraph";
  shiftWeight(s);
  assert.equal(s.stance,undefined);
  assert.ok(!s.events.includes("step"));
});

test("the stamp is in both hands on the last rest exposure and meets the first attack drawing", () => {
  const s = newSim(ARCADE_BOSSES["red-sands"],"normal",1,true);
  s.act = 2;
  s.t = 37200;
  s.reel = 0;
  for (let i=0;i<83;i++) step(s,idle);
  assert.ok(s.stance);
  const p=stanceDrawing(s,s.stance,1);
  assert.equal(p.sheet,"flourish");
  assert.equal(p.frame,0);
  step(s,idle);
  assert.equal(s.attack.state,"telegraph");
  assert.equal(s.stance,undefined);
});
