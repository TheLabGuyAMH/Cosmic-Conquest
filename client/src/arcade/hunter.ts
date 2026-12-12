import { ARCADE_HERO } from "@shared/arcade";
import type { Sim } from "./sim";

// Anchors measured on the drawings. Both the shot and the flash use the
// outstretched hand, and the boots meet the same surface as the simulation.
export function hunterFrame(sim: Sim, firing: boolean) {
  const h = sim.hero;
  const scale = sim.arena.width > 400 ? 1.16 : 1.23;
  const pose = (key: string, frame: number, size: number, sole: number, handX: number, handY: number) =>
    ({ key, frame, size: size*scale, sole: sole*scale, handX: handX*scale, handY: handY*scale });
  if (sim.over === "won") return pose("flight",7,73,35,28,49);
  if (sim.over === "lost" || h.hurtMs > 820) return pose("hunter",5,68,33,27,46);
  if (h.dashMs) return pose("flight",5,86,21,40,27);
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
    const frame = Math.floor(sim.t / 100) % 8;
    return pose("aim",frame,72,35,29,[56,50,56,48,46,45,52,54][frame]);
  }
  return pose("hunter",0,68,33,28,51);
}
