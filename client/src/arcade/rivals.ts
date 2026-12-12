import { followTorso } from "./gesture";
import { suspension } from "./cockpit";
import { advanceCrossing, bracing, homeMark, trackPass } from "./crossing";
import { ARCADE_HERO, ARCADE_STEP_MS, routeFor } from "@shared/arcade";
import type { Sim } from "./sim";

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const arc = (x: number) => 4 * clamp(x) * (1 - clamp(x));

// First millisecond of each drawing relative to release. Fast sweeps
// use short exposures, while the load and the impact have time to read.
const beats = [
  [-1000,-852,-719,-625,-517,-417,-277,-173,-78,0,61,115,164,212,275,331],
  [-1000,-860,-730,-628,-511,-422,-345,-260,-102,0,74,136,189,244,296,344],
  [-1000,-875,-759,-645,-520,-408,-271,-154,-80,0,72,127,184,231,283,337],
  [-1000,-842,-704,-582,-471,-388,-299,-200,-81,0,59,117,172,231,283,339],
  [-1000,-871,-755,-620,-562,-486,-407,-314,-230,-156,-88,0,99,178,259,327],
];
// Rib position relative to the belt line and the floor in the 320px
// drawings. The diver rotates around her centre of mass in mid-air.
// Her toes rise by 120 source pixels as she levels off.
const chest = [
  [[-20,148],[-9,156],[-13,150],[-27,121],[-29,136],[-20,148],[-16,153],[-31,141],[-22,157],[-7,141],[18,146],[2,149],[-22,157],[2,168],[-14,161],[-5,167]],
  [[4,154],[4,152],[-13,129],[-5,102],[2,110],[4,156],[0,146],[-2,116],[14,148],[-14,112],[-9,101],[7,142],[-7,165],[0,171],[-4,162],[0,171]],
  [[0,160],[2,161],[-7,158],[-18,159],[-7,159],[-18,160],[-14,161],[13,171],[-4,154],[7,150],[-4,147],[5,149],[-2,156],[-11,166],[-5,163],[-2,172]],
  [[2,145],[-4,146],[-2,145],[7,146],[-7,120],[4,124],[-7,124],[-14,120],[-20,123],[-11,102],[-9,98],[-16,104],[-9,128],[-25,108],[-9,128],[0,139]],
  [[-4,164],[-11,144],[0,144],[-22,135],[-29,125],[-27,123],[-24,134],[0,114],[-25,146],[-34,23],[-27,158],[-22,119],[-29,141],[-14,144],[-4,164],[-7,170]],
];
function flourishScale(sim: Sim) {
  return sim.phase === 1 ? (sim.arena.width > 400 ? .77 : .57) :
    (sim.arena.width > 400 ? .51 : .55);
}

// Palm or pan centre on the release drawing. The stamp falls
// from above and the diver sends a spout up from below the stage.
export function flourishOrigin(sim: Sim, kind: string) {
  if (sim.phase === 3) return;
  const grip = kind === "skip" ? [-131,142] : kind === "orbit" ? [-119,146]
    : kind === "gust" ? [-119,174] : undefined;
  if (!grip) return;
  const scale = flourishScale(sim);
  const b = sim.arena.boss;
  return {x:b.x+42+scale*grip[0], y:b.y+b.h-scale*grip[1]};
}

// Time is relative to contact. A negative time is the wind-up, zero is
// release, and the last part is recovery. A counter cancels the entire move.
export function signature(sim: Sim, ahead = 0) {
  const a = sim.attack;
  if (sim.staggerMs || sim.over || (a.state === "rest" && !sim.throwMs)) return;
  const list = sim.boss.phases[sim.phase - 1].attacks;
  const attack = list[(a.index - Number(a.state === "rest")) % list.length];
  if (!attack) return;
  if (!("intervalMs" in attack) ||
      !(attack.kind === "skip" || attack.kind === "stamp" || attack.kind === "gust" ||
        attack.kind === "orbit" || attack.kind === "tide")) return;
  const world = routeFor(sim.boss.bounty).frame;
  // A repeat goes from the impact through recovery and straight back
  // to the loaded pose. Measure it from the next release, even after
  // the 380 ms throw timer has expired.
  const repeat = a.state === "attack" && a.fired > 0;
  const interval = attack.intervalMs;
  const windup = Math.min(interval * .64, 495);
  const next = Math.max(0,a.nextMs-ahead);
  const t = a.state === "telegraph" ? -Math.max(.01,a.ms-ahead) * 1000 / attack.telegraphMs
    : a.state === "attack" && !a.fired ? (ahead ? 0 : -1)
    : !repeat ? 380 - sim.throwMs
    : !next || sim.throwMs === 380 ? 0
    : next > windup ? 380 * (interval - next) / (interval - windup)
    : -495 * next / windup;
  let pose = 15;
  while (pose > 0 && t < beats[world][pose]) pose--;
  const scale = flourishScale(sim);
  const [dx,dy] = chest[world][pose];
  const tuck = world === 4 && pose === 9 ? 120 : 0;
  const belt = world === 0 && pose === 9 ? 9 : world === 2 && pose === 10 ? 6 : 0;
  // Advance from the planted foot only during the push, then stay
  // where the landing took us. The second stride has less room.
  const prior = a.state === "rest" ? attack.count-1 : a.fired - Number(repeat && t >= 0 && next > 0);
  const push = (start: number, end: number) =>
    (prior ? 1 : 0) + (prior ? .42 : 1) * ease((t-start)/(end-start));
  // Stay inside the vertical travel budget on the shorter return
  // jump. Never carry any of that flight into the contact drawing.
  const jump = (ms: number, height: number) => {
    const duration = ms * (repeat ? windup / 495 : 1);
    return Math.min(height, duration * .16) * Math.sin(Math.PI * clamp(-t/ms));
  };
  let reach: number, lift = 0;
  switch (attack.kind) {
    case "skip":
      reach = 51 * push(-388,-77);
      break;
    case "stamp":
      reach = 54 * push(-405,0);
      lift = jump(405,64);
      break;
    case "gust":
      reach = -42 * push(-395,-45);
      break;
    case "orbit":
      reach = 87 * push(-182,83);
      lift = 11 * arc((t+182)/265);
      break;
    case "tide":
      reach = 76 * push(-419,0);
      lift = jump(419,67);
      break;
  }
  return { pose, t, reach, lift, scale, belt, tuck, lean:dx*scale, height:(dy+tuck)*scale };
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
  // duel() advances the attack clock after movement. Project the
  // next pose here so the impact, aim and ink share a single tick.
  const move = signature(sim, ARCADE_STEP_MS);
  if (!trackPass(sim)) followTorso(sim, phase < 3 ? move : undefined);
  if (move && phase === 1) b.plantX ??= b.x;
  else b.plantX = undefined;
  const rhythm = t / [465, 360, 750, 270, 595][style];
  let stride = (1 + Math.sin(rhythm)) / 2;
  if (style === 1) stride = ease((stride - .26) * 2);
  if (style === 3) stride = Math.round(stride * 3) / 3;
  const reach = ready ? 0 : move?.reach ?? [68, 78, 84, 93, 75][style] * stride;
  // On phones there is less ground to give up. No opponent can push a
  // stationary hunter into a hazard by walking through them.
  const advance = Math.max(hero.x + ARCADE_HERO.width + 26, Math.min(home, (b.plantX ?? home) - reach * (wide ? 1 : .44)));
  const limit = move ? [5, 5, 4, 12, 7][style] : [2, 3.5, 1.85, 4.5, 2.3][style];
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
  return phase < 3 && !!move?.tuck;
}
