import { ARCADE_HERO, ARCADE_STEP_MS, routeFor } from "@shared/arcade";
import type { Piece } from "./stride";
import type { Sim } from "./sim";

// Rehearsed in fifteenths of a second against the five spoken calls.
// 0 closes the lips, 4 rounds them, 5 opens them, 6 is a full shout.
// Read the voice clock, so a delayed start cannot put the face ahead.
const lines = [
  "004455055605055554000450500",
  "0050550550" + "0664550045" + "6550450055",
  "0455654550" + "5054045055" + "4450550004" + "665450",
  "0465645500" + "4545044555" + "4556544555" + "0055540004" + "540",
  "0046545500" + "0544055005" + "4655000556" + "5545555000" + "4004005004" + "500",
];

export function callFace(world: number, seconds?: number) {
  if (seconds === undefined || seconds < 0) return 0;
  return Number(lines[world][Math.floor(seconds*15)] ?? 0);
}

// A second, lighter spring follows the shoulders. A hat leans back a
// beat after the blow, then dips forward as the upper body recovers.
export function balance() {
  return { body:0, prevBody:0, spin:0, head:0, prevHead:0, nod:0, flinch:0 };
}

export type Balance = ReturnType<typeof balance>;

export function absorbHit(sim: Sim, s: Balance) {
  const world = routeFor(sim.boss.bounty).frame;
  const dt = ARCADE_STEP_MS/1000;
  s.prevBody = s.body;
  s.prevHead = s.head;
  s.flinch = Math.max(0,s.flinch-ARCADE_STEP_MS);
  if (sim.events.includes("hit")) {
    const fresh = !s.flinch;
    // Heavier rivals give less under pressure. Successive hits reinforce
    // the motion without starting a new facial reaction on every tick.
    const push = [1.85,3.1,2.2,2.45,2.8][world];
    s.spin = Math.min(push,s.spin + push*(fresh ? 1 : .3));
    if (fresh) {
      s.flinch = 332;
      sim.events.push("brace");
    }
  }
  s.spin -= (315*s.body+19*s.spin)*dt;
  s.body += s.spin*dt;
  s.nod += (410*(s.body-s.head)-20*s.nod)*dt;
  s.head += s.nod*dt;
}

// Show intent before the written warning. The same look still reads if
// the player has sound off or the next move follows a counter.
export function expression(sim: Sim, s: Balance) {
  const world = routeFor(sim.boss.bounty).frame;
  const actions = sim.boss.phases[sim.phase-1].attacks;
  const next = actions[sim.attack.index % actions.length].kind;
  const low = next==="slide" || next==="wave" || next==="stamp" || next==="skip";
  const high = next==="swoop" || next==="rain" || next==="gust" || next==="tide";
  const hunter = sim.hero.y + ARCADE_HERO.height;
  const gaze = Math.max(-.11, Math.min(.12,(sim.arena.boss.y+58-hunter)*.0019));
  const prepare = Math.min(1,Math.max(0,(325-sim.attack.ms)/285));
  const lift = high ? .105 : low ? -.16 : -.035;
  const intro = sim.line ? 1700-sim.line.ms : Infinity;
  const call = intro < 545;
  const look = call ? .095*Math.sin(Math.PI*intro/545) : gaze+(lift-gaze)*prepare;
  const step = sim.stance;
  const planting = step && (step.brake>0 || step.pace < -1.15);
  const face = call ? intro<80 ? 1 : intro<148 ? 5 : intro<335 ? [6,7,3,6,3][world] : intro<435 ? 5 : 1
    : prepare>.35 ? low ? 8 : high ? 9 : 7
    : s.flinch>253 ? 10 : s.flinch>167 ? 11 : s.flinch>74 ? 7
    : (sim.t+world*220)%1870<82 ? 2 : gaze>.07 ? 9 : sim.phase===2 ? 8
    : planting ? 7 : step && step.pace>1.15 ? 1 : 0;
  const arms = call ? intro<100 ? 1 : intro<346 ? 3 : 2
    : s.flinch>200 || prepare>.64 ? 2 : s.flinch>88 || prepare>.15 || planting ? 1 : 0;
  return { face, arms, look, prepare, low };
}

// All five rivals make their signature move first. The preparation
// belongs to the last third of a second of rest, so it never shortens
// the warning or consumes the window for a card.
export function preparation(sim: Sim) {
  const list = sim.boss.phases[sim.phase-1].attacks;
  if (sim.attack.state !== "rest" || sim.attack.ms > 340 ||
      sim.attack.index % list.length !== 0 || sim.phase > 2) return;
  const world = routeFor(sim.boss.bounty).frame;
  const t = Math.min(1, 1-sim.attack.ms/340);
  // Slow bend, fast reach. Drop the knees for the pan and the stamp.
  const bend = t*t*(3-2*t);
  const dip = [9,18,8,10,-3][world]*bend;
  const turn = [-.075,-.082,-.11,-.075,.05][world]*bend;
  const i = t<.28 ? 0 : t<.51 ? 1 : t<.74 ? 2 : 3;
  return { dip, turn, frame:16+i, size:[201,212,193,213,209][world] };
}

// Both drawings use the same socket. Turn the shirt about its waistband
// and rotate the head independently around the moving collar.
export function actingParts(sim: Sim, s: Balance, hip: number, height: number,
                            turn: number, scale: number, alpha: number): Piece[] {
  const world = routeFor(sim.boss.bounty).frame;
  const { face, arms, look, prepare, low } = expression(sim,s);
  const body = s.prevBody+(s.body-s.prevBody)*alpha;
  const nod = s.prevHead+(s.head-s.prevHead)*alpha;
  const tilt = turn + body - .085 - (low ? .135 : .05)*prepare;
  const head = look + turn*.35 + nod*1.45;
  const shirt = [65,64,61,65,62][world];
  const chin = [45,48,47,53,47][world];
  const neckX = hip + shirt*Math.sin(tilt);
  const neckY = -height+9 - shirt*Math.cos(tilt);
  const piece = (frame: number,x: number,y: number,angle: number,size: number): Piece =>
    ({sheet:"acting",frame,x:x*scale,y:y*scale,angle,size:size*scale,far:false});
  // The belt is at row 248, the collar at 74 and the chin pivot at 260.
  return [
    piece(12+arms,hip+shirt*88/174*Math.sin(tilt), -height+9-shirt*88/174*Math.cos(tilt),tilt,320*shirt/174),
    piece(face,neckX+chin*100/232*Math.sin(head),neckY-chin*100/232*Math.cos(head),head,320*chin/232),
  ];
}
