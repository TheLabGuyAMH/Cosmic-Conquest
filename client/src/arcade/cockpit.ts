import type { Sim } from "./sim";
import { ARCADE_STEP_MS } from "@shared/arcade";

// A driver and the machine share a seat. The rail is registered at (210,337)
// on every 384 px drawing, including the long follow-through. No part of the
// vehicle moves when a new drawing is selected.
const mounts = [
  // hull width, port across and down the hull, size of the driver's cel
  [218, .646, .462, 154], // diner grill
  [204, .705, .400, 152], // parcel press
  [181, .477, .215, 130], // gondola
  [213, .650, .620, 166], // orrery
  [201, .514, .328, 143], // submarine
];

// The original paintings have perspective. Register the two lowest tire
// edges to the same deck line instead of resting the transparent box on it.
export function axle(world: number, size: number) {
  const scale = size / 335;
  const angle = world === 0 ? .094 : .083;
  const margin = (world === 0 ? 12 : 14) * scale;
  return { angle, margin };
}

export function cockpit(world: number, width: number, ground: number, x: number, feet: number,
  aspect: number) {
  const [hull, port, depth, sprite] = mounts[world];
  const wide = width > 400;
  const size = hull * (wide ? 1 : .79);
  const height = size * aspect;
  const driver = sprite * (wide ? 1 : .86);
  const cx = Math.min(width - size/2 - 6, x - size*(port-.5));
  const seatX = cx + (port-.5)*size;
  // Leave the tall overhead fist clear of the score even on the highest beat.
  const rolling = world < 2;
  const base = rolling ? ground : Math.min(ground, Math.max(48 + driver*.81 + height*(1-depth),
    feet + (wide ? 99 : 68)));
  const compression = rolling ? feet - ground + (wide ? 110 : 92) : 0;
  const seatY = base - height*(1-depth) + compression;
  return { size, height, cx, base, driver, seatX, seatY,
    driverX: seatX - driver*18/384, driverY: seatY - driver*145/384 };
}

// Resolve weight on the simulation clock. A burst adds to the remaining
// velocity from the last hit. The visual and the target ride the same spring.
export function suspension(sim: Sim) {
  const s = sim.suspension;
  const dt = ARCADE_STEP_MS / 1000;
  s.v += (-310*s.y - 16*s.v)*dt;
  s.y += s.v*dt;
  return s.y;
}

export function driverPose(sim: Sim, calling: boolean) {
  const a = sim.attack;
  const hit = sim.staggerMs;
  if (hit > 0) return hit > 563 ? 14 : hit > 365 ? 15 : hit > 265 ? 14
    : hit > 158 ? 12 : hit > 73 ? 13 : 0;
  const next = a.state === "attack" ? a.nextMs : Infinity;
  if (sim.throwMs > 0) {
    const elapsed = 380 - sim.throwMs;
    // In a fast volley the arm stays out and the wrist beats in time.
    if (next + elapsed < 420) return elapsed < 98 || next < 45 ? 9 : 10;
    if (elapsed < 88) return 9;
    if (elapsed < 155) return 10;
    if (elapsed < 213) return 11;
    if (elapsed < 297) return 12;
    if (next >= 310) return 13;
  }
  if (a.state !== "rest") {
    const ms = a.state === "telegraph" ? a.ms : next;
    return ms <= 66 ? 8 : ms <= 190 ? 7 : ms <= 262 ? 6 :
      ms <= 335 ? 5 : ms <= 422 ? 4 : ms <= 510 ? 3 : ms <= 637 ? 2 : ms <= 753 ? 1 : 0;
  }
  if (calling) return 2;
  // The single intake of breath between volleys is tied to the rest.
  return a.ms < 120 ? 2 : a.ms < 260 ? 1 : 0;
}
