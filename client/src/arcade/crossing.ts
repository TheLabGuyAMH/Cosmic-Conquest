import { ARCADE_EASY, ARCADE_HERO, ARCADE_STEP_MS } from "@shared/arcade";
import type { Sim } from "./sim";

// The opponent's feet, vulnerable area and leading edge all follow one clock.
// Only the outward trip hurts. The vault back gives the player a free reply.
export type Crossing = { age: number; travel: number; high: boolean };
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const spring = 165;
const stop = 346;
const vault = 744;
const settle = 244;
export const homeMark = (width: number) => width - (width > 400 ? 158 : 125);

export function bracing(sim: Sim) {
  if (sim.act !== 2 || sim.phase !== 1 || sim.attack.state !== "telegraph") return;
  const actions = sim.boss.phases[0].attacks;
  const action = actions[sim.attack.index % actions.length];
  if (action.kind === "swoop" || action.kind === "slide") return action;
}

// Name the move first. Wait to ask for a response until
// a player can react and still have their jump peak over the passing
// body. Invert the coast section of the same path used below. Near the
// wall contact ends as the leading boot brakes, before the hip arrives.
function turnMark(width: number) { return width > 400 ? 60 : 37; }
const travelTime = (speed: number) => 434000 / speed;
const activeFraction = (high: boolean) => high ? 1 : .91;

export function crossingCue(sim: Sim) {
  if (!sim.cue) return null;
  const attack = bracing(sim);
  const c = sim.crossing;
  const pass = c ?? (attack && {
    high:attack.kind === "swoop", age:-sim.attack.ms,
    travel:travelTime(attack.speed*(sim.mode==="easy" ? ARCADE_EASY.bulletSpeed : 1)),
  });
  if (!pass) return sim.cue;
  const { high, age, travel } = pass;
  if (age >= spring+travel*activeFraction(high)) return null;
  const home = homeMark(sim.arena.width);
  const lane = home+42-(high ? 0 : 30) - (sim.hero.x+ARCADE_HERO.width/2);
  const midpoint = spring + travel*Math.min(high ? .90 : .78,.08+.84*lane/(home-turnMark(sim.arena.width)));
  const lead = 175 + 1000*ARCADE_HERO.jumpVelocity/ARCADE_HERO.gravity;
  if (age < midpoint-lead) return sim.cue.split("!")[0]+"!";
  return high ? "Duck!" : "Jump!";
}

export function cross(sim: Sim, high: boolean, speed: number) {
  // Travel takes the same number of ticks on an upright phone.
  sim.crossing = { high, age: 0, travel: travelTime(speed) };
  sim.events.push(high ? "swoop" : "slide");
}

function progress(c: Crossing) {
  const run = clamp((c.age - spring) / c.travel);
  const rest = c.age - spring - c.travel;
  const leap = clamp((rest - stop) / vault);
  return { run, rest, leap };
}

export function advanceCrossing(sim: Sim, c: Crossing) {
  const a = sim.arena;
  const b = a.boss;
  const home = homeMark(a.width);
  const turn = turnMark(a.width);
  c.age += ARCADE_STEP_MS;
  const { run, rest, leap } = progress(c);
  const rise = clamp(c.age/spring);
  // Quick push-off, coast and brake. The return is a ballistic leap.
  const push = run < .16 ? run*run/.32 : run > .84 ? .84-(1-run)**2/.32 : run-.08;
  b.x = home - (home-turn) * (push / .84 - leap);
  const outbound = c.high ? (1-(1-rise)**2) * (56+6*Math.sin(Math.PI*run))
    * (1-clamp(rest/136)**2) : 14*4*rise*(1-rise);
  const lift = outbound + (a.width>400 ? 135 : 150)*4*leap*(1-leap);
  b.y = a.ground - b.h - lift;
  b.vx = b.x-b.px;
  const passed = (t: number) => rest >= t && rest - ARCADE_STEP_MS < t;
  if (passed(0)) sim.cue = null;
  if (passed(0) || passed(stop+vault)) sim.events.push("land");
  if (passed(stop)) sim.events.push("jump");
  if (rest >= stop + vault + settle) {
    sim.crossing = undefined;
    sim.attack = { state:"rest", index: sim.attack.index+1, fired:0, ms: sim.boss.restMs, nextMs:0 };
    sim.cue = null;
  }
}

// Grace at takeoff and no lingering contact after the attacker brakes.
// Stay inside the leading boot rather than testing a large transparent square.
export function leadingEdge(sim: Sim) {
  const c = sim.crossing;
  if (!c || c.age < spring) return;
  // The boot loses its sting once it skids to a stop. A slow slide must
  // leave time to land, including on the narrower portrait stage.
  if (c.age >= spring + c.travel*activeFraction(c.high)) return;
  const b = sim.arena.boss;
  const wide = sim.arena.width > 400;
  const ahead = c.high ? (wide ? 38 : 30) : (wide ? 61 : 47);
  return { x:b.x+42-ahead, y:b.y+b.h-(c.high ? 5 : 18) };
}

// Projectiles test the small central hurt box. A passing body has to clear
// the drawn shoulders too. Ducking lowers them as the hunter bends down.
export function struckByRival(sim: Sim) {
  const edge = leadingEdge(sim);
  if (!edge) return false;
  const { arena: a, hero: h } = sim;
  const feet = h.y + ARCADE_HERO.height;
  const head = feet - 69 + 25*clamp(h.duckMs/90);
  const back = a.boss.x + 42 + (sim.crossing!.high ? 23 : 4);
  const base = a.boss.y + a.boss.h;
  const height = sim.crossing!.high ? 94 : 54;
  return h.x+ARCADE_HERO.width-3 > edge.x-13 && h.x+3 < back &&
    head < base && feet-h.clearance-3 > base-height;
}

export function crossingPose(sim: Sim) {
  const c = sim.crossing;
  if (!c) {
    if (bracing(sim)) return { frame: sim.attack.ms < 420 ? 1 : 0, flip:false };
    return;
  }
  const { run, rest, leap } = progress(c);
  const flip = rest >= 136 && leap < .88;
  let frame: number;
  if (c.age < spring) frame = c.age < 40 ? 1 : c.age < 111 ? 2 : c.high ? 11 : 8;
  else if (rest < 0) {
    if (c.high) frame = run < .17 || run > .86 ? 6 : 10;
    else frame = run < .16 || run > .81 ? 3 : 9;
  } else if (rest < 136) frame = c.high ? 7 : 8;
  else if (rest < stop) frame = 1;
  else if (leap < .18) frame = 4;
  else if (leap < .31) frame = 11;
  else if (leap < .68) frame = 5;
  else if (leap < .85) frame = 11;
  else if (leap < 1) frame = 6;
  else frame = rest < stop+vault+134 ? 7 : 0;
  return { frame, flip };
}

export function aimSide(sim: Sim) {
  return sim.crossing && sim.arena.boss.x + 42 < sim.hero.x + ARCADE_HERO.width/2 ? -1 : 1;
}
