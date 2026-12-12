import { ARCADE_HERO } from "@shared/arcade";
import { sleeves, type Aim } from "./sight";
import { above } from "./course";
import { aimY } from "./gesture";
import { aimSide } from "./crossing";
import type { Sim } from "./sim";

// Coordinates in stage pixels, relative to the hunter's feet. A whole cycle
// travels 112 pixels. The first 38 of each 56 are spent on one planted shoe.
const stepLength = 56;
const stance = 38;
const segment = 21.5;
// A tiny negative remainder can round back up to a full period.
// Roll it forward to frame zero instead of indexing the next row.
function wrap(d: number, period: number) {
  const cycle = d - period * Math.floor(d / period);
  return cycle === period ? 0 : cycle;
}
export const scaleOf = (sim: Sim) => sim.arena.width > 400 ? 1 : 1.30 / 1.38;

// A moving landing starts the support part of a step. Start on the
// other end of that same path when retreating.
export function plantFoot(sim: Sim, dx: number) {
  const size = scaleOf(sim);
  const side = aimSide(sim);
  const start = side*dx < 0 ? stance : 0;
  sim.hero.stride = (Math.round((sim.hero.stride/size-side*start)/stepLength)*stepLength + side*start)*size;
}

export function takeStride(sim: Sim, dx: number) {
  const h = sim.hero;
  const size = scaleOf(sim);
  const side = aimSide(sim);
  const from = side * h.stride / size;
  const to = from + side * dx / size;
  h.stride += dx;
  h.stepTravel = dx;
  if (h.landMs || h.brakeMs || h.duckMs || h.recoilMs) return;
  const boundary = to > from ? 0 : stance;
  if (Math.floor((from-boundary)/stepLength) !== Math.floor((to-boundary)/stepLength)) {
    sim.events.push(h.y + ARCADE_HERO.height < sim.arena.ground - 1 ? "rung" : "heel");
  }
}

// Solve the leg from hip to ankle. This also works in reverse when retreating.
// Only the free boot swings. Ease out of and back into contact with a horizontal
// velocity of -1 relative to the hip, just like the planted part of the step.
export function legAt(distance: number, height: number) {
  const d = wrap(distance, 2*stepLength);
  const t = Math.max(0,(d-stance)/(2*stepLength-stance));
  const lift = Math.sin(Math.PI*t);
  const x = stance/2 - d + 2*stepLength*t*t*(3-2*t);
  const tilt = lift*lift*(.32 + .96*Math.cos(Math.PI*t));
  const y = -5.8 - lift*lift*(14 + 8*Math.cos(Math.PI*t));
  return solveLeg(height, x, y, tilt, d<=stance);
}

export function solveLeg(height: number, x: number, y: number, tilt: number, planted: boolean) {
  const dy = y + height;
  const span = Math.hypot(x, dy);
  const bend = Math.sqrt(Math.max(0,segment*segment-span*span/4))/span;
  return { x, y, tilt, kneeX:x/2+dy*bend, kneeY:-height+dy/2-x*bend, planted };
}

// The belt, hand and scarf positions are measured from each of the 12
// waist-up drawings in the 314-unit source grid. Both renderer and shots
// use this same pose. The legs need only be solved when drawing the scene.
const tips = [
  [297,223],[281,234],[254,250],[288,223],
  [296,189],[288,188],[275,197],[292,189],
  [298,130],[286,134],[283,151],[293,131],
];
export type Ankle = { x: number; y: number; tilt: number };
export interface BodyPose {
  articulated: true;
  key: string;
  frame: number;
  size: number;
  scale: number;
  handX: number;
  handY: number;
  sole: number;
  height: number;
  shift: number;
  beltX: number;
  beltY: number;
  phase: number;
  aim?: Aim;
  flight?: { far: Ankle; near: Ankle; angle: number };
}

export function runningPose(sim: Sim, alpha = 1): BodyPose {
  const h = sim.hero;
  const scale = scaleOf(sim);
  const phase = aimSide(sim)*(h.stride - (1-alpha)*h.stepTravel)/scale;
  const beat = wrap(phase,stepLength);
  const height = 39.4 - 2.45*Math.cos((beat-19)*Math.PI*2/stepLength);
  const target = aimY(sim);
  const aim = sim.act !== 2 ? 0 : h.y+ARCADE_HERO.height-target > 72 ? 8 : h.y+ARCADE_HERO.height-target < 38 ? 0 : 4;
  const frame = aim + Math.floor(wrap(phase,112)/28);
  const [tx,ty] = tips[frame];
  const ink = .218;
  return { articulated: true as const, phase, height, scale, frame, size:314*ink*scale, key:"runner",
    beltX:114, beltY:267, shift:0,
    sole:(height + 110*ink)*scale, handX:(tx-114)*ink*scale, handY:(height+(267-ty)*ink)*scale };
}

// The scarf keeps moving when the feet stop. Let the knees take the
// weight of a shot without moving either shoe or the contact point.
export function standingPose(sim: Sim, firing: boolean): BodyPose {
  const h = sim.hero;
  const scale=scaleOf(sim);
  const target = aimY(sim);
  const rise = sim.act === 2 ? h.y+ARCADE_HERO.height-target : 60;
  const row = !firing ? 0 : rise > 85 ? 2 : rise < 32 ? 3 : 1;
  const flutter = Math.floor(sim.t/107)%6;
  const i = flutter < 4 ? flutter : 6-flutter;
  const frame = row*4+i;
  const beltX = [161,149,142,141][row];
  const beltY = [292,275,271,268][row];
  const ink = [.177,.196,.193,.199][row];
  // Give the pelvis lag on launch and follow-through on braking. The same
  // shift feeds the muzzle and is subtracted at both planted ankles.
  const support = h.grounded
    ? sim.ledges.find(l => Math.abs(l.y-h.y-ARCADE_HERO.height)<.01 && above(h.x,l)) : undefined;
  const car = support?.ferry;
  // Let the knees take the upward acceleration while the soles stay put.
  const load = Math.max(0,support?.spring?.rise ?? 0)/125;
  const shift = -5.3*(car?.lean ?? 0) -1.9*Math.sin(Math.PI*Math.min(1,h.fireCooldown*ARCADE_HERO.fireRate/1000));
  const height = 39.7 + 1.1*Math.sin(sim.t/263) + Math.min(0,shift)*.45 - 6.5*(car?.power ?? 0) - 5*load;
  const tipX = [[275,270,262,269],[296,299,298,299],[292,292,294,294],[291,288,284,283]][row][i];
  const tipY = [[264,268,269,268],[145,144,142,143],[89,79,77,76],[253,258,266,269]][row][i];
  return { articulated:true, key:"braced", height, frame, phase:0, scale, size:314*ink*scale,
    beltX,beltY,shift, sole:(height+(beltY-157)*ink)*scale,
    handX:((tipX-beltX)*ink+shift)*scale, handY:(height+(beltY-tipY)*ink)*scale };
}

export type Piece = { sheet:string; frame: number; x: number; y: number; angle: number; size: number; far: boolean; flip?: boolean };

// Assemble rigid drawings around measured pivots. No leg or boot stretches
// between frames. Draw the far leg in shade and hide the hip under the belt.
export function groundLeg(pose: BodyPose, far: boolean) {
  if (pose.key === "braced") return solveLeg(pose.height,(far ? 17 : -19)-pose.shift,-5.8,0,true);
  return legAt(pose.phase + (far ? stepLength : 0),pose.height);
}

export function hunterParts(pose: BodyPose): Piece[] {
  const parts: Piece[] = [];
  const { height, scale, shift, flight } = pose;
  const turn = flight?.angle ?? 0;
  const cos = Math.cos(turn), sin = Math.sin(turn);
  function pin(frame: number, x: number, y: number, u: number, v: number, angle: number, s: number, far: boolean) {
    const c = Math.cos(angle), d = Math.sin(angle);
    const dx = (157-u)*s, dy = (157-v)*s;
    // All joint positions are local to the belt, including during a roll.
    const u0 = x + dx*c - dy*d;
    const v0 = y + height + dx*d + dy*c;
    parts.push({ sheet:"runner", frame, x:(shift+u0*cos-v0*sin)*scale,
      y:(-height+u0*sin+v0*cos)*scale, size:314*s*scale, angle:angle+turn, far });
  }
  for (const far of [true,false]) {
    const foot = far ? flight?.far : flight?.near;
    const { x,y,kneeX,kneeY,tilt } = foot
      ? solveLeg(height,foot.x,foot.y-height,foot.tilt,false)
      : groundLeg(pose,far);
    const thigh = Math.atan2(kneeY+height,kneeX) - Math.atan2(149,69);
    const boot = Math.atan2(y-kneeY,x-kneeX) - Math.atan2(203,-9);
    pin(12,0,-height,116,89,thigh,segment/Math.hypot(69,149),far);
    pin(14,x,y,87,156,tilt,.08,far);
    pin(13,kneeX,kneeY,153,66,boot,segment/Math.hypot(9,203),far);
  }
  if (pose.aim) return sleeves(pose,parts);
  pin(pose.frame,0,-height,pose.beltX,pose.beltY,0,pose.size/(314*scale),false);
  parts[parts.length-1].sheet = pose.key;
  return parts;
}
