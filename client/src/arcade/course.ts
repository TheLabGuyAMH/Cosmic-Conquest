import { ARCADE_HERO as H, routeFor } from "@shared/arcade";
import type { Lift } from "./movement";
import type { Sim } from "./sim";

// The airborne forward boot extends past the narrower damage box.
export const above = (x: number, l: Lift) => x + H.width + 7 > l.x && x - 4 < l.x + l.w;

// Each pair of stops is laid out in distance along the scrolling street.
// A station is the percentage at which its centre reaches the left quarter.
// Each striped obstacle has an approach lift. Jump early to run along it,
// or jump the stripe directly. The next platform can be a second storey.
type Crossing = [station: number, rise: number, upper?: number];
export interface Course {
  frame: number;
  ms: number;
  waves: [string, string];
  stops: [Crossing[], Crossing[]];
}

const streets: readonly [Crossing[], Crossing[]][] = [
  [[[36, 60], [77, 76]], [[23, 64], [50, 71, 133], [84, 55]]],
  [[[31, 78, 134], [68, 60]], [[26, 65], [59, 71], [83, 69, 136]]],
  [[[28, 63], [59, 82, 139]], [[22, 81], [49, 64], [78, 86, 140]]],
  [[[27, 78], [51, 65], [84, 84]], [[22, 66, 128], [47, 81], [71, 70, 130]]],
  [[[25, 69], [54, 82, 140], [83, 77]], [[20, 80], [45, 65, 127], [65, 70], [87, 80, 137]]],
];

export type Hurdle = { x: number; w: number; h: number };

export function streetSpeed(width: number) {
  return width > 400 ? 177 : 139;
}

export function layStreet(sim: Sim) {
  const route = sim.course ?? routeFor(sim.boss.bounty);
  const { width, ground } = sim.arena;
  const speed = streetSpeed(width);
  const row = route.frame;
  const ledges: Lift[] = [];
  const hurdles: Hurdle[] = [];
  const stops = (sim.course?.stops ?? streets[row])[sim.act];
  const express = stops.findIndex(([,,upper]) => !upper);
  for (let index = 0; index < stops.length; index++) {
    const [station, rise, upper] = stops[index];
    const x = width * .24 + (route.ms * station / 100 - sim.travelMs) * speed / 1000;
    const w = [54, 72, 57, 80, 68][row];
    const h = [45, 38, 38, 27, 39][row];
    // Stop short of the next boarding edge even on a narrow screen.
    const gap = ((stops[index+1]?.[0] ?? 100) - station) * route.ms * speed / 100000;
    const run = index === express ? Math.max(0, Math.min(1.42 * speed, gap - 150)) : 0;
    if (x < -185 - run || x > width + 200) continue;
    if (x >= -185) hurdles.push({ x, w, h });
    // Keep the same platform object from tick to tick so the contact
    // calculation can carry a planted boot through the full displacement.
    const platform = (key: number, left: number, top: number, span: number) => {
      const lift: Lift = sim.ledges.find(l => l.station === key) ?? { station: key, x: left, y: top, w: span };
      lift.x = left;
      lift.y = top;
      ledges.push(lift);
      return lift;
    };
    const wave = Math.sin(sim.travelMs/480 + station);
    // Allow for the thrusters extending below the platform. Flames
    // and the tops of the other obstacles must remain visible at the dip.
    const clearance = Math.max(rise, h + 51);
    const lower = platform(station, x - 79, ground - clearance + 5*wave, 121);
    if (index === express) {
      const car: NonNullable<Lift["ferry"]> = lower.ferry ??= { impact: 0, power: 0 };
      if (car.started !== undefined) {
        // A damped spring takes the landing. Ease into a bank over the
        // hazard, then coast to a halt with the street moving underneath.
        const age = sim.travelMs - car.started;
        const t = Math.min(1, Math.max(0, (age - 65) / 1160));
        car.power = 4*t*(1-t);
        car.lean = Math.sin(2*Math.PI*t);
        lower.x += run * t*t*(3 - 2*t);
        lower.y += 11 * car.impact * Math.exp(-age / 124) * Math.sin(age / 42)
          - 36 * Math.sin(Math.PI * t) ** 2;
      }
    }
    if (upper) platform(-station, x + 8, ground - upper - 5*wave, 115);
  }
  sim.ledges = ledges;
  sim.hurdles = hurdles;
}

// A stripe is safe at its thin painted outline. A dash passes through it.
// As with the enemy collision, test the body, not the scarf or the boots.
export function onStripe({ hero, hurdles, arena }: Sim) {
  return hurdles.some(p => hero.y + H.height - hero.clearance - 3 > arena.ground - p.h + 5
    && Math.abs(hero.x + H.width/2 - p.x) < p.w/2 + 2);
}
