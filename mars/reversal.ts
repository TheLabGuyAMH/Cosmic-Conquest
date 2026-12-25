import type { Sim, Projectile, DuelTerrain } from "../client/src/arcade/sim";
import { above, type Lift } from "../client/src/arcade/movement";
import { ARCADE_HERO } from "../shared/arcade";
import { aimX, aimY } from "../client/src/arcade/gesture";

export const effects = [
  {
    title: "Kitchen revolt",
    tip: "Duck to reload the kitchen cannons.",
    rest: 1350,
    lifetime: 6400,
    hit: 34,
  },
  {
    title: "Flash flood",
    tip: "Ride the mailbags. Water sweeps low shots.",
    rest: 1900,
    lifetime: 7500,
    hit: 90,
  },
  {
    title: "Clear skies",
    tip: "Jump to the secret runway for triple fire.",
    rest: 1200,
    lifetime: 8100,
    hit: 76,
  },
  {
    title: "Time in reverse",
    tip: "Gears fly back. The lifts hold still.",
    rest: 2250,
    lifetime: 5400,
    hit: 63,
  },
  { title: "Weightless", tip: "Hold Jump to float. Down dives.", rest: 1550, lifetime: 7800, hit: 93 },
] as const;
type Point = { x: number; y: number };
export const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v));
const blend = (a: number, b: number, u: number) => a + (b - a) * u;

// Follow actual trajectories, including the wobble of the two orbiting gears.
// Keep only live projectiles and the most recent 1.5 s of their paths.
export class Trails {
  paths = new Map<Projectile, Point[]>();
  record(s: Sim) {
    for (const key of this.paths.keys()) if (!s.projectiles.includes(key)) this.paths.delete(key);
    for (const p of s.projectiles) {
      if (p.w || (p.age ?? 0) < 0) continue;
      const path = this.paths.get(p) ?? [];
      path.push({ x: p.x, y: p.y });
      if (path.length > 90) path.shift();
      this.paths.set(p, path);
    }
  }
}

// A trap never scores the last point and cannot skip the next round.
function strike(s: Sim, power: number) {
  const floor = Math.max(1, Math.ceil(s.bossMaxHp * (s.boss.phases[s.phase]?.at ?? 0)));
  const damage = Math.max(0, Math.min(power, s.bossHp - floor));
  if (damage) {
    s.bossHp -= damage;
    s.impact = { x: aimX(s), y: aimY(s) };
    s.bossFlashMs = 60;
    s.events.push("hit");
  }
  return damage;
}
export function kitchen(w: number, g: number, nozzle: number) {
  return nozzle === 0
    ? { x: 46, y: g - 63 }
    : nozzle === 1
      ? { x: w * 0.38, y: g - 154 }
      : { x: w * 0.46, y: g - 57 };
}
export interface ReturnFlight extends Point {
  path: Point[];
  start: number;
  duration: number;
  sprite: number;
  power: number;
  origin: Point;
}
export class Reversal implements DuelTerrain {
  readonly effect;
  readonly phase;

  private readonly echo = new Trails();
  private readonly locked: Lift[];
  readonly flights: ReturnFlight[] = [];
  readonly platforms: Lift[] = [];
  readonly flashes: (Point & { at: number })[] = [];
  private reload = 0;
  private shots = 0;

  private cooled = false;
  get reloadFraction() {
    return clamp(this.reload / 1060);
  }
  private nextPearl = 0;
  bonus = false;
  damage = 0;
  age = 0;
  constructor(
    readonly world: number,
    s: Sim,
    trails?: Trails,
  ) {
    this.phase = s.phase;
    this.effect = effects[world];
    this.locked = s.ledges.map(({ x, y, w }) => ({ x, y, w }));
    this.damage = strike(s, this.effect.hit);
    const g = s.arena.ground;
    if (world === 1 || world === 2) {
      const count = world === 1 ? this.phase + 1 : 2;
      const span = this.span(s);
      for (let i = 0; i < count; i++) {
        const w = Math.min(world === 1 ? 80 : 96, span / count - 4);
        const x = 14 + (span * (i + 0.5)) / count - w / 2;
        this.platforms.push({ x, y: g, w });
      }
    }
    if (world === 3) {
      for (const p of s.projectiles) {
        const path = trails?.paths.get(p);
        if (!path?.length) continue;
        this.launch(
          p,
          Math.min(1150, 370 + path.length * 10),
          this.flights.length < 2 ? 20 : 6,
          18 + (this.flights.length % 6),
          [...path].reverse(),
        );
      }
    }
    if (world === 0) this.serve(s);
    if (world === 4) this.pearl(s);
    s.events.push("accent");
  }
  private span(s: Sim) {
    return s.arena.width - (s.arena.width > 400 ? 158 : 125) - 32;
  }
  get left() {
    return this.effect.lifetime - this.age;
  }
  get intensity() {
    return Math.min(smooth(this.age / 580), smooth(this.left / 810));
  }
  get gravityScale() {
    return this.world === 4 ? 1 - 0.47 * this.intensity : 1;
  }
  private launch(p: Point, duration: number, power: number, sprite: number, path: Point[] = []) {
    const origin = { x: p.x, y: p.y };
    this.flights.push({ ...origin, origin, start: this.age, duration, power, sprite, path });
  }
  private serve(s: Sim) {
    const nozzle = this.shots % this.phase;
    const origin = kitchen(s.arena.width, s.arena.ground, nozzle);
    this.launch(origin, 780, 16, this.shots % 6);
    this.shots++;
    this.reload = 1060;
    s.events.push("machine");
  }
  private pearl(s: Sim) {
    this.launch({ x: s.hero.x + 11, y: s.arena.ground - 7 }, 820, 7, 24 + (this.shots++ % 6));
    this.nextPearl = this.age + 1200;
    s.events.push("plunge");
  }
  // Called between positioning the normal lifts and resolving the hunter’s
  // landing. Preserve lift identity so a rising platform carries planted feet.
  arrange(s: Sim) {
    const g = s.arena.ground,
      t = this.age;
    const base = s.phase - 1;
    if (this.world === 3) {
      for (const [i, stop] of this.locked.entries()) {
        const l = s.ledges[i];
        if (!l) continue;
        const thaw = smooth(1 - this.left / 900);
        l.x = blend(stop.x, l.x, thaw);
        l.y = blend(stop.y, l.y, thaw);
        l.spring = undefined;
      }
    }
    for (const [i, l] of this.platforms.entries()) {
      const pack = this.world === 1;
      const span = this.span(s);
      const home = 14 + (span * (i + 0.5)) / this.platforms.length - l.w / 2;
      l.x = home + (pack ? Math.sin(t / 670 + i * 1.4) * 10 : 0);
      const rise = pack ? 42 + 7 * this.phase + Math.sin(t / 335 + i * 1.7) * 6 : 81 + i * 41;
      l.y = g - this.intensity * rise;
      s.ledges[base + i] = l;
    }
  }
  finish(s: Sim) {
    s.ledges = s.ledges.filter((l) => !this.platforms.includes(l));
  }
  // A single clock drives the visible waterline and its collision surface.
  depth(x: number) {
    return this.intensity * (36 + 7 * this.phase + Math.sin(this.age / 335 + x / 48) * 5);
  }
  fireMultiplier(s: Sim) {
    const h = s.hero;
    return this.world === 2 &&
      h.grounded &&
      this.platforms.some((l) => above(h.x, l) && Math.abs(h.y + ARCADE_HERO.height - l.y) < 0.01)
      ? 3
      : 1;
  }
  forecast(s: Sim) {
    if (this.world !== 2 || this.age < 1250) return;
    const sequence = s.boss.phases[s.phase - 1].attacks;
    const index = s.attack.index + Number(s.attack.state !== "rest");
    return sequence[index % sequence.length].cue;
  }
  // The tide and clock affect the hazard before contact is resolved, even
  // when a low shot and the player's boot reach the same spot in one tick.
  intercept(s: Sim) {
    const g = s.arena.ground;
    if (this.world === 1) {
      s.projectiles = s.projectiles.filter((p) => {
        if (p.pink || (p.age ?? 0) < 0 || p.y + (p.h ?? p.r) < g - this.depth(p.x)) return true;
        this.flashes.push({ x: p.x, y: p.y, at: this.age });
        s.events.push("splat");
        return false;
      });
    }
    if (this.world === 3 && this.left > 950) {
      // A second wave enters the stopped clock. Turn the incoming shots
      // at the dial instead of inventing new bullets with mirrored speeds.
      this.echo.record(s);
      s.projectiles = s.projectiles.filter((p) => {
        const path = this.echo.paths.get(p);
        if (!path || p.pink || path.length < 22) return true;
        this.launch(p, 830, 5, 18 + (this.flights.length % 6), [...path].reverse());
        s.events.push("lock");
        return false;
      });
    }
  }
  advance(s: Sim, ms: number, down: boolean) {
    this.age += ms;
    if (this.left <= 0 || s.phase !== this.phase || s.over) {
      this.finish(s);
      return false;
    }
    const h = s.hero;
    if (this.world === 0) {
      this.reload -= ms;
      const crouch = down && h.grounded;
      if (!crouch) this.cooled = false;
      if (crouch && !this.cooled && this.reload < 630) {
        this.reload = 0;
        this.cooled = true;
      }
      if (this.reload <= 0 && this.left > 800 && this.shots < 4 + this.phase) this.serve(s);
    }
    this.bonus = this.fireMultiplier(s) > 1;
    if (this.world === 4 && this.age >= this.nextPearl && this.left > 840 && s.events.includes("jump"))
      this.pearl(s);
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      const u = clamp((this.age - f.start) / f.duration);
      const path = f.path;
      if (path.length && u < 0.73) {
        const p = path[Math.floor((u / 0.73) * (path.length - 1))];
        f.x = p.x;
        f.y = p.y;
      } else {
        const from = path.at(-1) ?? f.origin,
          v = path.length ? (u - 0.73) / 0.27 : u;
        f.x = blend(from.x, aimX(s), v);
        f.y =
          blend(from.y, aimY(s), v) -
          4 * v * (1 - v) * (path.length ? 12 : this.world === 4 ? 126 : 68 + (i % 2) * 44);
      }
      if (this.world === 0) {
        s.projectiles = s.projectiles.filter((p) => {
          if (p.pink || p.w || (p.age ?? 0) < 0 || Math.hypot(f.x - p.x, f.y - p.y) > p.r + 16) return true;
          this.flashes.push({ x: p.x, y: p.y, at: this.age });
          s.events.push("pop");
          return false;
        });
      }
      if (u >= 1) {
        this.damage += strike(s, f.power);
        this.flashes.push({ x: f.x, y: f.y, at: this.age });
        s.events.push("pop");
        this.flights.splice(i, 1);
      }
    }
    while (this.flashes[0] && this.age - this.flashes[0].at >= 340) this.flashes.shift();
    return true;
  }
}
