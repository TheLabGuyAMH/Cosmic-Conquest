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
  const vx = lost ? -94 : Math.min(105,Math.max(-105,h.vx));
  const x = Math.max(46,Math.min(a.width - 48,h.x + width/2 + vx*t*(1-t)));
  return { x,feet,contact,vy:speed+gravity*t };
}

// Anchors measured on the drawings. Both the shot and the flash use the
// outstretched hand, and the boots meet the same surface as the simulation.
export function hunterFrame(sim: Sim, firing: boolean, finish?: ReturnType<typeof finishMotion>) {
  const h = sim.hero;
  const scale = sim.arena.width > 400 ? 1.38 : 1.30;
  const pose = (key: string, frame: number, size: number, sole: number, handX: number, handY: number) =>
    ({ key, frame, size: size*scale, sole: sole*scale, handX: handX*scale, handY: handY*scale });
  if (sim.over === "won" && finish) {
    if (finish.contact >= 95) return pose("flight",7,73,35,28,49);
    if (finish.contact >= 0) return pose("flight",4,66,24,29,38);
    if (finish.vy < 115) return pose("flight",2,64,30,30,28);
    return pose("flight",3,71,34,30,43);
  }
  if (sim.over === "lost" || h.hurtMs > 820) return pose("hunter",5,68,33,27,46);
  if (h.dashMs) return pose("flight",5,86,21,40,27);
  if (h.duckMs) {
    const i = h.duckMs < 50 ? 0 : h.duckMs < 100 ? 1 : h.fireCooldown > 100 ? 3 : 2;
    return pose("guard",i,[70,64,57,55][i],[34,31,28,27][i],[33,30,27,26][i],[46,38,28,30][i]);
  }
  if (h.guardMs || h.parryMs) {
    const i = h.guardMs ? (h.guardMs > 55 ? 4 : 5) : h.parryMs > 227 ? 5 : h.parryMs > 115 ? 6 : 7;
    return pose("guard",i,i === 6 ? 78 : 67,32,28,i === 6 ? 20 : 39);
  }
  if (!h.grounded) {
    const frame = h.vy < -355 ? 0 : h.vy < -140 ? 1 : h.vy < 115 ? 2 : h.vy < 345 ? 6 : 3;
    return pose("flight",frame,[70,69,64,71,0,0,75][frame],[33,32,30,34,0,0,29][frame],
      [29,32,30,30,0,0,35][frame],[51,46,28,43,0,0,45][frame]);
  }
  if (h.landMs > 0) return pose("flight",4,66,24,29,38);
  if ((sim.act < 2 && h.y + ARCADE_HERO.height > sim.arena.ground-2) || Math.abs(h.vx) > 10) {
    const frame = Math.floor(h.stride/11)%8;
    const contact = [157,155,158,148,152,156,157,158][frame] / 168 - .5;
    return pose("stride",frame,75,75*contact,30,46);
  }
  if (firing) {
    // Hold the aim through each shot. A raised target lifts the arm.
    // The recovery drawing follows the round leaving the hand.
    const raised = sim.act === 2 && sim.arena.boss.y + 27 < h.y + ARCADE_HERO.height - 83;
    const recovering = h.fireCooldown > 30 && h.fireCooldown < 90;
    const frame = raised ? (recovering ? 2 : 6) : (recovering ? 3 : 4);
    return pose("aim",frame,72,35,29,[56,50,56,48,46,45,52,54][frame]);
  }
  return pose("hunter",0,68,33,28,51);
}
