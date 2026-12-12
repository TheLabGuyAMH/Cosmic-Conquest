import { ARCADE_EASY, ARCADE_HERO, ARCADE_STEP_MS, routeFor } from "@shared/arcade";
import type { Sim } from "./sim";

// The opponent's feet, vulnerable area and leading edge all follow one clock.
// Only the outward trip hurts. The vault back gives the player a free reply.
type Rebound = { star:{x:number; y:number}; start:number; x:number; height:number; speed:number; flight:number; travel:number };
export type Crossing = { age: number; travel: number; high: boolean; rebound?:Rebound };
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const spring = 165;
const stop = 518;
const touchdown = 132;
const settle = 306;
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

// All five perform the return under the hunter's gravity. A heavy
// cook gets a shorter hop than the diver. The narrower, taller stage
// trades some horizontal travel for a little more overhead clearance.
const launch = [617,637,641,610,656];
function timing(sim: Sim, c: Crossing) {
  const run = clamp((c.age - spring) / c.travel);
  const rest = c.age - spring - c.travel;
  const wide = sim.arena.width > 400;
  const world = routeFor(sim.boss.bounty).frame;
  const velocity = launch[world] + (wide ? 0 : 46);
  const flight = 2000*velocity/ARCADE_HERO.gravity;
  const leap = clamp((rest - stop) / flight);
  return { run, rest, leap, velocity, flight, world };
}

// The first drawing stretches the rival towards the target. The crouch
// then shows which lane to leave before the action cue appears.
export function crossingPose(sim: Sim) {
  const c = sim.crossing;
  if (!c) {
    const attack = bracing(sim);
    if (!attack) return;
    const t = attack.telegraphMs - sim.attack.ms;
    const index = t < 173 ? 31 : t < 538 ? 0 : t < 797 ? 1 : 2;
    return { frame:index === 31 ? index : index + (attack.kind === "swoop" ? 8 : 0) };
  }
  if (c.rebound) {
    const ms = c.age-c.rebound.start;
    const u = ms/c.rebound.flight;
    const grounded = ms-c.rebound.flight;
    const recover = ms-c.rebound.travel;
    // A diver has to fold at the waist before the boots can lead.
    // A sliding rival is already feet first. Both skid on their backs.
    const frame = u < 1
      ? c.high && u < .16 ? 32 : c.high && u < .31 ? 33
        : u < .48 ? 34 : u < .73 ? 35 : 36
      : grounded < 78 ? 37 : recover < 68 ? 38 : recover < 204 ? 39
        : recover < 275 ? 16 : recover < 338 ? 29 : recover < 404 ? 30 : 31;
    return { frame };
  }
  const { run, rest, leap, world, flight } = timing(sim,c);
  const high = c.high;
  let frame: number;
  if (c.age < spring) {
    frame = (high ? 8 : 0) + (c.age < 55 ? 2 : 3);
  } else if (rest < 0) {
    // Leave the hands out a little longer on the captain's glide and
    // the diver's swan dive. The others flail as they start to brake.
    const reach = [.22,.17,.34,.25,.39][world];
    frame = high ? run < reach ? 12 : run < .54 ? 13 : run < .85 ? 14 : 15
      : run < .14 ? 4 : run < reach+.16 ? 5 : run < .58 ? 6 : run < .83 ? 5 : 7;
  } else if (rest < stop) {
    frame = rest < touchdown && high ? 15 : rest < 65 ? 7
      : rest < 202 ? 16 : rest < 282 ? 17 : rest < 355 ? 18 : rest < 438 ? 19 : 20;
  } else if (leap < 1) {
    frame = leap < .108 ? 21 : leap < .234 ? 22 : leap < .332 ? 23 : leap < .446 ? 24
      : leap < .56 ? 25 : leap < .685 ? 26 : leap < .82 ? 27 : 28;
  } else {
    const landing = rest - stop - flight;
    frame = landing < 114 ? 29 : landing < 206 ? 30 : 31;
  }
  return { frame };
}

// Locate the chest relative to the contact point in these 40 drawings.
// The feet can swing forward during the slide without making the hunter
// aim at empty air behind the knees. Don't steer normal shots in flight.
const chest = [
  [9,110],[8,103],[4,73],[31,63],[34,62],[39,52],[33,62],[25,62],
  [-5,117],[-12,89],[-18,84],[-23,91],[-30,31],[-34,32],[-42,36],[-41,54],
  [-16,69],[1,83],[0,77],[14,80],[8,82],[13,105],[7,92],[14,87],
  [10,79],[0,73],[-12,73],[-12,78],[-6,92],[-4,79],[-17,87],[-6,108],
  [-24,48],[-8,68],[6,72],[22,84],[24,78],[7,65],[28,39],[13,76],
];
export function trackPass(sim: Sim) {
  const pose = crossingPose(sim);
  if (!pose) return false;
  const b = sim.arena.boss;
  const scale = sim.arena.width > 400 ? 1 : .74;
  const [x,y] = chest[pose.frame];
  b.lean += Math.max(-7,Math.min(7,x*scale-b.lean));
  b.focus += Math.max(-9,Math.min(9,y*scale-b.focus));
  return true;
}

// A star can be slapped once, between push-off and braking. It rides
// just ahead of the dangerous edge, giving a second jump a fair reach.
export function passStar(sim: Sim) {
  const edge = leadingEdge(sim);
  if (!edge) return;
  const scale = sim.arena.width > 400 ? 1 : .74;
  return { x:edge.x-23*scale, y:edge.y-(sim.crossing!.high ? 40 : 47)*scale, r:12 };
}

export function turnBack(sim: Sim) {
  const c = sim.crossing;
  const star = passStar(sim);
  if (!c || !star) return;
  const { boss:b, width, ground } = sim.arena;
  const height = ground - b.y - b.h;
  const speed = c.high ? 278 : 364;
  // Solve for the instant the falling body meets the road. Momentum
  // carries the rival along it until both shoes stop at the home mark.
  const g = ARCADE_HERO.gravity;
  const flight = 1000*(speed + Math.sqrt(speed**2 + 2*g*height))/g;
  const travel = Math.max(flight+148, (homeMark(width)-b.x)*2.5);
  c.rebound = { star, start:c.age, x:b.x, height, speed, flight, travel };
  sim.cue = null;
  sim.hitStopMs = 48;
}

function endPass(sim: Sim) {
  sim.crossing = undefined;
  sim.attack = { state:"rest", index: sim.attack.index+1, fired:0, ms:sim.boss.restMs, nextMs:0 };
  sim.cue = null;
}

function recoil(sim: Sim, ms: number, r: Rebound) {
  const { boss:b, width, ground } = sim.arena;
  const u = clamp(ms/r.travel);
  const t = ms/1000;
  b.x = r.x+(homeMark(width)-r.x)*u*(2-u);
  b.vx = b.x-b.px;
  b.y = ground - b.h - (ms >= r.flight ? 0 : r.height + t*(r.speed-.5*ARCADE_HERO.gravity*t));
  if (ms >= r.flight && ms-ARCADE_STEP_MS < r.flight) sim.events.push("flop");
  if (ms >= r.travel+480) endPass(sim);
  else trackPass(sim);
}

export function advanceCrossing(sim: Sim, c: Crossing) {
  const a = sim.arena;
  const b = a.boss;
  const home = homeMark(a.width);
  const turn = turnMark(a.width);
  c.age += ARCADE_STEP_MS;
  if (c.rebound) return recoil(sim,c.age-c.rebound.start,c.rebound);
  const { run, rest, leap, flight, velocity } = timing(sim,c);
  const rise = clamp(c.age/spring);
  // Outward acceleration, coast and braking. On return, accelerate on
  // the last planted step and arrest the residual travel on landing.
  const push = run < .16 ? run*run/.32 : run > .84 ? .84-(1-run)**2/.32 : run-.08;
  const load = 84;
  const stretch = Math.max(0,rest-stop+load);
  const landed = rest-stop-flight;
  const back = stretch < load ? stretch**2/(2*load)
    : landed < 0 ? load/2 + rest-stop
    : flight+load - Math.max(0,load-landed)**2/(2*load);
  b.x = home - (home-turn) * (push / .84 - back/(flight+load));
  const outbound = c.high ? rise*rise * (56+6*Math.sin(Math.PI*run))
    * (1-clamp(rest/touchdown)**2) : 9*4*rise*(1-rise);
  const seconds = leap*flight/1000;
  const lift = outbound + (leap === 1 ? 0 : seconds*(velocity - .5*ARCADE_HERO.gravity*seconds));
  b.y = a.ground - b.h - lift;
  b.vx = b.x-b.px;
  const passed = (t: number) => rest >= t && rest - ARCADE_STEP_MS < t;
  if (passed(0)) sim.cue = null;
  if (passed(c.high ? touchdown : -c.travel*.17)) sim.events.push(c.high ? "flop" : "skid");
  if (passed(stop)) sim.events.push("vault");
  if (passed(stop+flight)) sim.events.push("stomp");
  if (landed >= settle) endPass(sim);
  else trackPass(sim);
}

// A puff at the braking spot and another below the returning heel. Use
// the contact clock so a pause also freezes the dust and shadow.
export function passDust(sim: Sim) {
  if (!sim.crossing) return;
  const r = sim.crossing.rebound;
  if (r) {
    const t = (sim.crossing.age-r.start-r.flight)/280;
    if (t>=0 && t<1) return { t, x:sim.arena.boss.x+42, skid:false };
    return;
  }
  const { rest, flight } = timing(sim,sim.crossing);
  const land = rest - stop - flight;
  const age = land >= 0 ? land : rest - (sim.crossing.high ? touchdown : -sim.crossing.travel*.17);
  if (age < 0 || age >= 285) return;
  return { t:age/285, x:(land >= 0 ? homeMark : turnMark)(sim.arena.width)+42, skid:land < 0 && !sim.crossing.high };
}

// Grace at takeoff and no lingering contact after the attacker brakes.
// Stay inside the leading boot rather than testing a large transparent square.
export function leadingEdge(sim: Sim) {
  const c = sim.crossing;
  if (!c || c.rebound || c.age < spring) return;
  // The boot loses its sting once it skids to a stop. A slow slide must
  // leave time to land, including on the narrower portrait stage.
  if (c.age >= spring + c.travel*activeFraction(c.high)) return;
  const b = sim.arena.boss;
  const wide = sim.arena.width > 400;
  const ahead = c.high ? (wide ? 61 : 45) : (wide ? 73 : 53);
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
  const toe = a.width > 400 ? 13 : 9;
  return h.x+ARCADE_HERO.width-3 > edge.x-toe && h.x+3 < back &&
    head < base && feet-h.clearance-3 > base-height;
}

export function aimSide(sim: Sim) {
  return sim.crossing && sim.arena.boss.x + 42 < sim.hero.x + ARCADE_HERO.width/2 ? -1 : 1;
}
