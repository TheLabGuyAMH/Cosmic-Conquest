import { crouch, palm, pivot } from "./gloves";
import { sight } from "./sight";
import { RECOIL_MS } from "./movement";
import { dashPose, recoilPose } from "./rush";
import { absorb, inFlight } from "./acrobat";
import { runningPose, scaleOf, standingPose } from "./stride";
import { ARCADE_HERO } from "@shared/arcade";
import type { Sim } from "./sim";

// Score and inputs freeze at the bell. Continue the hunter’s trajectory on
// the display clock. A raised lift clears the stage beneath the falling boots.
export function finishMotion(sim: Sim, ms: number) {
  const { hero: h, arena: a } = sim;
  const { height, width, gravity } = ARCADE_HERO;
  const start = h.y + height;
  const lost = sim.over === "lost";
  const speed = lost ? -182 : Math.max(-210, h.vy);
  const impact = Math.sqrt(speed*speed + 2*gravity*Math.max(0,a.ground-start));
  const air = !lost && start >= a.ground ? 0 : (impact-speed) / gravity;
  const t = Math.min(air, ms / 1000);
  const contact = ms - air*1000;
  const feet = contact >= 0 ? a.ground : start + speed*t + .5*gravity*t*t;
  const vx = lost ? (h.vx > 0 ? 94 : -94) : Math.max(-165,Math.min(165,h.vx+h.liftDrift));
  // Coast through the airborne part, then brake on the deck. The
  // settling distance is the integral of speed over the 90 ms skid.
  const skid = Math.max(0,Math.min(1,contact/90));
  const dx = vx*(t + .045*skid*(2-skid));
  const x = Math.max(46,Math.min(a.width-48,h.x+width/2+dx));
  return { x,feet,contact,vy:speed+gravity*t,elapsed:ms,air:air*1000,impact };
}

// Timings after first contact. A high landing takes longer to absorb.
// The hat stays in the hand through the bow. A second small bounce is
// drawn into the seated fall, followed by a push back up onto one knee.
const salute = [0,52,126,185,241,335,403,466,552,625,777,852,952];
const setback = [0,55,114,194,276,357,448,530,601,682,776,874];

function tempo(f: ReturnType<typeof finishMotion>) {
  // Preserve at least 160 ms of stillness before the end card, even
  // after a high launch and the extra 70 ms visor freeze.
  return Math.min(.88+.12*Math.min(1,f.impact/660),(1370-f.air)/salute[salute.length-1]);
}
export function finishPose(sim: Sim, f: ReturnType<typeof finishMotion>) {
  const lost = sim.over === "lost";
  // The hat-to-sole height on the upright cels is 229–232 of 256
  // pixels. Match the 84-unit armed stance, not the full image box.
  const size = 94*scaleOf(sim);
  const weight = Math.min(1,f.impact/660);
  const clock = f.contact/tempo(f);
  let frame: number;
  if (clock<0) {
    const u = f.elapsed / f.air;
    frame = lost ? u<.19 ? 0 : u<.4 ? 1 : u<.73 ? 2 : 3
      : u<.34 ? 0 : u<.71 ? 1 : 2;
  } else {
    const beats = lost ? setback : salute;
    let i = beats.length-1;
    while (i>0 && clock<beats[i]) i--;
    frame = (lost ? 4 : 3)+i;
    if (!lost && frame===4 && weight<.34) frame=5;
  }
  const bounce = lost && frame===6 ? 4.5*weight*Math.sin((clock-114)*Math.PI/80) : 0;
  // The packed frames share a baseline eight pixels above the crop.
  return {articulated:false as const,key:lost?"setback":"salute",frame,size,
    sole:size*152/320+bounce,handX:0,handY:0};
}

export function finishSounds(sim:Sim, from:number, to:number) {
  const wait = sim.injury?.visor ? 70 : 0;
  const f = finishMotion(sim,0);
  const at = wait+f.air;
  const sounds: ("sit"|"salute"|"land")[] = [];
  if (from<at && to>=at) {
    if (sim.over==="lost") sounds.push("sit");
    else if (f.impact>180) sounds.push("land");
  }
  const tip = at+salute[7]*tempo(f);
  if (sim.over==="won" && from<tip && to>=tip) sounds.push("salute");
  return sounds;
}

// Anchors measured on the drawings. Both the shot and the flash use the
// outstretched hand, and the boots meet the same surface as the simulation.
export function hunterFrame(sim: Sim, firing: boolean, finish?: ReturnType<typeof finishMotion>, alpha = 1) {
  const h = sim.hero;
  if (sim.over && finish) return finishPose(sim,finish);
  if (h.dashMs) return dashPose(sim,alpha);
  if (h.recoilMs && !h.guardMs) return recoilPose(sim, RECOIL_MS-h.recoilMs);
  if (h.guardMs || h.parryMs || h.withdrawMs) return palm(sim,firing,alpha);
  const body = h.duckMs ? crouch(sim,firing,alpha)
    : !h.grounded ? inFlight(sim,firing,alpha)
    : h.landMs > 0 ? absorb(sim,firing,alpha,h.landMs,h.landingSpeed)
    : h.brakeMs > 0 ? absorb(sim,firing,alpha,h.brakeMs,320)
    : Math.abs(h.stepTravel) > .01 ? runningPose(sim,alpha) : standingPose(sim,firing);
  const turned = pivot(sim,body);
  // Preserve the hand-painted turn, slap, crouch and the tight part of
  // the flip. Let the glove track the target through takeoff and landing.
  if (turned !== body || !firing || h.duckMs || Math.abs(body.flight?.angle ?? 0)>.42) return turned;
  return sight(sim,body,alpha);
}
