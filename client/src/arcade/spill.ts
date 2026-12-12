import { ARCADE_STEP_MS, routeFor } from "@shared/arcade";
import type { Sim } from "./sim";

const clamp = (x: number) => Math.max(0,Math.min(1,x));
const arc = (x: number) => 4*clamp(x)*(1-clamp(x));
const recovery = 650;
const gravity = 2580;

// Measured from each drawing's centreline and sole. A hit sends the
// chest back before the boots catch up. Recover over the planted knees.
const ribs = [
  [[-9,153],[22,156],[37,152],[-9,144],[-15,115],[-26,135],[-11,141],[0,149]],
  [[-7,155],[15,164],[38,157],[-22,141],[-9,115],[-9,139],[-22,129],[4,153]],
  [[-9,151],[2,160],[29,166],[-9,135],[-7,111],[-13,124],[-7,126],[9,153]],
  [[-4,136],[16,159],[29,160],[-7,130],[-18,106],[-29,123],[-13,119],[-4,142]],
  [[-19,161],[9,171],[26,167],[-26,156],[-34,122],[-36,151],[-28,149],[-9,166]],
];

export type Stumble = { height: number; up: number; land: number };

// A counter preserves the current jump height and part of the incoming
// momentum. At the top of a jump, spend the impulse on horizontal travel.
export function counter(sim: Sim) {
  sim.staggerMs = recovery;
  if (sim.phase === 3) {
    sim.suspension.v -= 183;
    return;
  }
  const b = sim.arena.boss;
  const weight = [.79,1.14,.92,.86,1.06][routeFor(sim.boss.bounty).frame];
  const ground = sim.phase === 1;
  const height = ground ? Math.max(0,sim.arena.ground-b.h-b.y) : 0;
  const speed = (b.py-b.y)*1000/ARCADE_STEP_MS;
  const room = Math.max(0,67-height);
  const up = ground ? Math.max(-60,Math.min(Math.sqrt(2*gravity*room),264*weight+.45*speed)) : 0;
  const land = ground ? 1000*(up+Math.sqrt(up*up+2*gravity*height))/gravity : 226;
  sim.stumble = { height, up, land };
  if (ground) b.vx = Math.max(1.5,4.15*weight+.19*b.vx)*(sim.arena.width>400 ? 1 : .61);
  const first = recoil(sim)!;
  b.focus = first.height;
  b.lean = first.lean;
}

// Each row marks the three changes of pose in flight, then the three
// while getting up. Cookie sits into the hit, Quill snaps up, Vance
// gathers his cape, Volte straightens in jerks and Finn rolls through.
const acting = [
  [.18,.43,.74, .35,.62,.83],
  [.24,.52,.78, .18,.44,.73],
  [.23,.50,.81, .22,.56,.79],
  [.19,.56,.80, .27,.49,.86],
  [.26,.46,.73, .19,.63,.81],
];

export function recoil(sim: Sim) {
  if (!sim.stumble || !sim.staggerMs || sim.phase === 3 || sim.over==="won") return;
  const {height,up,land} = sim.stumble;
  const age = recovery - sim.staggerMs;
  const elapsed = age/1000;
  const lift = Math.max(0, height+up*elapsed-.5*gravity*elapsed*elapsed);
  const time = age - land;
  const flight = land > 0 ? age / land : 1;
  const rise = time/(recovery-land);
  const world = routeFor(sim.boss.bounty).frame;
  const [a,b,c,d,e,f] = acting[world];
  const pose = time<0 ? flight<a ? 0 : flight<b ? 1 : flight<c ? 2 : 3
    : rise<d ? 4 : rise<e ? 5 : rise<f ? 6 : 7;
  const wide = sim.arena.width>400;
  const size = sim.phase===1 ? (wide ? .744 : .57) : (wide ? .51 : .55);
  const [x,y] = ribs[world][pose];
  return {pose, time, lift, size, lean:x*size, height:y*size};
}

export const landingMs = 654;
export const bounceMs = 223;

// The final impact is cosmetic. It keeps playing after the simulation
// has stopped accepting shots and score events. Keep the centre of mass
// on a single arc as the legs draw in, then extend for the landing.
export function curtain(ms:number, perch:number, floor:number, world:number, wide:boolean) {
  const t = clamp(ms/landingMs);
  const after = ms-landingMs;
  const rebound = clamp(after/bounceMs);
  const pose = ms<104 ? 8 : ms<209 ? 9 : ms<332 ? 10 : ms<465 ? 11
    : after<0 ? 12 : after<174 ? 13 : after<411 ? 14 : 15;
  const size = wide ? .738 : .56;
  const weight = [.73,1,.88,.79,1.12][world];
  // The third drawing of the dive already has both legs over the
  // head. Tip into and out of the drawn rotation around the hips.
  const tilt = [0,.24,.38,.19,-.07,0,0,0][pose-8];
  const spin = world === 4 && ms>=104 && ms<465 ? (ms<209 ? -(ms-104)/142
    : ms<332 ? .4-(ms-209)/95 : .48*(465-ms)/133) : 0;
  // Level the outstretched boots before they reach the deck.
  const angle = tilt*weight*(pose===12 ? clamp(-after/160) : 1) + spin;
  const from = Math.max(155,perch-43);
  const to = floor-90*size;
  const y = from+(to-from)*t*t-17*weight*arc(t)-15*weight*arc(rebound);
  const depth = [139,112,92,107,90,90,90,90][pose-8];
  const dy = (depth-152)*size;
  return {
    pose, size, angle, after,
    dx: -(wide ? 101 : 66)*weight*t - 12*(2-rebound)*rebound,
    x: -dy*Math.sin(angle),
    y: y+dy*Math.cos(angle),
    foot: y + depth*size,
  };
}

// Each piece leaves the floor with its own velocity and rebounds once.
// Nothing thrown after the bell can hurt the hunter.
export function debris(ms:number, i:number) {
  if (ms<0) return;
  const travel = [370,492,333,433,558][i];
  const t = ms/travel;
  if (t>=1.48) return;
  const sign = i%2 ? 1 : -1;
  const dx = sign*(16 + ms*(.13+.037*i));
  const h = travel*travel*.00032;
  return { dx, height:h*(arc(t)+.23*arc((t-1)/.48)),
    angle:sign*(.5+ms*.012), alpha:clamp((1.48-t)*3.4) };
}

// After a loss the scoring clock is stopped. Carry a visible prop in its
// last measured direction, then let it break into fading flecks. Queued
// attacks and lane markers never get a turn after the bell.
export function scatter(p:Sim["projectiles"][number], floor:number, ms:number) {
  if ((p.age ?? 0)<0 || ms>=275) return;
  const t=ms/275;
  const carry=ms*(1-.5*t)/ARCADE_STEP_MS;
  const ground=p.motion==="wave" || p.motion==="express" || p.motion==="broil";
  const startY=ground ? floor-13 : p.y+(p.h ?? 0)/2;
  const x=p.x+(p.w ?? 0)/2+(p.x-p.px)*carry;
  const y=Math.min(floor-6,startY+(p.y-p.py)*carry-51*t+63*t*t);
  return {x,y,size:Math.min(56,p.crew ? 56 : p.w ?? 2*p.r+10),t,opacity:1-t*t};
}
