import { RECOIL_MS } from "./movement";
import { dashPose, recoilPose } from "./rush";
import { absorb, inFlight } from "./acrobat";
import { runningPose, standingPose } from "./stride";
import { ARCADE_HERO } from "@shared/arcade";
import type { Sim } from "./sim";

// The score stops on the decisive hit. Finish the motion against the stage
// floor on the presentation clock, including a fall from a moving platform.
export function finishMotion(sim: Sim, ms: number) {
  const { hero: h, arena: a } = sim;
  const { height, width, gravity } = ARCADE_HERO;
  const start = h.y + height;
  const lost = sim.over === "lost";
  const speed = lost ? -182 : Math.max(-210, h.vy);
  const air = !lost && start >= a.ground ? 0 :
    (Math.sqrt(speed*speed + 2*gravity*Math.max(0,a.ground-start)) - speed) / gravity;
  const t = Math.min(air, ms / 1000);
  const contact = ms - air*1000;
  const feet = contact >= 0 ? a.ground : start + speed*t + .5*gravity*t*t;
  const vx = lost ? (h.vx > 0 ? 94 : -94) : Math.min(105,Math.max(-105,h.vx));
  const x = Math.max(46,Math.min(a.width - 48,h.x + width/2 + vx*t*(1-t)));
  return { x,feet,contact,vy:speed+gravity*t, elapsed:ms };
}

// Anchors measured on the drawings. Both the shot and the flash use the
// outstretched hand, and the boots meet the same surface as the simulation.
export function hunterFrame(sim: Sim, firing: boolean, finish?: ReturnType<typeof finishMotion>, alpha = 1) {
  const h = sim.hero;
  const scale = sim.arena.width > 400 ? 1.38 : 1.30;
  const pose = (key: string, frame: number, size: number, sole: number, handX: number, handY: number) =>
    ({ articulated: false as const, key, frame, size: size*scale, sole: sole*scale, handX: handX*scale, handY: handY*scale });
  if (sim.over === "won" && finish) {
    if (finish.contact >= 95) return pose("flight",7,73,35,28,49);
    if (finish.contact >= 0) return absorb(sim,false,1,95-finish.contact,finish.vy);
    if (finish.vy < 115) return pose("flight",2,64,30,30,28);
    return pose("flight",3,71,34,30,43);
  }
  if (sim.over === "lost") return recoilPose(sim,finish?.elapsed ?? 0,finish?.contact ?? -1);
  if (h.dashMs) return dashPose(sim,alpha);
  if (h.recoilMs && !h.guardMs) return recoilPose(sim, RECOIL_MS-h.recoilMs);
  if (h.duckMs) {
    const i = h.duckMs < 50 ? 0 : h.duckMs < 100 ? 1 : h.fireCooldown > 100 ? 3 : 2;
    return pose("guard",i,[70,64,57,55][i],[34,31,28,27][i],[33,30,27,26][i],[46,38,28,30][i]);
  }
  if (h.guardMs || h.parryMs) {
    const i = h.guardMs ? (h.guardMs > 55 ? 4 : 5) : h.parryMs > 227 ? 5 : h.parryMs > 115 ? 6 : 7;
    return pose("guard",i,i === 6 ? 78 : 67,32,28,i === 6 ? 20 : 39);
  }
  if (!h.grounded) return inFlight(sim,firing,alpha);
  if (h.landMs > 0) return absorb(sim,firing,alpha,h.landMs,h.landingSpeed);
  if (h.brakeMs > 0) return absorb(sim,firing,alpha,h.brakeMs,320);
  if (Math.abs(h.stepTravel) > .01) return runningPose(sim, alpha);
  return standingPose(sim, firing);
}
