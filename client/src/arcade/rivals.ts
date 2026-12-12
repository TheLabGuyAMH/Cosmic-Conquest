import { followTorso } from "./gesture";
import { suspension } from "./cockpit";
import { advanceCrossing, bracing, homeMark } from "./crossing";
import { ARCADE_HERO, routeFor } from "@shared/arcade";
import type { Sim } from "./sim";

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const arc = (x: number) => 4 * clamp(x) * (1 - clamp(x));

// Time is relative to contact. A negative time is the wind-up, zero is
// release, and the last part is recovery. A counter cancels the entire move.
export function signature(sim: Sim) {
  const a = sim.attack;
  if (sim.staggerMs || sim.over || (a.state === "rest" && !sim.throwMs)) return;
  const list = sim.boss.phases[sim.phase - 1].attacks;
  const attack = list[(a.index - Number(a.state === "rest")) % list.length];
  if (!attack) return;
  // A repeated throw has a shorter recovery. Advance to the next wind-up
  // only once the planted frame has held, even in the fast third round.
  const elapsed = 380 - sim.throwMs;
  const repeating = a.state === "attack" && a.fired > 0;
  const interval = a.nextMs + elapsed;
  const recovery = Math.min(350,interval * .42);
  // Let the second leap begin at ground level even when the gap between
  // stamps is shorter than a full follow-through and take-off.
  const t = a.state === "telegraph" ? -a.ms
    : a.state === "attack" && !a.fired ? -1
    : !repeating ? elapsed
    : elapsed < recovery ? 380 * elapsed / recovery
    : -Math.max(1, a.nextMs * Math.max(1, 430 / (interval - recovery)));

  // Pairs are the atlas frame and the side of its square in scene units.
  // Cropped poses have different extents. Keep the head and hips on model
  // while the glove, cape or legs move beyond the normal silhouette.
  const strike = (cel: [number,number], reach: number, lift: number) =>
    ({ pose: cel[0], size: cel[1], reach, lift, t });
  switch (attack.kind) {
    case "skip": {
      const swing = ease((t + 210) / 255) * (1 - ease((t - 145) / 235));
      return strike(t < -835 ? [18,110] : t < -690 ? [14,119] : t < -515 ? [19,124]
        : t < -260 ? [15,139] : t < -92 ? [16,133] : t < 0 ? [20,158]
        : t < 117 ? [17,187] : t < 227 ? [21,139] : [22,126],
        8 + 78 * swing, 29 * arc((t + 230) / 300));
    }
    case "stamp": {
      const rise = arc((t + 430) / 430);
      return strike(t < -846 ? [18,116] : t < -700 ? [14,107] : t < -548 ? [19,117]
        : t < -430 ? [15,135] : t < -152 ? [16,103] : t < 0 ? [20,113]
        : t < 131 ? [17,134] : t < 269 ? [21,118] : [22,121],
        25 + 51 * ease((t + 430) / 430) * (1-ease((t-100)/280)), 72 * rise);
    }
    case "gust": {
      const gust = ease((t + 510) / 650);
      return strike(t < -823 ? [18,121] : t < -695 ? [14,125] : t < -560 ? [19,128]
        : t < -384 ? [15,128] : t < -116 ? [16,115] : t < 0 ? [20,132]
        : t < 110 ? [17,153] : t < 215 ? [21,129] : [22,126],
        78 - 73 * gust, 44 * arc((t + 480) / 800));
    }
    case "orbit": {
      const dash = ease((t + 150) / 215) * (1 - ease((t - 80) / 265));
      return strike(t < -858 ? [18,120] : t < -703 ? [14,121] : t < -572 ? [19,123]
        : t < -380 ? [15,121] : t < -190 ? [16,120] : t < 0 ? [20,126]
        : t < 109 ? [17,144] : t < 221 ? [21,141] : [22,120],
        14 + 114 * dash, 9 * Math.sin(Math.PI * dash));
    }
    case "tide": {
      const jump = (t + 435) / 555;
      return strike(t < -815 ? [18,143] : t < -675 ? [14,145] : t < -463 ? [15,100]
        : t < -340 ? [19,116] : t < -145 ? [16,86] : t < 0 ? [20,135]
        : t < 134 ? [17,174] : t < 252 ? [21,128] : [22,109],
        5 + 94 * ease(jump), 95 * arc(jump));
    }
  }
}

// Carry the rider off the machine on a ballistic arc, then a smaller
// bounce. The defeated pose holds while the score is being tallied.
export function curtain(ms: number, perch: number, floor: number) {
  const u = clamp((ms-104)/550);
  const bounce = arc((ms-654)/223);
  return {
    pose: ms < 104 ? 2 : ms < 258 ? 25 : ms < 654 ? 26 : 27,
    foot: perch + (floor - perch)*u*u - 24*arc(u) - 15*bounce,
    dx: -96*ease(u) - 9*ease((ms-654)/220),
  };
}

// Only the simulation moves the opponent. Drawing the rider elsewhere would
// let a shot pass straight through a moving target without touching it.
export function moveRival(sim: Sim) {
  const { arena, hero, phase, t } = sim;
  const b = arena.boss;
  b.px = b.x;
  b.py = b.y;
  if (sim.crossing) return advanceCrossing(sim, sim.crossing);
  const ready = bracing(sim);
  const style = routeFor(sim.boss.bounty).frame;
  const wide = arena.width > 400;
  const home = homeMark(arena.width);
  const move = signature(sim);
  followTorso(sim, !!ready || move?.pose === 17 || move?.pose === 14);
  const rhythm = t / [465, 360, 750, 270, 595][style];
  let stride = (1 + Math.sin(rhythm)) / 2;
  if (style === 1) stride = ease((stride - .26) * 2);
  if (style === 3) stride = Math.round(stride * 3) / 3;
  const reach = ready ? 0 : move?.reach ?? [68, 78, 84, 93, 75][style] * stride;
  // On phones there is less ground to give up. No opponent can push a
  // stationary hunter into a hazard by walking through them.
  const advance = Math.max(hero.x + ARCADE_HERO.width + 26, home - reach * (wide ? 1 : .44));
  const limit = move ? [5, 4, 3, 12, 6][style] : [2, 3.5, 1.85, 4.5, 2.3][style];
  const active = ready || move || (sim.attack.state === "rest" && !sim.staggerMs && !sim.throwMs);
  // Take up speed over several ticks and brake before reversing. The
  // last few pixels stop at the hunter even during a full-speed rush.
  const acceleration = move ? limit * .48 : .62;
  const desired = active ? Math.max(-limit, Math.min(limit, (advance - b.x) * .42)) : 0;
  b.vx += Math.max(-acceleration, Math.min(acceleration, desired - b.vx));
  // Stop at the original mark. Even a dash into a retreating opponent
  // cannot carry the painted body or its collision box past the wing.
  b.x = Math.min(home, Math.max(hero.x + ARCADE_HERO.width + 26, b.x + b.vx));
  if (b.x === home && b.vx > 0) b.vx = 0;
  const dx = b.x - b.px;
  sim.footwork = (sim.footwork - dx + 48) % 48;
  sim.walking = Math.abs(dx) > .22 && !move;
  // A ground actor can jump freely. High machines heave less so the
  // rider's head stays clear of the health strip even during a throw.
  // The two wheeled chassis ride on the deck. In the final round a
  // driver's sprung seat takes the kick instead of lifting the wheels.
  const rolling = style < 2;
  const wave = phase === 2 ? 5 : 13;
  const ride = rolling ? (phase === 3 ? (wide ? 110 : 92) : 106)
    : 106 + wave * Math.sin(rhythm * .93) + (phase === 3 ? 5 : 0);
  const mounted = ride + (phase === 3 && rolling ? 0 : Math.min(5, (move?.lift ?? 0) * .1));
  // The rider springs up as the carriage rolls in and settles onto it.
  const boarding = 1 - sim.boardingMs / 410;
  const lift = phase === 1 ? move?.lift ?? 0
    : mounted * (1 - (1 - boarding)**3) + 10 * arc(boarding);
  const y = arena.ground - b.h - lift + (phase === 3 ? suspension(sim) : 0);
  b.y += Math.max(-9, Math.min(9, y - b.y));
}
