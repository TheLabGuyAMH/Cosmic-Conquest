import { ARCADE_HERO } from "@shared/arcade";
import { aimSide } from "./crossing";
import type { Sim } from "./sim";

// Coordinates in stage pixels, relative to the hunter's feet. A whole cycle
// travels 112 pixels. The first 38 of each 56 are spent on one planted shoe.
const stepLength = 56;
const stance = 38;
const segment = 21.5;
const wrap = (d: number, period: number) => d - period * Math.floor(d / period);
const scaleOf = (sim: Sim) => sim.arena.width > 400 ? 1 : 1.30 / 1.38;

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

function solveLeg(height: number, x: number, y: number, tilt: number, planted: boolean) {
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
export function runningPose(sim: Sim, alpha = 1) {
  const h = sim.hero;
  const scale = scaleOf(sim);
  const phase = aimSide(sim)*(h.stride - (1-alpha)*h.stepTravel)/scale;
  const beat = wrap(phase,stepLength);
  const height = 39.4 - 2.45*Math.cos((beat-19)*Math.PI*2/stepLength);
  const target = sim.arena.boss.y + (sim.crossing ? 47 : 27);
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
export function standingPose(sim: Sim, firing: boolean): ReturnType<typeof runningPose> {
  const { hero:h, arena:a } = sim;
  const scale=scaleOf(sim);
  const target = a.boss.y + (sim.crossing ? 47 : 27);
  const rise = sim.act === 2 ? h.y+ARCADE_HERO.height-target : 60;
  const row = !firing ? 0 : rise > 85 ? 2 : rise < 32 ? 3 : 1;
  const flutter = Math.floor(sim.t/107)%6;
  const i = flutter < 4 ? flutter : 6-flutter;
  const frame = row*4+i;
  const beltX = [161,149,142,141][row];
  const beltY = [292,275,271,268][row];
  const ink = [.177,.196,.193,.199][row];
  const shift = -1.9*Math.sin(Math.PI*Math.min(1,h.fireCooldown*ARCADE_HERO.fireRate/1000));
  const height = 39.7+1.1*Math.sin(sim.t/263)+shift*.45;
  const tipX = [[275,270,262,269],[296,299,298,299],[292,292,294,294],[291,288,284,283]][row][i];
  const tipY = [[264,268,269,268],[145,144,142,143],[89,79,77,76],[253,258,266,269]][row][i];
  return { articulated:true, key:"braced", height, frame, phase:0, scale, size:314*ink*scale,
    beltX,beltY,shift, sole:(height+(beltY-157)*ink)*scale,
    handX:((tipX-beltX)*ink+shift)*scale, handY:(height+(beltY-tipY)*ink)*scale };
}

export type Piece = { sheet:string; frame: number; x: number; y: number; angle: number; size: number; far: boolean };

// Assemble rigid drawings around measured pivots. No leg or boot stretches
// between frames. Draw the far leg in shade and hide the hip under the belt.
export function hunterParts(pose: ReturnType<typeof runningPose>): Piece[] {
  const parts: Piece[] = [];
  const { phase, height, scale, shift } = pose;
  function pin(frame: number, x: number, y: number, u: number, v: number, angle: number, s: number, far: boolean) {
    const c = Math.cos(angle), d = Math.sin(angle);
    const dx = (157-u)*s, dy = (157-v)*s;
    parts.push({ sheet:"runner", frame, x:(x+shift+dx*c-dy*d)*scale, y:(y+dx*d+dy*c)*scale, size:314*s*scale, angle, far });
  }
  for (const far of [true,false]) {
    const { x,y,kneeX,kneeY,tilt } = pose.key === "braced"
      ? solveLeg(height,(far ? 17 : -19)-shift,-5.8,0,true)
      : legAt(phase + (far ? stepLength : 0),height);
    const thigh = Math.atan2(kneeY+height,kneeX) - Math.atan2(149,69);
    const boot = Math.atan2(y-kneeY,x-kneeX) - Math.atan2(203,-9);
    pin(12,0,-height,116,89,thigh,segment/Math.hypot(69,149),far);
    pin(14,x,y,87,156,tilt,.08,far);
    pin(13,kneeX,kneeY,153,66,boot,segment/Math.hypot(9,203),far);
  }
  pin(pose.frame,0,-height,pose.beltX,pose.beltY,0,pose.size/(314*scale),false);
  parts[parts.length-1].sheet = pose.key;
  return parts;
}
