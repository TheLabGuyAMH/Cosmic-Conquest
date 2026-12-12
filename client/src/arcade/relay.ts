import { routeFor } from "@shared/arcade";
import type { Projectile, Sim } from "./sim";

// In the opening round the crew passes before the rival charges.
// Once mounted the rider calls late to overlap the next volley.
export function callCrew(sim: Sim) {
  if (sim.mode !== "normal" || sim.projectiles.some(p => p.crew)) return;
  const x = sim.arena.width + 36, y = sim.arena.ground - 74;
  sim.projectiles.push({ x,y,px:x,py:y, vx:0,vy:0, r:18, pink:true, crew:true, age:-1040 });
}

// The hit circle and star follow the same position as the painted crew.
export function advanceCrew(sim: Sim, p: Projectile, dt: number) {
  const { width,ground } = sim.arena;
  const age = p.age!;
  if (age >= -650 && age-dt < -650) sim.events.push("whistle");
  const u = Math.max(0,age) / (sim.phase === 1 ? 2410 : 3150 - 190 * sim.phase);
  const row = routeFor(sim.boss.bounty).frame;
  // Different lane changes, not faster actors on larger displays.
  const glide = u + Math.sin(u * Math.PI * 4) * .048;
  const fly = [glide, .58*u + .42*u*u, u, u, u][row];
  p.x = width + 36 - (width+109)*fly;
  const rise = [
    32 + 81 * Math.max(0, Math.cos(u*9))**2,    // skate over two ramps
    31 + 118 * Math.abs(Math.cos(u*6.1))**3,   // parcel drops onto the belt
    44 + 102 * (1+Math.cos(u*13.5)) / 2,        // bell swoops
    31 + 93 * Math.abs(Math.sin(u*12)),         // clock bounces
    76 + 42 * Math.sin(u*16),                   // puffer swims
  ][row];
  p.y = ground - rise;
  if (age < 0) p.py = p.y;
}

export type ReturnPass = {
  x: number; y: number; px: number; py: number;
  sx: number; sy: number; elapsed: number;
};

export function sendBack(p: Projectile): ReturnPass {
  return { x:p.x, y:p.y, sx:p.x, sy:p.y, px:p.x, py:p.y, elapsed:0 };
}

// Parrying a crew member clears a corridor through the volley. The
// machinery and the ground hazards stay active and the score still counts
// only one parry, no extra kill, free damage or second card.
export function returnCrew(sim: Sim, dt: number) {
  const p = sim.returnPass;
  if (!p) return;
  p.px = p.x;
  p.py = p.y;
  const u = Math.min(1, (p.elapsed += dt) / 515);
  const b = sim.arena.boss;
  p.x = p.sx + (b.x + 27 - p.sx)*u;
  p.y = p.sy + (b.y + 15 - p.sy)*u - 120*u*(1-u);
  sim.projectiles = sim.projectiles.filter(q => q.w !== undefined || q.motion ||
    Math.hypot(q.x-p.x,q.y-p.y) > 63+q.r);
  if (u === 1) {
    sim.returnPass = undefined;
    sim.bossFlashMs = 60;
    sim.impact = { x:p.x, y:p.y };
    sim.events.push("crash");
  }
}
