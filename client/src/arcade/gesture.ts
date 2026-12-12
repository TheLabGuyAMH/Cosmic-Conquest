import { routeFor, type ArcadeAttack } from "@shared/arcade";
import type { Sim } from "./sim";

// The new sheets share a floor at y=388 in a 400-unit square. Keep the
// same magnification throughout a throw, including when the arm reaches up.
// Grip coordinates are relative to the centre line and floor, in source units.
// Each row reads horizontal throw, open hands, low sweep.
const grips = [
  [[-145,190],[-130,129],[-163,19]],
  [[-164,190],[-138,119],[-170,15]],
  [[-152,200],[-138,138],[-166,11]],
  [[-174,203],[-142,139],[-175,36]],
  [[-150,211],[-134,134],[-170,14]],
];

export function actorScale(sim: Sim) {
  const wide = sim.arena.width > 400;
  return sim.phase === 1 ? (wide ? .65 : .49) : (wide ? .412 : .455);
}

// The material released on a wave runs along the ground. In the second
// round it comes from the machine underneath the rider.
export function throwOrigin(sim: Sim, attack: ArcadeAttack) {
  const b = sim.arena.boss;
  const grip = attack.kind === "aimed" ? 0 : attack.kind === "spread" ? 1 :
    attack.kind === "wave" && sim.phase===1 ? 2 : -1;
  if (grip < 0 || sim.phase === 3) return {x:b.x, y:b.y+(sim.arena.width>400 ? 1 : 25)};
  const [dx,dy] = grips[routeFor(sim.boss.bounty).frame][grip];
  const scale = actorScale(sim);
  return {x:b.x+42+scale*dx, y:b.y+b.h-scale*dy};
}

type Action = "aimed" | "spread" | "wave" | "rain";

// Frames progress by time in the attack, never by number of paint calls.
// A short series of throws needs a fresh wind-up before each release.
function prepare(kind: Action, u: number) {
  switch (kind) {
    case "aimed": return u < .19 ? 0 : u < .44 ? 15 : 1;
    case "spread": return u < .15 ? 15 : u < .55 ? 4 : 5;
    case "wave": return u < .18 ? 14 : u < .55 ? 8 : 9;
    case "rain": return u < .24 ? 0 : u < .61 ? 4 : 5;
  }
}

function recover(kind: Action, ms: number, next: number) {
  // If it is one continuous shower, beat on the downstroke and keep
  // both hands high. Save the full arm drop for the very last release.
  const rapid = ms + next <= 435;
  switch (kind) {
    case "rain": return rapid ? (ms < 95 ? 6 : 5)
      : ms < 105 ? 6 : ms < 210 ? 7 : ms < 300 ? 5 : 0;
    case "aimed": return rapid ? (ms < 78 ? 2 : next > 113 ? 3 : 1)
      : ms < 85 ? 2 : ms < 180 ? 3 : ms < 277 ? 11 : 15;
    case "spread": return ms < 126 ? 7 : ms < 220 ? 5 : ms < 308 ? 0 : 15;
    case "wave": return ms < 106 ? 10 : ms < 206 ? 11 : ms < 290 ? 14 : 0;
  }
}

// Leave the signature props, crossing, boarding and final cockpit to their
// own sequences. In rest, the attack cursor already points to the next move.
export function gesture(sim: Sim) {
  if (sim.phase === 3 || sim.over === "won" || sim.crossing || sim.boardingMs) return;
  const hit = sim.staggerMs;
  if (hit) return hit > 493 ? 12 : hit > 320 ? 13 : hit > 145 ? 14 : hit > 68 ? 11 : 15;
  const a = sim.attack;
  const rest = a.state === "rest";
  const list = sim.boss.phases[sim.phase-1].attacks;
  const action = list[(a.index-Number(rest))%list.length];
  if (!action || rest && !sim.throwMs) return;
  const kind = action.kind;
  if (kind !== "aimed" && kind !== "spread" && kind !== "wave" && kind !== "rain") return;
  if (a.state === "telegraph") return prepare(kind,1-a.ms/action.telegraphMs);
  if (sim.throwMs) return recover(kind,380-sim.throwMs,rest || kind==="spread" ? Infinity : a.nextMs);
  // The first throw starts on the next simulation tick. Between slower
  // throws the rival has time to draw the arm fully back.
  return prepare(kind,a.fired ? 1-a.nextMs/Math.max(1,action.telegraphMs) : 1);
}

// Heights from the sole to the ribs on the sixteen drawings. Ease the
// aim between poses over several ticks. Shots already in flight keep
// their own path, so a sudden duck can still beat one.
const ribs = [158,177,161,138,96,147,184,178,91,134,109,128,178,143,138,185];
export function followTorso(sim: Sim, crouching: boolean) {
  const b = sim.arena.boss;
  const frame = gesture(sim);
  const rest = sim.phase === 1 ? (sim.arena.width > 400 ? 106 : 78) : 67;
  const target = frame !== undefined ? ribs[frame]*actorScale(sim)
    : crouching ? rest*.72 : rest;
  b.focus += Math.max(-6,Math.min(6,target-b.focus));
}

export function aimY(sim: Sim) {
  const b = sim.arena.boss;
  return b.y + b.h - (sim.crossing ? 47 : b.focus);
}
