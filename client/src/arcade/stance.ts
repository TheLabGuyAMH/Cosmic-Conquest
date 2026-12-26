import { ARCADE_STEP_MS, routeFor } from "@shared/arcade";
import type { Sim } from "./sim";
import { chest, flourishScale } from "./rivals";
import { absorbHit, balance, flinchMs, preparation, type Balance } from "./acting";

// These are complete drawings. The diver also uses her drawn flinch.
// Each performance keeps its own prop in hand, even when taking a hit.
// Rows are the pan, stamp, cape, watch and diver's salute respectively.
const strideLength = 44;
const flinch = 16; // the diver’s first two spill drawings
const scores = [
  { call:[15,1,2,1], hold:[15,0,1,0], hit:[2,13,2,1], ready:[14,2,1,0], beat:156 },
  { call:[15,14,13,0], hold:[0,15,14,15], hit:[1,13,1,0], ready:[14,15,1,0], beat:119 },
  { call:[15,14,13,14], hold:[0,1,14,15], hit:[1,2,14,15], ready:[13,14,15,0], beat:183 },
  { call:[15,0,2,1], hold:[15,0,1,0], hit:[1,2,0,1], ready:[14,1,15,0], beat:131 },
  { call:[0,14,15,14], hold:[0,1,0,14], hit:[flinch,flinch+1,flinch,0], ready:[1,14,1,0], beat:167 },
];

// Ink measurements at half opacity, relative to x=160. Each row lists
// the two ends of the lowest sole, the transparent rows below it, then
// any other toe or heel that can take the weight as [x, rows higher].
// Order is 0, 1, 2, 13, 14, 15, then the diver’s two recoil drawings.
type Feet = readonly [left:number, right:number, gap:number, ...edges:number[]];
const contacts: Feet[][] = [
  [[-79,-54,8,86,1],[-81,-55,8,94,2],[-92,82,8],[-84,-59,8,96,3],[-76,-53,8,103,3],[-74,-46,8,98,3]],
  [[42,65,8,-74,1],[42,65,8,-77,1],[40,64,8,-82,2],[57,88,8,-84,1],[59,85,8,-98,1],[87,87,7,-94,2,105,1]],
  [[-55,63,8],[-73,64,8],[-72,71,7],[-84,82,8],[-73,76,8],[-47,82,8]],
  [[48,56,7,-71,1,66,1],[44,54,7,-77,1],[-72,72,8],[-82,61,8],[-95,84,8],[-73,68,8]],
  [[-66,52,8,62,1],[-73,-64,7,62,1],[-38,54,8],[-68,52,8],[-99,-94,7,51,2,61,3],[-106,72,8],[5,23,8,-48,2],[29,47,8,-68,1]],
];
const boots = (world:number, frame:number) => contacts[world][frame < 3 ? frame : frame-10];

export type Stance = {
  age: number;
  balance: Balance;
  frame: number;
  plant: number;
  travel: number;
  pace: number;
};

function exposure(sim: Sim, s: Stance, world: number) {
  const score = scores[world];
  const ready = preparation(sim);
  if (ready !== undefined) return score.ready[ready];
  // A second pellet cannot restart a recoil halfway through. The lighter
  // movements get back to the guard sooner than the heavier ones.
  if (s.balance.flinch > 0) {
    const t = flinchMs - s.balance.flinch;
    return score.hit[t < 50 ? 0 : t < score.beat ? 1 : t < 234 ? 2 : 3];
  }
  if (sim.line && sim.line.ms > 1120) {
    const t = 1700 - sim.line.ms;
    return score.call[t < 105 ? 0 : t < 202 ? 1 : t < 432 ? 2 : 3];
  }
  return score.hold[Math.floor(s.age/score.beat)%4];
}

export function shiftWeight(sim: Sim) {
  if (sim.phase > 2 || sim.attack.state !== "rest" || sim.crossing ||
      sim.throwMs || sim.staggerMs || sim.boardingMs ||
      sim.projectiles.some(p => p.crew && p.age! >= -650 && p.age! < 0)) {
    sim.stance = undefined;
    return;
  }
  const b = sim.arena.boss;
  const world = routeFor(sim.boss.bounty).frame;
  const s = sim.stance ??= {
    age:0, balance:balance(), frame:scores[world].hold[0], plant:b.x, travel:0, pace:0,
  };
  absorbHit(sim, s.balance);
  const frame = exposure(sim,s,world);
  const scale = flourishScale(sim);
  // Keep a held drawing still against the deck. On a change of drawing
  // retain the nearest common footprint, unless the actor needs to step.
  // The second stage rides the flatbed, whose origin is itself moving.
  if (sim.phase === 2) s.plant = b.x;
  else {
    const was = boots(world,s.frame), now = boots(world,frame);
    const left = s.plant + (was[0]-now[0])*scale;
    const right = s.plant + (was[1]-now[1])*scale;
    const pin = Math.abs(left-b.x) < Math.abs(right-b.x) ? left : right;
    // Keep the centre travelling smoothly through fast passages. Let
    // the trailing foot roll up as the weight crosses the front boot.
    const pace = (b.x-b.px)/scale;
    s.pace += (pace-s.pace)*.32;
    const stride = Math.min(1,Math.abs(s.pace)/2);
    s.plant = Math.abs(pin-b.x) <= 8*scale ? pin+(b.x-pin)*stride : b.x;
    s.travel += Math.abs(b.x-b.px)/scale;
    if (s.travel >= strideLength) {
      sim.events.push("step");
      s.travel -= strideLength;
    }
  }
  s.age += ARCADE_STEP_MS;
  s.frame = frame;
}

// Renderers receive a single contact point. The figure, feet and reaction
// share the pose even at intermediate refresh rates. Never rotate a neck,
// leg or boot. A hit rocks the weight back onto the trailing heel.
export function stanceDrawing(sim: Sim, s: Stance, alpha: number, still=false) {
  const world = routeFor(sim.boss.bounty).frame;
  const scale = flourishScale(sim);
  const b = sim.arena.boss;
  const x = s.plant + 42 - (1-alpha)*(b.x-b.px)*(sim.phase===2 ? 1 : Math.min(1,Math.abs(s.pace)/2));
  const floor = b.py+(b.y-b.py)*alpha+b.h;
  const sole = boots(world,s.frame);
  const roll = Math.sin(s.travel*Math.PI/strideLength) ** 2;
  const step = .044*roll*Math.max(-1,Math.min(1,s.pace/3));
  const angle = still ? 0 : step+Math.max(0,s.balance.prevBody+(s.balance.body-s.balance.prevBody)*alpha)*.38;
  const height = (160-sole[2])*scale;
  const sin = Math.sin(angle), cos = Math.cos(angle);
  // Project the outline onto the floor normal. The supporting edge
  // changes when one boot is a couple of ink rows above the other.
  let heel = angle < 0 ? sole[0] : sole[1];
  let drop = heel*sin;
  for (let i=3; i<sole.length; i+=2) {
    const depth = sole[i]*sin-sole[i+1]*cos;
    if (depth > drop) {
      drop = depth;
      heel = sole[i];
    }
  }
  const cx = x + heel*scale*(1-cos)+height*sin;
  const cy = floor - height*cos-drop*scale;
  // For a glancing shot show the spark on the jacket, never in the gap
  // between legs. This is a drawing adjustment only, not a hit-box change.
  const spill = s.frame >= flinch;
  const frame = spill ? s.frame-flinch : s.frame;
  const [dx,dy] = spill ? (frame ? [9,171] : [-19,161]) : chest[world][frame];
  const ribX = cx + dx*scale*cos - (height-dy*scale)*sin;
  const ribY = cy + dx*scale*sin + (height-dy*scale)*cos;
  const near = (v:number) => Math.max(-9*scale, Math.min(9*scale, v));
  const contact = { x:ribX+near(sim.impact.x-ribX), y:ribY+near(sim.impact.y-ribY) };
  return {sheet:spill ? "spill" : "flourish", frame, x:cx, y:cy, size:320*scale, angle, contact};
}

// Bottom transparent rows per frame, measured on each protected 288px sheet.
// Plant the painted soles on the platform, even on a crouch or follow-through.
const SOLE = [
  [4,5,3,13,5,28,26,13,18,7,5,4,5,5,7,6,6,5,7,11,10,8,9,7,7,10,8,9],
  [4,5,4,17,4,20,39,8,32,2,5,2,5,4,7,6,7,6,8,9,8,7,9,9,6,5,9,8],
  [4,4,2,14,4,20,37,9,23,8,4,2,4,5,6,6,6,5,8,9,11,8,7,7,8,8,8,9],
  [3,4,4,27,12,33,37,10,30,5,4,6,4,5,7,7,6,5,6,9,8,8,9,7,7,8,11,8],
  [2,3,4,19,11,30,33,10,26,3,5,5,5,5,5,7,7,6,7,9,9,9,12,6,5,9,9,4],
];

export function soleGap(world:number, frame:number) {
  return SOLE[world][frame];
}
