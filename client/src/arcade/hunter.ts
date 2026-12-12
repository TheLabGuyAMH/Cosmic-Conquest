import { crouch, palm, pivot } from "./gloves";
import { sight } from "./sight";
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
  if (h.guardMs || h.parryMs || h.withdrawMs) return palm(sim,firing,alpha);
  const body = h.duckMs ? crouch(sim,firing,alpha)
    : !h.grounded ? inFlight(sim,firing,alpha)
    : h.landMs > 0 ? absorb(sim,firing,alpha,h.landMs,h.landingSpeed)
    : h.brakeMs > 0 ? absorb(sim,firing,alpha,h.brakeMs,320)
    : Math.abs(h.stepTravel) > .01 ? runningPose(sim,alpha) : standingPose(sim,firing);
  const turned = pivot(sim,body);
  // Preserve the hand-painted turn, slap, crouch and the tight part of
  // the flip. Let the glove track the target through takeoff and landing.
  if (turned !== body || !firing || h.duckMs || Math.abs(body.flight?.angle ?? 0)>.42) return turned;
  return sight(sim,body,alpha);
}
