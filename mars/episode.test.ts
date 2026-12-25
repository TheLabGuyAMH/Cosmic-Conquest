import { test } from "node:test";
import assert from "node:assert/strict";
import { arcadeBossFor } from "../server/arcadeBosses";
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
        previous = keys;
      }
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
