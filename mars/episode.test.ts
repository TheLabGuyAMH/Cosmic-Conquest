import { test } from "node:test";
import assert from "node:assert/strict";
import { arcadeBossFor } from "../server/arcadeBosses";
import { step } from "../client/src/arcade/sim";
import type { Projectile } from "../client/src/arcade/sim";
import { Reversal, Trails } from "./reversal";
import { mysteries } from "./mysteries";
import { routeFor } from "../shared/arcade";
import { Episode, type Edition } from "./episode";
import runs from "./inputs.json";
import worldRuns from "./world-inputs.json";
import adventure from "./adventure.json";

const boss = arcadeBossFor("red-sands")!;
test("each adventure matches its arcade world and has two solvable stops and three complete rounds", () => {
  for (const story of mysteries) {
    const route = routeFor(story.id);
    assert.equal(route.frame, story.world);
    assert.equal(route.title, story.title);
    for (const stop of story.leads) assert.equal(stop.leads.length, 3);
    for (const choice of [story.puzzle, story.device]) {
      assert.equal(choice.choices.length, 3);
      assert.ok(choice.choices[choice.answer]);
    }
    const episode = new Episode(arcadeBossFor(story.id)!, "B", "normal", true, true, 210, true);
    assert.equal(episode.sim.boss.phases.length, 3);
    for (const phase of episode.sim.boss.phases) assert.ok(phase.attacks.every(Boolean));
  }
});
const idle = { jump: false, left: false, right: false, fire: false, dash: false, special: false };
function fall(game: Episode, delta = 0) {
  const { sim } = game;
  sim.act = 2;
  sim.hero.x = game.seal + 100; // Keep the player clear of both impacts on either screen.
  const y = sim.arena.ground - 13;
  sim.projectiles.push({
    motion: "stamp",
    x: game.seal + delta,
    px: game.seal + delta,
    y,
    py: y,
    r: 10,
    pink: false,
    vy: 300,
    vx: 0,
    age: 600,
  });
  game.update(idle);
}

test("a stamp must physically land in the chosen lane, once per round", () => {
  for (const wide of [true, false]) {
    const game = new Episode(boss, "A", "normal", wide);
    fall(game, 31);
    assert.equal(game.drains, 0);
    fall(game);
    assert.equal(game.drains, 1);
    assert.equal(game.sim.bossHp, 530 - 64);
    assert.equal(game.sim.projectiles.length, 0);
    fall(game);
    assert.equal(game.drains, 1);
    assert.equal(game.sim.bossHp, 530 - 64);
  }
});

test("switch position and timed dash affect actual damage", () => {
  const missed = new Episode(boss, "B", "normal", true, false);
  fall(missed);
  assert.equal(missed.sim.bossHp, 540);
  const wired = new Episode(boss, "B", "normal", true);
  fall(wired);
  assert.equal(wired.sim.bossHp, 437);
  const rush = new Episode(boss, "C", "normal", true);
  fall(rush);
  assert.equal(rush.sim.bossHp, 595);
  rush.update({ ...idle, dash: true });
  fall(rush);
  assert.equal(rush.sim.bossHp, 518);
  assert.equal(boss.hp, 560);
});

test("a cloudburst cannot skip a round or win by itself", () => {
  for (const kind of ["A", "B", "C"] as Edition[]) {
    const game = new Episode(boss, kind, "easy", true);
    const floor = Math.ceil(game.sim.bossMaxHp * 0.66);
    game.sim.bossHp = floor + 1;
    game.dashAt = 0;
    fall(game);
    assert.equal(game.sim.bossHp, floor);
    assert.equal(game.sim.over, null);
    game.sim.bossHp = 7;
    game.sim.phase = 3;
    fall(game);
    assert.equal(game.sim.bossHp, 1);
    assert.equal(game.sim.over, null);
  }
});

test("taking hits ends every edition and replay starts clean", () => {
  for (const kind of ["A", "B", "C"] as const) {
    const game = new Episode(boss, kind, "normal", false);
    for (let i = 0; i < 7200 && !game.sim.over; i++) game.update(idle);
    assert.equal(game.sim.over, "lost");
    const fresh = new Episode(boss, kind, "normal", false);
    assert.equal(fresh.sim.hero.hp, fresh.hearts);
    assert.equal(fresh.sim.t, 0);
    assert.deepEqual(fresh.sim.projectiles, []);
  }
});

// Each token records a change in held buttons, starting with its simulation frame.
// Replay the controls alone, with automatic fire and the selected freight route.
for (const { id, edition, wide, mode, tape, routed, full } of [
  ...runs.map((r) => ({ ...r, id: boss.bounty, routed: true, full: false })),
  ...adventure.map((r) => ({ ...r, id: boss.bounty, edition: "B", full: true })),
  ...worldRuns.map((r) => ({ ...r, edition: "B", full: true })),
]) {
  test(
    id +
      " / " +
      (full ? "Story " + (routed ? "counter" : "bypass") : edition) +
      " / " +
      mode +
      (wide ? " wide" : " portrait") +
      " reaches the verdict",
    () => {
      const game = new Episode(
        arcadeBossFor(id)!,
        edition as Edition,
        mode as "easy" | "normal",
        wide,
        routed,
        210,
        full,
      );
      const changes = new Map<number, string>();
      for (const token of tape.split(" ")) {
        const [, frame, keys] = token.match(/^(\d+)([LRDJSX]*)$/)!;
        changes.set(Number(frame), keys);
      }
      const changesSeen = new Set<number>();
      let previous = "";
      for (let frame = 0; frame < 15000 && !game.sim.over; frame++) {
        const keys = changes.get(frame) ?? previous;
        const tap = (key: string) => keys.includes(key) && !previous.includes(key);
        game.update({
          left: keys.includes("L"),
          right: keys.includes("R"),
          drop: keys.includes("D"),
          jump: tap("J"),
          jumpHeld: keys.includes("J"),
          dash: tap("S"),
          special: tap("X"),
          fire: true,
        });
        if (game.field) changesSeen.add(game.field.phase);
        previous = keys;
      }
      assert.deepEqual([...changesSeen], full && routed ? [1, 2, 3] : []);
      assert.equal(game.sim.over, "won");
      assert.equal(game.sim.phase, 3);
      if (full) {
        assert.equal(game.assists, routed ? 2 : 0);
        assert.equal(game.drains, routed ? 3 : 0);
        assert.ok(game.sim.t > (id === boss.bounty ? 100000 : 75000));
      } else assert.ok(game.drains > 0);
    },
  );
}

test("restarting from a stop resets danger, keeps the route and marks practice", () => {
  for (const act of [1, 2] as const) {
    const game = new Episode(boss, "B", "normal", false, false, 210, true, act);
    assert.equal(game.sim.act, act);
    assert.equal(game.checkpoint, act);
    assert.equal(game.sim.bossHp, game.rules.hp);
    assert.equal(game.sim.hero.hp, game.hearts);
    assert.equal(game.sim.reel, 3000);
    assert.equal(game.open, false);
    assert.equal(game.sim.projectiles.length, 0);
    for (let f = 0; f < 9600 && !game.sim.over; f++) game.update(idle);
    assert.equal(game.sim.over, "lost");
  }
});

// Use the same boss and movement rules as a real checkpoint, with isolated
// fixtures for single-frame collisions that a victory alone cannot prove.
function arena(id: string, wide = true) {
  const game = new Episode(arcadeBossFor(id)!, "B", "normal", wide, true, 210, true, 2);
  game.sim.reel = 0;
  return game.sim;
}
function shot(x: number, y: number): Projectile {
  return { x, y, px: x, py: y, r: 8, vx: -80, vy: 0, age: 0, pink: false };
}
test("Luna's kitchen reloads on a duck and a real cherry intercepts a shot", () => {
  const s = arena("heart-of-luna"),
    f = new Reversal(0, s);
  const before = f.damage;
  const p = f.flights[0];
  s.projectiles = [shot(p.x, p.y)];
  s.hero.grounded = true;
  f.advance(s, 8, false);
  assert.equal(s.projectiles.length, 0);
  f.advance(s, 500, true);
  assert.equal(f.flights.length, 2);
  f.advance(s, 300, false);
  assert.equal(f.damage, before + 16);
  assert.equal(f.flights.length, 1);
});
test("Mars floods the low lane before a hit, keeps high and pink shots, and takes its rafts away", () => {
  for (const wide of [true, false]) {
    const s = arena("red-sands", wide),
      f = new Reversal(1, s);
    f.advance(s, 850, false);
    const x = s.hero.x + 11,
      y = s.arena.ground;
    const high = shot(x, y - 110),
      pink = { ...shot(x + 80, y - 12), pink: true };
    s.projectiles = [high, pink, shot(x, y - 18)];
    const hp = s.hero.hp;
    step(s, idle, f);
    assert.deepEqual(s.projectiles, [high, pink]);
    assert.equal(s.hero.hp, hp);
    assert.equal(s.ledges.length, 2);
    assert.ok(s.ledges.every((l) => l.y < y - 30));
    assert.equal(f.advance(s, 8000, false), false);
    assert.equal(s.ledges.length, 0);
  }
});
test("Venus reveals the next attack and only boosts shots launched on the runway", () => {
  const s = arena("venus-fog"),
    f = new Reversal(2, s);
  f.advance(s, 1500, false);
  f.arrange(s);
  assert.equal(f.forecast(s), s.boss.phases[0].attacks[0].cue);
  s.attack.state = "telegraph";
  assert.equal(f.forecast(s), s.boss.phases[0].attacks[1].cue);
  const l = f.platforms[0];
  s.hero.x = l.x + 22;
  s.hero.y = l.y - 46;
  s.hero.grounded = true;
  step(s, { ...idle, fire: true }, f);
  assert.equal(s.shots[0].damage, 3);
  s.hero.fireCooldown = 0;
  step(s, { ...idle, fire: true, jump: true }, f);
  assert.equal(s.shots.at(-1)?.damage, 1);
});
test("Saturn replays actual positions in reverse, stops the lift and thaws before the field ends", () => {
  const s = arena("saturn-orrery");
  s.phase = 2;
  s.bossHp = 470;
  s.ledges = [{ x: 42, y: 191, w: 83 }];
  const trails = new Trails(),
    p = shot(241, 148);
  s.projectiles = [p];
  for (const x of [241, 218, 196, 176]) {
    p.x = x;
    trails.record(s);
  }
  const f = new Reversal(3, s, trails);
  assert.deepEqual(
    f.flights[0].path.map((i) => i.x),
    [176, 196, 218, 241],
  );
  f.advance(s, 180, false);
  assert.ok(f.flights[0].x > 176);
  s.ledges[0].x = 117;
  f.arrange(s);
  assert.equal(s.ledges[0].x, 42);
  f.advance(s, f.left - 200, false);
  s.ledges[0].x = 117;
  f.arrange(s);
  assert.ok(s.ledges[0].x > 90);
});
test("Neptune extends airtime, accepts a dive and launches a new pearl from a jump", () => {
  const drift = arena("neptune-deep"),
    dive = arena("neptune-deep"),
    base = arena("neptune-deep");
  const float = new Reversal(4, drift),
    sink = new Reversal(4, dive);
  float.advance(drift, 1550, false);
  sink.advance(dive, 1550, false);
  for (let i = 0; i < 31; i++) {
    const buttons = { ...idle, jump: i === 0, jumpHeld: true };
    step(drift, buttons, float);
    float.advance(drift, 1000 / 60, false);
    step(dive, { ...buttons, drop: i > 4 }, sink);
    sink.advance(dive, 1000 / 60, i > 4);
    step(base, buttons);
  }
  assert.ok(drift.hero.y < base.hero.y && base.hero.y < dive.hero.y);
  assert.equal(float.flights.length, 1);
  assert.equal(float.flights[0].origin.y, drift.arena.ground - 7);
});
test("a reversal cannot skip a round or end a fight, including delayed hits", () => {
  for (const [world, id] of [
    "heart-of-luna",
    "red-sands",
    "venus-fog",
    "saturn-orrery",
    "neptune-deep",
  ].entries()) {
    const s = arena(id);
    for (const phase of [1, 2, 3]) {
      s.phase = phase;
      const floor = Math.max(1, Math.ceil(s.bossMaxHp * (s.boss.phases[phase]?.at ?? 0)));
      s.bossHp = floor + 1;
      const f = new Reversal(world, s);
      f.advance(s, 920, false);
      assert.equal(s.bossHp, floor);
      assert.equal(s.over, null);
    }
  }
});

test("the five broadcasts tune at different positions and release must land in the band", () => {
  const stations = new Set<number>();
  for (const id of ["heart-of-luna", "red-sands", "venus-fog", "saturn-orrery", "neptune-deep"]) {
    const game = new Episode(arcadeBossFor(id)!, "B", "normal", true, false, 210, true, 2);
    const dial = game.receiver!;
    stations.add(dial.station);
    const s = game.sim;
    const hp = s.bossHp;
    game.update(idle, true);
    game.update(idle);
    assert.equal(dial.locked, false);
    for (let i = 0; i < 110 && !dial.aligned; i++) game.update(idle, true);
    assert.equal(dial.aligned, true);
    assert.equal(dial.locked, false);
    dial.cancel();
    game.update(idle);
    assert.equal(dial.locked, false);
    game.update(idle, true);
    game.update(idle);
    assert.equal(dial.locked, true);
    assert.equal(s.events.filter((x) => x === "lock").length, 1);
    assert.equal(s.bossHp, hp);
    assert.equal(s.projectiles.length, 0);
    assert.ok(s.reel > 0);
    const needle = dial.needle;
    game.update(idle, true);
    assert.equal(dial.needle, needle);
    assert.ok(!s.events.includes("lock"));
  }
  assert.equal(stations.size, 5);
});

test("an orbiting satellite saves one real hit, leaves a dodge alone and cannot be refilled", () => {
  const g = new Episode(boss, "B", "normal", false, true, 210, true, 2);
  const { sim: s, receiver: d } = g;
  for (let i = 0; i < 110 && !d!.aligned; i++) g.update(idle, true);
  g.update(idle);
  assert.ok(d?.locked);
  s.reel = 0;
  const h = s.hero;
  const hit = () => s.projectiles.push(shot(h.x + 11, h.y + 24));
  h.hurtMs = 100;
  hit();
  g.update(idle);
  assert.equal(d.spentAt, -Infinity);
  h.hurtMs = 0;
  g.update(idle);
  assert.equal(s.t, d.spentAt);
  assert.equal(s.projectiles.length, 0);
  assert.equal(h.hp, g.hearts);
  assert.equal(s.stats.hitsTaken, 0);
  assert.ok(s.events.includes("parry"));
  const at = d.spentAt;
  for (let i = 0; i < 44; i++) g.update(idle, true);
  hit();
  g.update(idle);
  assert.equal(d.spentAt, at);
  assert.equal(h.hp, g.hearts - 1);
  assert.equal(s.stats.hitsTaken, 1);
});

test("skipping a broadcast grants no satellite, and the three studies keep their rules", () => {
  const game = new Episode(boss, "B", "easy", true, false, 210, true, 2);
  game.sim.reel = 16;
  game.update(idle, true);
  game.update(idle);
  assert.equal(game.receiver?.locked, false);
  for (const k of ["A", "B", "C"] as const)
    assert.equal(new Episode(boss, k, "normal", true).receiver, undefined);
});
