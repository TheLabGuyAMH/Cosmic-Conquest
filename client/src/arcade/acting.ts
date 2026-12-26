import { ARCADE_STEP_MS, routeFor } from "@shared/arcade";
import type { Sim } from "./sim";

// Meter levels at 15 Hz. The speaker pauses before the final word
// of the third call. Keep the radio needle still in that silence.
const lines = [
  "004455055605055554000450500",
  "0050550550" + "0664550045" + "6550450055",
  "0044556554" + "5055540544" + "4550655554" + "5550445554" + "5400000000" + "0466655545" + "5400",
  "0465645500" + "4545044555" + "4556544555" + "0055540004" + "540",
  "0046545500" + "0544055005" + "4655000556" + "5545555000" + "4004005004" + "500",
];

export function callLevel(world: number, seconds?: number) {
  if (seconds === undefined || seconds < 0) return 0;
  return Number(lines[world][Math.floor(seconds*15)] ?? 0);
}

// Recoil still informs the path of the hunter’s shots.
export const flinchMs = 332;
export function balance() {
  return { body:0, prevBody:0, spin:0, flinch:0 };
}

export type Balance = ReturnType<typeof balance>;

export function absorbHit(sim: Sim, s: Balance) {
  const world = routeFor(sim.boss.bounty).frame;
  const dt = ARCADE_STEP_MS/1000;
  s.prevBody = s.body;
  s.flinch = Math.max(0,s.flinch-ARCADE_STEP_MS);
  if (sim.events.includes("hit")) {
    const fresh = !s.flinch;
    // Heavier rivals give less under pressure. Successive hits reinforce
    // the motion without starting a new reaction on every tick.
    const push = [1.85,3.1,2.2,2.45,2.8][world];
    s.spin = Math.min(push,s.spin + push*(fresh ? 1 : .3));
    if (fresh) {
      s.flinch = flinchMs;
      sim.events.push("brace");
    }
  }
  s.spin -= (315*s.body+19*s.spin)*dt;
  s.body += s.spin*dt;
}

// The pickup uses the last third of a second of rest. It never
// shortens the warning or consumes the window for a card.
export function preparation(sim: Sim) {
  const list = sim.boss.phases[sim.phase-1].attacks;
  if (sim.attack.state !== "rest" || sim.attack.ms > 340 ||
      sim.attack.index % list.length !== 0 || sim.phase > 2) return;
  const t = 1-sim.attack.ms/340;
  return t<.28 ? 0 : t<.51 ? 1 : t<.74 ? 2 : 3;
}
