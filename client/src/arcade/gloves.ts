import { ARCADE_HERO, ARCADE_STEP_MS as tick } from "@shared/arcade";
import { ease, foot, inFlight, mix, pose } from "./acrobat";
import { groundLeg, runningPose, standingPose, type BodyPose } from "./stride";
import type { Sim } from "./sim";

// Hip and fingertip coordinates on the four rows of the 314-unit sheet.
// All four rows share the same physical legs as the running hunter.
const gloves = [
  [149,281,291,192,.182],[109,279,298,185,.185],[91,280,299,201,.186],[77,281,298,218,.185],
  [73,263,303,220,.186],[68,266,302,227,.186],[90,263,277,235,.183],[106,265,296,185,.183],
  [145,266,264,179,.191],[167,266,296,205,.189],[112,266,297,106,.19],[104,266,287,114,.19],
  [201,269,269,54,.193],[173,268,292,81,.192],[129,268,304,203,.189],[103,268,294,158,.19],
];

// Keep planted feet on the floor through both halves of a duck. A
// travelling crouch continues the stride but lifts the free boot less.
export function crouch(sim: Sim, firing: boolean, alpha: number) {
  const h = sim.hero;
  const walking = Math.abs(h.stepTravel) > .01;
  const body = walking ? runningPose(sim,alpha) : standingPose(sim,firing);
  const down = ease(mix(h.previousDuck,h.duckMs,alpha)/100);
  const rising = h.duckMs < h.previousDuck;
  const i = rising ? (down > .76 ? 6 : down > .24 ? 7 : 0)
    : down < .11 ? 0 : down < .39 ? 1 : down < .68 ? 2 : down < .96 ? 3
    : h.fireCooldown > 83 || (!firing && Math.sin(sim.t/142)>0) ? 5 : 4;
  const height = mix(body.height,26.5+.45*Math.sin(sim.t/105),down);
  const shift = mix(body.shift,-6.5,down);
  const ankle = (far: boolean) => {
    const leg = groundLeg(body,far);
    return {x:leg.x+body.shift-shift, y:height+mix(leg.y,-5.8,down*.56), tilt:leg.tilt*(1-.61*down)};
  };
  return pose(body,i,height,shift,0,ankle(true),ankle(false),gloves,"guard");
}

export type Catch = NonNullable<BodyPose["flight"]> & { height:number; shift:number };

// Capture the turn and both ankles before a successful slap replaces
// downward momentum with a fresh launch. A miss leaves the arc alone.
export function atContact(sim: Sim): Catch {
  const body = inFlight(sim,false,1);
  return { ...body.flight!, height:body.height, shift:body.shift };
}

export function palm(sim: Sim, firing: boolean, alpha: number) {
  const h = sim.hero;
  const air = inFlight(sim,firing,alpha);
  const feet = air.flight!;
  const dt = tick*(1-alpha);
  if (!h.parryMs || !h.contact) {
    const ms = Math.max(0,100-h.guardMs-dt);
    const i = h.withdrawMs ? (h.withdrawMs > 41 ? 14 : 15)
      : ms < 24 ? 8 : ms < 48 ? 9 : ms < 76 ? 10 : 11;
    return pose(air,i,air.height,air.shift,feet.angle,feet.far,feet.near,gloves,"guard");
  }
  const start = h.contact;
  const ms = Math.max(0,305-h.parryMs-dt);
  const lift = ease(ms/145);
  const settle = ease((ms-137)/168);
  const i = ms < 54 ? 11 : ms < 105 ? 12 : ms < 165 ? 13 : ms < 217 ? 14 : 15;
  const angle = mix(mix(start.angle, -.16, lift),feet.angle,settle);
  const height = mix(mix(start.height,40,lift),air.height,settle);
  const shift = mix(mix(start.shift,2,lift),air.shift,settle);
  const kick = (far: boolean) => {
    const side = far ? "far" : "near";
    const reach = far ? {x:21,y:14,tilt:.13} : {x:-24,y:22,tilt:.95};
    return foot(foot(start[side],reach,lift),feet[side],settle);
  };
  return pose(air,i,height,shift,angle,kick(true),kick(false),gloves,"guard");
}

// The hunter turns through the camera as the rival crosses, then the
// same drawings play in reverse on the opposite side. Aim and flash
// stay on the pointing hand even while it passes over the belt.
const turns = [
  [154,282,307,153,.186],[159,283,287,148,.187],[173,283,246,150,.187],[170,283,170,150,.187],
  [120,257,303,216,.175],[139,258,282,218,.175],[155,258,208,220,.175],[162,258,156,216,.175],
  [211,273,296,28,.19],[184,273,270,22,.19],[164,273,236,16,.19],[163,273,220,17,.19],
  [118,263,263,291,.177],[116,263,205,293,.178],[148,263,163,294,.18],[150,263,127,294,.18],
];
export function pivot(sim: Sim, body: BodyPose) {
  const {arena:a,hero:h} = sim;
  if (!sim.crossing || Math.abs(body.flight?.angle ?? 0)>.32) return body;
  const dx = Math.abs(a.boss.x+42-h.x-ARCADE_HERO.width/2);
  const turn = 1-dx/(a.width > 400 ? 81 : 53);
  if (turn <= 0) return body;
  const rise = h.y + ARCADE_HERO.height - (a.boss.y+47);
  const row = h.duckMs >= 50 ? 1 : rise > 86 ? 2 : rise < 32 ? 3 : 0;
  const index = row*4 + Math.min(3,Math.floor(4*turn));
  // The planted shoes keep their world positions while the hips centre.
  const shift = body.shift*(1-ease(turn));
  const ankle = (far:boolean) => {
    const leg = far ? body.flight?.far : body.flight?.near;
    const grounded = leg ?? groundLeg(body,far);
    return {x:grounded.x+body.shift-shift, y:grounded.y+(leg ? 0 : body.height), tilt:grounded.tilt};
  };
  return pose(body,index,body.height,shift,body.flight?.angle ?? 0,ankle(true),ankle(false),turns,"pivot");
}
