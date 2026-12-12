import { ARCADE_HERO as H, ARCADE_STEP_MS as tick } from "@shared/arcade";
import type { Sim } from "./sim";
import { above, rollProgress } from "./movement";
import { streetSpeed } from "./course";
import { aimSide } from "./crossing";
import { runningPose, standingPose, groundLeg, type BodyPose, type Ankle } from "./stride";

// Each drawing has a belt pivot, a hand and a drawing scale. Source cells
// are 314 units square. The same skeleton carries the boots in every pose.
const poses = [
  [121,269,295,222,.205], [104,269,272,226,.204],
  [ 92,268,245,239,.204], [ 90,268,232,246,.203],
  [ 92,262,248,221,.206], [ 96,263,235,218,.207],
  [ 98,262,216,234,.207], [ 93,262,205,233,.207],
  [ 97,251,270,191,.206], [100,251,276,184,.206],
  [ 96,250,287,157,.205], [134,250,303,140,.202],
  [143,249,293,165,.205], [125,243,285,183,.204],
  [ 75,244,265,220,.208], [ 98,249,279,206,.206],
];

export const ease = (t: number) => {
  const v = Math.max(0,Math.min(1,t));
  return v*v*(3-2*v);
};
export const mix = (a: number,b: number,t: number) => a+(b-a)*t;
export function foot(from: Ankle, to: Ankle, weight: number): Ankle {
  return { x:mix(from.x,to.x,weight), y:mix(from.y,to.y,weight), tilt:mix(from.tilt,to.tilt,weight) };
}

export function pose(body: BodyPose, frame: number, height: number, shift: number, angle: number,
                     far: Ankle, near: Ankle, art = poses, key = "tumble"): BodyPose {
  const [beltX,beltY,x,y,ink] = art[frame];
  const dx=(x-beltX)*ink, dy=(y-beltY)*ink;
  const c=Math.cos(angle), s=Math.sin(angle);
  const scale=body.scale;
  return { ...body, key, frame, height, shift, beltX, beltY,
    flight:{far,near,angle}, size:314*ink*scale, sole:(height+(beltY-157)*ink)*scale,
    handX:(shift+dx*c-dy*s)*scale, handY:(height-dx*s-dy*c)*scale };
}

// Rotation speeds up as the legs tuck and slows as they extend. Use the
// velocity of this particular jump so even a low lift catch is feet first.
export function inFlight(sim: Sim, firing: boolean, alpha: number): BodyPose {
  const h=sim.hero;
  const body=h.launchRun ? runningPose(sim) : standingPose(sim,firing);
  const dt=(1-alpha)*tick;
  const vy=h.vy-H.gravity*dt/1000;
  const age=Math.max(0,h.airMs-dt);
  const roll=h.spinSpeed > 0 || !!h.released?.spin;
  // A button release shortens the ascent. Ease the joints out of
  // their current tuck without snapping the head across the whole arc.
  const rise=rollProgress(h,age,vy);
  const recovery=h.released && !roll ? ease((age-h.released.at)/115) : 0;
  const turn=ease((rise-.17)/.82);
  const spin=2*Math.PI*(turn-Math.round(turn))*(1-recovery);
  const tuck=ease((rise-.045)/.32)*(1-ease((rise-.67)/.40))*(1-recovery);
  const open=roll ? ease((rise-.78)/.36) : ease((vy+200)/500)*(h.released ? recovery : 1);
  const push=ease(age/90);
  const frame=roll ? (rise < 1 ? Math.floor(10*rise) : rise < 1.15 ? 10 : rise < 1.45 ? 11 : 12)
    : age < 60 ? 0 : vy < -75 ? 1 : vy < 90 ? 10 : vy < 325 ? 11 : 12;
  // Leave the ground heel first. In descent the leading leg reaches
  // for the nearest surface, then the other boot comes underneath.
  const feet=h.y+H.height;
  let floor=sim.arena.ground;
  for (const l of sim.ledges) {
    if (above(h.x,l) && l.y >= feet) floor=Math.min(floor,l.y);
  }
  // Hold the upright drawing across the apex for at least one tick
  // after a shortened jump has fully untucked.
  const descend=ease((vy-2*H.gravity*tick/1000)/550);
  const brace=ease(vy/215)*ease(1-(floor-feet)/65);
  const travel=aimSide(sim)*(h.vx+h.liftDrift + (sim.act<2 ? streetSpeed(sim.arena.width) : 0));
  const pitch=.087*Math.sin(descend*Math.PI)*(1-brace);
  // The platform pushes at the soles. Trail the heavy pack, extend the
  // leading leg and fold both back into the spin as the impulse decays.
  const carry=aimSide(sim)*h.liftDrift/216*ease(age/64)*(1-tuck);
  const angle=spin-pitch-.21*carry;
  const shift=-tuck*(9*Math.cos(spin)+6*Math.sin(spin))-pitch*28;
  const height=mix(body.height,39,push)+tuck*(3+9*Math.sin(spin)-6*Math.cos(spin))
    +descend*2-brace*2;
  function ankle(far: boolean) {
    const leg=groundLeg(body,far);
    const launch={x:leg.x,y:leg.y+body.height,tilt:leg.tilt};
    const leap=far ? {x:13+10*carry,y:18,tilt:.08-.31*carry} : {x:-23+5*carry,y:26,tilt:.77-.21*carry};
    const folded=far ? {x:7,y:8,tilt:.52} : {x:-2,y:10,tilt:.92};
    const reach=far ? {x:11+6*descend,y:27+6*descend,tilt:-.22}
      : {x:-18-5*descend,y:16+9*descend,tilt:.93-.4*descend};
    const air=foot(launch,foot(foot(leap,folded,tuck),reach,open),push);
    const lead=travel>=0 ? far : !far;
    const plant=lead || Math.abs(travel)<10;
    const contact={x:far ? 18 : -18, y:plant ? 33 : 28, tilt:plant ? 0 : .32};
    return foot(air,contact,brace);
  }
  return pose(body,frame,height,shift,angle,ankle(true),ankle(false));
}

export function absorb(sim: Sim, firing: boolean, alpha: number, leftMs: number, speed: number) {
  const moving=Math.abs(sim.hero.stepTravel)>.01;
  const body=moving ? runningPose(sim,alpha) : standingPose(sim,firing);
  const elapsed=Math.max(0,95-leftMs-(1-alpha)*tick);
  const compress=ease(elapsed/34)*(1-ease((elapsed-34)/61));
  const depth=(2+10*ease(speed/625))*compress;
  const height=body.height-depth;
  const shift=body.shift-2.5*compress;
  const ankle=(far:boolean) => {
    const leg=groundLeg(body,far);
    return {x:leg.x+body.shift-shift,y:leg.y+height,tilt:leg.tilt};
  };
  return pose(body,elapsed < 29 ? 13 : elapsed < 64 ? 14 : 15,
    height,shift,0,ankle(true),ankle(false));
}
