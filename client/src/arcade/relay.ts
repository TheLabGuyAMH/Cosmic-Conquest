import { routeFor } from "@shared/arcade";
import { aimX, aimY } from "./gesture";
import type { Projectile, Sim } from "./sim";

// Time is in milliseconds. Portrait and landscape share the height,
// duration and gravity of a jump. Only the horizontal distance changes.
const skater = { period:1240, start:728, stance:410, height:88, sole:[32,28,27,33,23,28] };
const parcel = { period:1260, start:534, stance:310, height:119, sole:[32,20,24,24,19,33] };
const watch =  { period:818, start:98, stance:165, height:96, sole:[29,18,19,30,13,31] };

// Contact, compression, recovery, stride, anticipation and push-off.
// Measure the soles from the centre of each character, in game units.
// The collision centre travels continuously while the planted drawing
// changes at the midpoint between two heights.
const poses = [9,10,0,11,1,2];
const beats = [0,.18,.34,.52,.78,1];
function leap(ms:number, body:typeof parcel) {
  const {period,start,stance,height,sole}=body;
  const age=(ms+start)%period;
  const lift=(age-stance)/(period-stance);
  if(lift<0) {
    const t=age/stance;
    const i=beats.findIndex(b=>b>t);
    const u=(t-beats[i-1])/(beats[i]-beats[i-1]);
    const rise=sole[i-1]+(sole[i]-sole[i-1])*u;
    const pose=u<.5 ? i-1 : i;
    return {frame:poses[pose],rise,feet:sole[pose],land:age,angle:0};
  }
  const frame=lift<.11 ? 3 : lift<.24 ? 4 : lift<.39 ? 5 : lift<.54 ? 6
    : lift<.68 ? 7 : lift<.81 ? 8 : 9;
  const rise=sole[5]+(sole[0]-sole[5])*lift+4*height*lift*(1-lift);
  return {frame,rise,feet:0,land:age,angle:0};
}

export function flight(world:number,ms:number) {
  if(world===0) return leap(ms,skater);
  if(world===1) return leap(ms,parcel);
  if(world===3) return leap(ms,watch);
  // Let the clapper and the puffer's tail lead their respective turns.
  const fish=world===4;
  const cycle=fish ? 1050 : 1350;
  const age=(ms+(fish ? 865 : 1220))%cycle;
  const u=age/cycle;
  const low=fish ? .37 : .30;
  const extent=(1-Math.cos((u-low)*Math.PI*2))/2;
  const rise=fish ? 44+85*extent : 40+105*extent;
  return {frame:Math.floor(12*u),rise,feet:0,land:(age+(1-low)*cycle)%cycle,angle:.078*Math.sin(u*Math.PI*2)};
}

// In the opening round the crew passes before the rival charges.
// Once mounted the rider calls late to overlap the next volley.
export function callCrew(sim: Sim) {
  if (sim.mode !== "normal" || sim.projectiles.some(p => p.crew)) return;
  const x = sim.arena.width + 36, y = sim.arena.ground - 74;
  sim.projectiles.push({ x,y,px:x,py:y, vx:0,vy:0, r:18, pink:true, crew:true, age:-1040 });
}

// Lock the courier's shoes and clock's feet on contact. Each push
// gives the courier a faster next arc. Take the same time to cross
// either screen, including the time spent braced against the floor.
function distance(ms:number,body:typeof parcel) {
  const {start,period,stance}=body;
  const cycles=Math.floor((ms+start)/period);
  const air=Math.max(0,(ms+start)%period-stance);
  const gain=body===parcel ? .32 : 0;
  const completed=cycles+gain*cycles*(cycles-1)/2;
  return completed*(period-stance)+air*(1+gain*cycles)-Math.max(0,start-stance);
}

function progress(world:number,age:number,duration:number) {
  if (world===1 || world===3) {
    const body=world===1 ? parcel : watch;
    return distance(age,body)/distance(duration,body);
  }
  const u=age/duration;
  return world===0 ? u+Math.sin(u*Math.PI*4)*.048 : u;
}

// The hit circle and star follow the same position as the painted crew.
export function advanceCrew(sim: Sim, p: Projectile, dt: number) {
  const { width,ground } = sim.arena;
  const age = p.age!;
  if (age >= -650 && age-dt < -650) sim.events.push("whistle");
  const duration = sim.phase === 1 ? 2410 : 3150 - 190 * sim.phase;
  const row = routeFor(sim.boss.bounty).frame;
  const fly = progress(row,Math.max(0,age),duration);
  p.x = width + 36 - (width+109)*fly;
  const move = flight(row,Math.max(0,age));
  p.y = ground - move.rise;
  if (age < 0) p.py = p.y;
  p.vx = (p.x-p.px)*1000/dt;
  p.vy = (p.y-p.py)*1000/dt;
  if (age >= 0 && move.land < dt && p.x >= 0 && p.x <= width) sim.events.push("crewBeat");
}

export type ReturnPass = {
  x: number; y: number; px: number; py: number;
  sx: number; sy: number; elapsed: number;
};

export function sendBack(p: Projectile): ReturnPass {
  return { x:p.x, y:p.y, sx:p.x, sy:p.y, px:p.x, py:p.y, elapsed:0 };
}

// Parrying a crew member clears a corridor through the volley. The
// machinery and the ground hazards stay active and the score still counts
// only one parry, no extra kill, free damage or second card.
export function returnCrew(sim: Sim, dt: number) {
  const p = sim.returnPass;
  if (!p) return;
  p.px = p.x;
  p.py = p.y;
  const u = Math.min(1, (p.elapsed += dt) / 515);
  p.x = p.sx + (aimX(sim) - p.sx)*u;
  p.y = p.sy + (aimY(sim) - p.sy)*u - 120*u*(1-u);
  sim.projectiles = sim.projectiles.filter(q => q.w !== undefined || q.motion || (q.age ?? 0)<0 ||
    Math.hypot(q.x-p.x,q.y-p.y) > 63+q.r);
  if (u === 1) {
    sim.returnPass = undefined;
    sim.bossFlashMs = 60;
    sim.impact = { x:p.x, y:p.y };
    sim.events.push("crash");
  }
}
