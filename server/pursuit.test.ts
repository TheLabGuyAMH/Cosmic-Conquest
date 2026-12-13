import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOUNTIES } from "../shared/game.js";
import { routeFor, ROUTES, routeCount } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { BOUNTY_SOLUTIONS } from "./bounties.js";
import { implausible } from "./arcade.js";
import { newSim, step, reportOf, type Sim } from "../client/src/arcade/sim.js";

const buttons = { drop: false, fire: true, jump: false, dash: false, special: false, left: false, right: false };

test("each live case supplies both locations, its first villain, an isolated strip and voiced bookends", () => {
  for (const name of ["reversal","salute","setback","deputy","volley"]) {
    assert.ok(readFileSync("client/public/game/serial/"+name+".webp").length > 1024);
  }
  const cases = BOUNTIES.filter(b => b.available);
  assert.deepEqual(Object.keys(ROUTES), cases.map(b => b.id));
  assert.deepEqual(Object.keys(ARCADE_BOSSES), Object.keys(ROUTES));
  for (const [n, b] of cases.entries()) {
    const boss = ARCADE_BOSSES[b.id];
    assert.equal(boss.name, BOUNTY_SOLUTIONS[b.id].showdown.opponent);
    assert.ok(boss.call.length > 8 && boss.wrap.length > 8);
    assert.equal(routeFor(b.id).frame, n);
    assert.equal(b.locations!.length, 2);
    const assets = [boss.scene, ...b.locations!.map(l => l.image)].map(src => "client/public/" + src);
    assets.push("client/public/game/serial/leap-"+n+".webp", "client/public/game/serial/troupe-"+n+".webp", "client/public/game/serial/panorama-"+n+".webp", "client/public/game/serial/ferries.webp");
    assets.push("art/boss/"+b.id+"/flatbed.webp", "art/boss/"+b.id+"/boarding.webp", "art/boss/"+b.id+"/spill.webp", "art/boss/"+b.id+"/flourish.webp", "art/boss/"+b.id+"/crossing.webp", "art/boss/"+b.id+"/acting.webp", "art/boss/"+b.id+"/stance.webp", "art/boss/"+b.id+"/gesture.webp", "art/boss/"+b.id+"/release.webp", "art/boss/"+b.id+"/story.webp", "art/boss/"+b.id+"/duel.webp", "art/boss/"+b.id+"/rig.webp", "art/boss/"+b.id+"/pilot.webp", "art/boss/"+b.id+"/stunt.webp", ...["call", "wrap"].map(line => "audio/voice/arcade/"+b.id+"/"+line+".mp3"));
    for (const file of assets) assert.ok(readFileSync(file).length > 1024, file);
  }
});

test("pursuit precedes damage, changes set and leads to a different signature move on each world", () => {
  const motions = new Set();
  for (const [id, boss] of Object.entries(ARCADE_BOSSES)) {
    const sim = newSim(boss, "normal", 7, false);
    const sets = new Set();
    const hp = sim.bossHp;
    let count = 0;
    while (sim.act < 2 && !sim.over && sim.t < 40_000) {
      sim.hero.hurtMs = 1_000;
      step(sim, buttons);
      assert.equal(sim.bossHp, hp);
      if (sim.runners.length) sets.add(sim.act);
      count += sim.events.filter(e=>e==="pop" || e==="plunge").length;
    }
    assert.deepEqual([...sets], [0,1]);
    assert.ok(count > 0 && count <= routeCount(id));
    assert.equal(sim.stats.cleared, count);
    assert.equal(sim.act, 2);
    assert.equal(sim.runners.length + sim.ledges.length + sim.shots.length + sim.projectiles.length, 0);
    assert.ok(implausible(id, "normal", 8000, { ...reportOf(sim), shotsHit: 1 }));
    while (!sim.projectiles.length && sim.t < 50_000) step(sim, buttons);
    const p = sim.projectiles.find(p => p.motion)!;
    assert.ok(sim.projectiles.length >= 4 && sim.projectiles.some(p => p.pink));
    assert.equal(p.motion, boss.phases[0].attacks[0].kind);
    motions.add(p.motion);
    const before = [p.x,p.y];
    for (let i=0;i<40;i++) step(sim, buttons);
    assert.notDeepEqual([p.x,p.y], before);
  }
  assert.equal(motions.size, Object.keys(ROUTES).length);
});

test("time spent reading the cards cannot be used for hits or parries", () => {
  const id = "heart-of-luna";
  const report = reportOf(newSim(ARCADE_BOSSES[id], "normal", 1, true));
  assert.ok(implausible(id, "normal", 2000, { ...report, cleared: 1 }));
  assert.ok(implausible(id, "normal", 5000, { ...report, parries: 1 }));
  assert.equal(implausible(id, "normal", 27000, { ...report, act: 1, parries: 2 }), null);
  assert.ok(implausible(id, "normal", 32000, { ...report, act: 2, shotsHit: 1 }));
});

// Regression playthrough. Try a few next moves in private copies, then send only
// controls to the live simulation. No invulnerability, time skips or boss edits.
function choose(sim: Sim) {
  let best = -Infinity;
  let pick = buttons;
  for (const move of [0, -1, 1]) {
    for (const action of ["idle", "jump", "dash", "duck"]) {
      const held = { ...buttons, left: move < 0, right: move > 0, drop: action === "duck" };
      const input = {
        ...held,
        jump: action === "jump",
        dash: action === "dash",
        special: sim.act === 2 && sim.meter > 0,
      };
      // Preview roughly half a second without advancing the live random generator.
      const { rng: _rng, boss, ...state } = sim;
      const next = { ...structuredClone(state), boss, rng: () => .5 };
      let loss = 0;
      for (let n = 0; n < 34; n++) {
        step(next, n === 0 ? input : held);
        if (next.hero.hp < sim.hero.hp) {
          loss = 10000 - n * 130;
          break;
        }
      }
      const score = next.stats.cleared * 60 + next.stats.parries * 100 - loss
        - Math.abs(next.hero.x - next.arena.width * .23) * .07
        - next.hero.dashCooldown * .012 - (action === "idle" ? 0 : 1);
      if (score > best) {
        best = score;
        pick = input;
      }
    }
  }
  return pick;
}

test("all five episodes are winnable and score on both screens and difficulties", () => {
  for (const boss of Object.values(ARCADE_BOSSES)) {
    for (const wide of [false, true]) {
      for (const mode of ["easy", "normal"] as const) {
        const sim = newSim(boss, mode, 710, wide);
        const label = [boss.bounty, wide ? "wide" : "phone", mode].join(" ");
        for (let n = 0; n < 9000 && !sim.over; n += 9) {
          const move = sim.reel ? buttons : choose(sim);
          for (let i = 0; i < 9 && !sim.over; i++) {
            step(sim, i ? { ...buttons, left: move.left, right: move.right, drop: move.drop } : move);
          }
        }
        assert.equal(sim.over, "won", label);
        assert.ok(sim.stats.cleared >= 1 && sim.phase === 3, label);
        assert.equal(implausible(boss.bounty, mode, sim.t, reportOf(sim)), null, label);
      }
    }
  }
});
