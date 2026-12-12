import { ARCADE_STEP_MS, routeFor } from "@shared/arcade";
import type { Sim } from "./sim";
import type { Piece } from "./stride";
import { absorbHit, actingParts, balance, preparation, type Balance } from "./acting";
import { actorScale } from "./gesture";

type Foot = { x: number; lift: number; px: number; prevLift: number };
type Step = { side: 0 | 1; age: number; ticks: number; start: number; end: number };
export type Stance = {
  feet: [Foot, Foot];
  swing?: Step;
  lead: 0 | 1;
  pace: number;
  brake: number;
  compression: number;
  balance: Balance;
};

const shoe = (x: number): Foot => ({ x, px:x, lift:0, prevLift:0 });
const span = 41;
const mark = (side: number) => side === 0 ? -span : span;
const clamp = (x: number, limit: number) => Math.min(limit, Math.max(-limit, x));

// The stamp is lifted from the ground between close-set shoes. Gather
// the leading leg on the final step, before switching to the pickup art.
function gathering(sim: Sim) {
  const attacks = sim.boss.phases[sim.phase-1].attacks;
  return sim.phase === 1 && sim.attack.ms <= 265 &&
    attacks[sim.attack.index % attacks.length].kind === "stamp";
}

// Only one boot can leave the floor at a time. Positions are relative to
// the belt at full size. Subtracting the stage travel holds a supporting
// sole still in the world, including on frames between two physics ticks.
export function shiftWeight(sim: Sim) {
  if (sim.phase > 2 || sim.attack.state !== "rest" || sim.crossing ||
      sim.throwMs || sim.staggerMs || sim.boardingMs ||
      sim.projectiles.some(p => p.crew && p.age! >= -650 && p.age! < 0)) {
    sim.stance = undefined;
    return;
  }
  const b = sim.arena.boss;
  const stride = sim.phase === 1 ? (b.x-b.px)*.65/actorScale(sim) : 0;
  const s: Stance = sim.stance ??= {
    feet: [shoe(-span),shoe(span)], lead:0, pace:0, brake:0, compression:0, balance:balance(),
  };
  absorbHit(sim, s.balance);
  const beat = s.pace;
  s.pace += (stride-beat)*.34;
  s.brake = Math.max(0,s.brake-1);
  if (Math.abs(beat)>1.35 && Math.abs(stride)<Math.abs(beat)*.56) s.brake = 6;
  s.compression *= .7;
  for (const foot of s.feet) {
    foot.px = foot.x;
    foot.prevLift = foot.lift;
    foot.x -= stride;
  }
  if (!s.swing) {
    const gather = gathering(sim);
    const left = Math.abs(s.feet[0].x + (gather ? 4 : span));
    const right = Math.abs(s.feet[1].x - span);
    const side = left === right ? (stride < 0 ? 0 : 1) : left > right ? 0 : 1;
    if (Math.max(left,right) < 6) return;
    const remaining = Math.floor(sim.attack.ms / ARCADE_STEP_MS + .0001);
    if (remaining < 4) return;
    const ticks = Math.min(remaining, Math.round(12 - Math.min(6,Math.abs(stride)*1.36)));
    // Aim a half-step ahead of the hips, then let the trailing leg catch up.
    s.lead = side;
    const target = gather && side === 0 ? -4 : mark(side);
    s.swing = { side, age:0, ticks, start:s.feet[side].px,
      end:target+clamp(stride*Math.min(ticks*.6+1,remaining-ticks),16) };
  }
  const move = s.swing;
  const boot = s.feet[move.side];
  move.start -= stride;
  const u = ++move.age / move.ticks;
  const distance = move.end-move.start;
  boot.x = move.start + distance*u*u*(3-2*u);
  boot.lift = Math.min(16,4+Math.abs(distance)*.25) * Math.sin(Math.PI*u)**2;
  if (move.age === move.ticks) {
    boot.lift = 0;
    s.compression = Math.min(5,Math.abs(distance)*.1);
    if (Math.abs(distance) > 19) sim.events.push("step");
    s.swing = undefined;
  }
}

export function stanceParts(sim: Sim, s: Stance, alpha: number): Piece[] {
  const world = routeFor(sim.boss.bounty).frame;
  const scale = actorScale(sim)/.65;
  const parts: Piece[] = [];
  const draw = (frame: number, x: number, y: number, angle = 0, far = false, size = 160) =>
    parts.push({ sheet:"acting", frame, x:x*scale, y:y*scale, size:size*scale, angle, far, flip:far && frame !== 23 });
  const feet = s.feet.map(f => ({
    x: f.px + (f.x-f.px)*alpha, lift: f.prevLift + (f.lift-f.prevLift)*alpha,
  }));
  const breath = sim.t / [190,148,215,175,232][world];
  const rise = Math.sin(breath);
  const cue = preparation(sim);
  const dip = gathering(sim) ? Math.min(1, (265-sim.attack.ms)/235) : 0;
  // Favour the supporting leg on takeoff. Bend BOTH knees to absorb a
  // landing. Keep the pelvis within the reach of the more extended leg.
  const hip = clamp((feet[0].x + feet[1].x)*.28 + (feet[0].lift-feet[1].lift)*.29,16) + 11*dip;
  const length = 46;
  const spread = 10;
  const reach = Math.max(Math.abs(hip-spread-feet[0].x),Math.abs(feet[1].x-hip-spread));
  const height = Math.min(96 + rise*2.6 - s.compression - (s.brake ? 6 : 0) - (cue?.dip ?? 0) - 44*s.balance.body,
    13 + Math.sqrt(Math.max(0,4*length*length-reach*reach)));
  for (const side of [1,0]) {
    const far = side === 1;
    const ankle = feet[side];
    const x = hip + (far ? spread : -spread);
    const y = -height;
    const dx = ankle.x-x, dy = height-13-ankle.lift;
    const distance = Math.hypot(dx,dy);
    const bend = (far ? -1 : 1)*Math.sqrt(Math.max(0,length*length-distance*distance/4))/Math.max(.01,distance);
    const kneeX = x+dx/2-dy*bend, kneeY = y+dy/2+dx*bend;
    const shin = Math.atan2(kneeX-ankle.x, -13-ankle.lift-kneeY);
    const bias = [.39,.46,.27,.36,.51][world];
    const thigh = Math.atan2(x-kneeX,kneeY-y) + (far ? bias : -bias);
    // Tuck the top of the shin under the rounded knee. The second shoe
    // is drawn at three quarters to show the toes turning out.
    draw(21,kneeX+.57*(ankle.x-kneeX),kneeY+.57*(-13-ankle.lift-kneeY),shin,far,147);
    draw(20,(x+kneeX)/2,(y+kneeY)/2,thigh,far,148);
    const boot = far && (world===2 || world===4) ? 134 : 160;
    draw(22+side,ankle.x,-13*boot/160-ankle.lift,ankle.lift*(far ? .016 : -.016),far,boot);
  }
  const turn = clamp(.023*s.pace + .016*rise,.12);
  if (cue) {
    // Arms cross the collar during the pickup. Here the whole upper
    // body is inked together, pivoted at the same belt as the separate cels.
    const tilt = turn + cue.turn + s.balance.body;
    const lever = 84*cue.size/320;
    draw(cue.frame,hip+lever*Math.sin(tilt),-height+9-lever*Math.cos(tilt),tilt,false,cue.size);
  } else {
    parts.push(...actingParts(sim,s.balance,hip,height,turn,scale,alpha));
  }
  return parts;
}
