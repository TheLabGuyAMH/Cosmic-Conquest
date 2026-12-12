import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { shiftWeight, stanceParts } from "../client/src/arcade/stance.js";
import { actorScale } from "../client/src/arcade/gesture.js";

const idle = { fire:false, jump:false, dash:false, special:false, left:false, right:false };

test("each rival has a fixed support boot during the approach, turn and retreat", () => {
  for (const boss of Object.values(ARCADE_BOSSES)) for (const wide of [true,false]) {
    const s = newSim(boss,"normal",38,wide);
    s.act = 2;
    s.reel = 0;
    let steps = 0;
    const moving = new Set<number>();
    for (let i=0; i<84; i++) {
      step(s,idle);
      if (s.attack.state !== "rest") break;
      const stance = s.stance;
      assert.ok(stance);
      const b = s.arena.boss;
      const scale = actorScale(s)/.65;
      const still = stance.feet.filter(f => !f.lift && !f.prevLift);
      assert.ok(still.length > 0,boss.bounty);
      if (s.events.includes("step")) {
        steps++;
        assert.ok(stance.feet.some(f => f.prevLift > 0 && !f.lift));
      }
      for (const alpha of [0,.5,1]) {
        const parts = stanceParts(s,stance,alpha);
        assert.equal(parts.length,parts.at(-1)!.frame>=16 ? 7 : 8);
        assert.ok(parts.every(p => Number.isFinite(p.angle) && Number.isFinite(p.y)));
        for (const foot of still) {
          const shoe = parts.find(p => p.sheet === "acting" && p.frame === 22+stance.feet.indexOf(foot))!;
          const x = b.px+(b.x-b.px)*alpha + shoe.x;
          assert.ok(Math.abs(x-(b.px+foot.px*scale)) < 1e-6,boss.bounty);
          assert.ok(Math.abs(shoe.y+13*shoe.size/160)<1e-6);
          assert.equal(Math.abs(shoe.angle),0);
        }
        moving.add(parts.at(-1)!.frame);
      }
    }
    assert.ok(steps >= 1 && moving.size >= 3,boss.bounty);
    while (s.attack.state === "rest" && s.t < 1600) step(s,idle);
    assert.equal(s.stance,undefined);
    assert.ok(!s.events.includes("step"));
  }
});

test("a moving platform carries both soles and a new attack cancels a step", () => {
  const s = newSim(ARCADE_BOSSES["red-sands"],"normal",25,true);
  s.act = 2;
  s.reel = 0;
  s.phase = 2;
  s.bossHp = s.bossMaxHp*.6;
  const b = s.arena.boss;
  for (let i=0; i<56; i++) {
    step(s,idle);
    assert.ok(s.stance);
    assert.ok(s.stance.feet.every(f=>f.x === f.px && !f.lift));
    assert.ok(!s.events.includes("step"));
  }
  s.phase = 1;
  b.px = b.x;
  b.x -= 9;
  shiftWeight(s);
  assert.ok(s.stance?.swing);
  s.attack.state = "telegraph";
  shiftWeight(s);
  assert.equal(s.stance,undefined);
  assert.ok(!s.events.includes("step"));
});

test("the first Mars pickup closes the stance and lands before the stamp appears", () => {
  const s = newSim(ARCADE_BOSSES["red-sands"],"normal",1,true);
  s.act = 2;
  s.t = 37200;
  s.reel = 0;
  for (let i=0;i<83;i++) step(s,idle);
  assert.ok(s.stance);
  const [front,rear] = s.stance.feet;
  assert.equal(front.lift+rear.lift,0);
  assert.ok(Math.abs(front.x)<9 && Math.abs(rear.x-41)<4);
  assert.equal(stanceParts(s,s.stance,1).at(-1)?.frame,19);
  step(s,idle);
  assert.equal(s.attack.state,"telegraph");
  assert.equal(s.stance,undefined);
});
