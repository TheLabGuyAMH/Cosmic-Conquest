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
  const t = a.state === "telegraph" ? -a.ms
    : a.state === "attack" && (!a.fired || sim.throwMs < 202) ? -a.nextMs
    : 380 - sim.throwMs;
  // Sizes match the silhouettes on frames 14–17 of each protected sheet.
  // The feet, moving target, and launch point share this travel.
  const strike = (pose: number, size: number, reach: number, lift: number) =>
    ({ pose: 14 + pose, size, reach, lift, t });
  switch (attack.kind) {
    case "skip": { // Scoop, rock back, then snap the hot pan forward.
      const u = ease((t + 210) / 255);
      const swing = u * (1 - ease((t - 145) / 235));
      return strike(t < -565 ? 0 : t < -190 ? 1 : t < 0 ? 2 : 3,
        t < -565 ? 119 : t < -190 ? 139 : t < 0 ? 133 : 187,
        8 + 78 * swing, 29 * arc((t + 230) / 300));
    }
    case "stamp": { // A jump with a sharp landing on the stamp beat.
      const rise = arc((t + 430) / 430);
      return strike(t < -690 ? 0 : t < -430 ? 1 : t < 0 ? 2 : 3,
        t < -690 ? 107 : t < -430 ? 135 : t < 0 ? 103 : 134,
        25 + 51 * ease((t + 430) / 430), 72 * rise);
    }
    case "gust": { // The cape catches the wind and the rider drifts back.
      const gust = ease((t + 510) / 650);
      return strike(t < -650 ? 0 : t < -330 ? 1 : t < 0 ? 2 : 3,
        t < -650 ? 125 : t < -330 ? 128 : t < 0 ? 115 : 153,
        78 - 73 * gust, 44 * arc((t + 480) / 800));
    }
    case "orbit": { // Wind the watch, sprint, rewind along the same line.
      const dash = ease((t + 150) / 215) * (1 - ease((t - 80) / 265));
      return strike(t < -680 ? 0 : t < -375 ? 1 : t < -150 || t > 295 ? 2 : 3,
        t < -375 ? 121 : t < -150 || t > 295 ? 120 : 144,
        14 + 114 * dash, 9 * Math.sin(Math.PI * dash));
    }
    case "tide": { // A tucked somersault unrolls into a dive.
      const jump = (t + 435) / 555;
      return strike(t < -685 ? 0 : t < -435 || t > 125 ? 1 : t < -133 ? 2 : 3,
        t < -685 ? 145 : t < -435 || t > 125 ? 100 : t < -133 ? 86 : 174,
        5 + 94 * ease(jump), 95 * arc(jump));
    }
  }
}

// Only the simulation moves the opponent. Drawing the rider elsewhere would
// let a shot pass straight through a moving target without touching it.
export function moveRival(sim: Sim) {
  const { arena, hero, phase, t } = sim;
  const b = arena.boss;
  b.px = b.x;
  b.py = b.y;
  const style = routeFor(sim.boss.bounty).frame;
  const wide = arena.width > 400;
  const home = arena.width - (wide ? 158 : 125);
  const move = signature(sim);
  const rhythm = t / [465, 360, 750, 270, 595][style];
  let stride = (1 + Math.sin(rhythm)) / 2;
  if (style === 1) stride = ease((stride - .26) * 2);
  if (style === 3) stride = Math.round(stride * 3) / 3;
  const reach = move?.reach ?? [68, 78, 84, 93, 75][style] * stride;
  // On phones there is less ground to give up. No opponent can push a
  // stationary hunter into a hazard by walking through them.
  const advance = Math.max(hero.x + ARCADE_HERO.width + 26, home - reach * (wide ? 1 : .44));
  const limit = move ? [5, 4, 3, 12, 6][style] : [2, 3.5, 1.85, 4.5, 2.3][style];
  const active = move || (sim.attack.state === "rest" && !sim.staggerMs && !sim.throwMs);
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
  const wave = phase === 2 ? 5 : 13;
  const ride = 106 + wave * Math.sin(rhythm * .93) + (phase === 3 ? 5 : 0);
  const mounted = ride + Math.min(5, (move?.lift ?? 0) * .1);
  // The rider springs up as the carriage rolls in and settles onto it.
  const boarding = 1 - sim.boardingMs / 410;
  const lift = phase === 1 ? move?.lift ?? 0
    : mounted * (1 - (1 - boarding)**3) + 10 * arc(boarding);
  const y = arena.ground - b.h - lift;
  b.y += Math.max(-9, Math.min(9, y - b.y));
}
