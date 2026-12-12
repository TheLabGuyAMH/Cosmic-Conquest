import { REEL_MS, ARCADE_HERO, routeFor } from "@shared/arcade";
import type { Sim } from "./sim";

export interface Runner {
  x: number;
  y: number;
  age: number;
  high: boolean;
  hp: number;
  fired: boolean;
  castMs: number;
  flash: number;
  px: number; py: number;
}

// The wave notation describes beats, not screen coordinates. A gap is a rest,
// g runs low, h runs high and capitals take an extra hit and fire back.
export function advanceRoute(sim: Sim, dt: number) {
  const route = routeFor(sim.boss.bounty);
  const { width, ground } = sim.arena;
  sim.travelMs += dt;
  if (sim.travelMs >= route.ms) {
    sim.act++;
    sim.travelMs = sim.beat = 0;
    sim.runners = [];
    sim.ledges = [];
    sim.shots = [];
    sim.projectiles = [];
    sim.bursts = [];
    sim.reel = REEL_MS[sim.act];
    const h = sim.hero;
    h.x = h.px = 40;
    h.y = h.py = ground - ARCADE_HERO.height;
    h.vy = h.dashMs = h.hurtMs = h.dashCooldown = 0;
    h.vx = h.coyoteMs = h.jumpBufferMs = h.landMs = h.airMs = h.recoilMs = 0;
    h.grounded = true;
    h.facing = 1;
    sim.events.push(sim.act === 2 ? "duel" : "scene");
    return;
  }
  const wave = route.waves[sim.act];
  if (sim.beat < wave.length && sim.travelMs >= route.ms * sim.beat / (wave.length + 1)) {
    const n = sim.beat++;
    const mark = wave[n];
    if (mark !== " ") {
      const high = mark.toLowerCase() === "h";
      const heavy = mark === mark.toUpperCase();
      sim.runners.push({ x: width + 20, y: ground, px: width + 20, py: ground, age: 0, high,
        hp: (heavy ? 4 : 2) - Number(sim.mode === "easy"), fired: !heavy, castMs: 0, flash: 0 });
    }
    // One-way moving baggage lifts line up with the elevated enemies.
    if (n % 4 === sim.act || (wave[n + 1]?.toLowerCase() === "h" && n % 3 === 2)) {
      sim.ledges.push({ x: width, y: ground - 46 - (route.frame * 9 + n * 3) % 24, w: 75 + route.frame * 6 });
    }
  }
  const pace = (width + 52) / (sim.mode === "easy" ? 3550 : 2900);
  for (const ledge of sim.ledges) ledge.x -= pace * dt * 0.78;
  sim.ledges = sim.ledges.filter(l => l.x > -l.w);
  for (const r of sim.runners) {
    r.px = r.x;
    r.py = r.y;
    r.age += dt;
    r.castMs = Math.max(0, r.castMs - dt);
    r.flash = Math.max(0, r.flash - dt);
    const t = r.age / 1000;
    r.x -= pace * dt * [1 + 0.35 * Math.sin(6 * t), t > 1 ? 1.38 : 0.62, 1, 1.12, 0.94][route.frame];
    // In the second set, high runners dive through the low lane, then
    // climb away. The first set teaches the high silhouettes in safety.
    const dive = sim.act === 1 && sim.mode === "normal" && r.high
      ? Math.max(0, Math.sin(Math.PI * Math.max(0, Math.min(1, (t - 1.1) / 1.32)))) ** 2 : 0;
    const lane = r.high ? 88 : 0;
    const lift = [
      lane, lane + 9 * Math.abs(Math.sin(7 * t)),
      (r.high ? 122 : 40) * (0.6 + 0.4 * Math.cos(t * 5)),
      lane + 47 * Math.abs(Math.sin(t * 4)),
      (r.high ? 73 : 18) + 18 * Math.sin(t * 4),
    ][route.frame];
    // Enter on a descending arc. Otherwise automatic fire erases low enemies
    // at the right edge before their first stride is visible.
    const descent = Math.min(1, t / .94);
    r.y = ground - 25 - lift * (1 - dive) - 112 * (1 - descent**2 * (3 - 2 * descent));
    if (t < .02) r.py = r.y;
    if (!r.fired && t >= 0.82) {
      r.fired = true;
      r.castMs = 155;
      const angle = Math.atan2(sim.hero.y + ARCADE_HERO.height/2 - r.y, sim.hero.x + 11 - r.x);
      const v = sim.mode === "easy" ? 115 : 154;
      sim.projectiles.push({ x: r.x, y: r.y, px: r.x, py: r.y, vx: v * Math.cos(angle), vy: v * Math.sin(angle), pink: true, r: 7 });
      // On Normal a second shot travels above the marked parry. A player
      // can stay low, dash through, or bounce off the pink star.
      if (sim.mode === "normal") {
        const high = Math.atan2(ground - 131 - r.y, Math.min(-90, sim.hero.x - r.x));
        sim.projectiles.push({ x: r.x, y: r.y, px: r.x, py: r.y, vx: v * .84 * Math.cos(high), vy: v * .84 * Math.sin(high), pink: false, r: 7 });
      }
      sim.events.push("throw");
    }
  }
  sim.runners = sim.runners.filter(r => r.x > -25);
}

export function shootCrew(sim: Sim, x: number, y: number) {
  const r = sim.runners.find(r => r.hp > 0 && Math.abs(r.x - x) < 21 && Math.abs(r.y - y) < 21);
  if (!r) return false;
  r.flash = 90;
  if (--r.hp <= 0) {
    sim.stats.cleared++;
    sim.bursts.push({ x: r.x, y: r.y, ms: 440 });
    sim.events.push("pop");
  } else sim.events.push("hit");
  return true;
}
