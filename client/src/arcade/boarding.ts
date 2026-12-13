import { ARCADE_STEP_MS, routeFor } from "@shared/arcade";
import { actorScale, standingScale } from "./gesture";
import type { Sim } from "./sim";

const clamp = (t:number) => Math.max(0,Math.min(1,t));
const ease = (t:number) => clamp(t)**2*(3-2*clamp(t));

// Foot plant, flight, spring travel, measured in ms, ms and stage pixels.
// Leave a few ticks of quiet before the next tell at 900 ms.
export const boardingMs = 850;
const springs = [[224,346,6],[183,397,5],[204,392,4],[241,383,7],[169,442,3]];

// Roll the low flatbed in under the actor. The tall cab comes alongside
// only when the driver ducks into it. Rails and shoes share one elevation.
export const bedWidth=(wide:boolean)=>wide ? 224 : 164;
export function bedHeight(world:number,wide:boolean) {
  if(world<2) return (world===0 ? 114 : 109)*bedWidth(wide)/640;
  return [0,0,46,45,43][world];
}

export function rail(sim:Sim) {
  const world=routeFor(sim.boss.bounty).frame;
  const base=bedHeight(world,sim.arena.width>400);
  if(world<2)return base;
  const swing=Math.sin(sim.t/[1,1,806,345,630][world]);
  const ride=sim.line ? ease((950-sim.line.ms)/290) : 1;
  return base+ride*4*swing;
}

// The larger car arrives behind the bed, then carries the driver away.
// Keep the target on the crouching body until the cab takes its weight.
export function takeSeat(sim:Sim) {
  if(sim.phase!==3 || !sim.line || sim.line.ms<=1500 || sim.over==="won")return;
  const t=clamp((1800-sim.line.ms)/300);
  const frame=t<.24 ? 15 : t<.52 ? 14 : 13;
  const world=routeFor(sim.boss.bounty).frame;
  const size=standingScale(sim.arena.width>400);
  const [x,y]=ribs[world][frame];
  const lean=-11+9*ease(t)-(world===2?10:0);
  return {frame,dx:lean-x*size,lean,height:y*size,size,approach:1-ease(t)};
}
// Breastbone relative to the middle of each cel and the boots at row 317.
// The captain's cape puts her well to the left of the centre of the ink.
const ribs = [
  [[8,201],[-3,185],[-30,146],[-26,116],[15,144],[19,203],[-12,196],[-17,138],[-28,140],[-13,119],[-12,146],[-3,185],[-18,143],[-28,124],[-15,151],[-3,172]],
  [[14,202],[-9,170],[-17,153],[-22,106],[23,151],[27,194],[-5,178],[-4,133],[-6,154],[-1,127],[-12,126],[-11,169],[-1,152],[-23,108],[-15,140],[-7,174]],
  [[-27,177],[-51,178],[-56,144],[-64,108],[-17,159],[-15,197],[-48,177],[-53,107],[-54,103],[-59,94],[-52,104],[-40,143],[-36,138],[-49,116],[-42,130],[-38,167]],
  [[10,169],[-7,158],[-19,127],[-23,98],[7,140],[15,183],[-17,182],[-19,123],[-22,135],[-8,112],[-12,119],[-2,165],[-10,139],[-22,114],[-13,143],[-7,158]],
  [[13,181],[-5,180],[-12,145],[-17,121],[20,160],[24,193],[-17,182],[-5,119],[-6,118],[-3,111],[-8,108],[-13,142],[0,161],[-21,104],[-5,139],[-6,175]],
];

export function boarding(sim:Sim) {
  if (!sim.boardingMs || sim.phase !== 2) return;
  const world = routeFor(sim.boss.bounty).frame;
  const [push,flight,stroke] = springs[world];
  const age = boardingMs-sim.boardingMs;
  const air = age-push;
  const land = air-flight;
  const u = clamp(air/flight);
  const crouch = clamp(age/push);
  const settle = clamp(land/(boardingMs-push-flight));
  const frame = air<0 ? crouch<.18 ? 0 : crouch<.34 ? 1 : crouch<.54 ? 2 : crouch<.84 ? 3 : 4
    : land<0 ? u<.12 ? 5 : u<.26 ? 6 : u<.41 ? 7 : u<.57 ? 8 : u<.73 ? 9 : u<.86 ? 10 : 11
    : settle<.18 ? 12 : settle<.51 ? 13 : settle<.79 ? 14 : 15;
  const wide = sim.arena.width>400;
  const size = actorScale(sim);
  const [x,y] = ribs[world][frame];
  const dip = stroke*Math.sin(settle*2*Math.PI)*(1-settle)**2;
  // The roof is already on its way when the feet leave the ground.
  // Keep the torso on a ballistic path while the knees tuck underneath.
  const railTop = bedHeight(world,wide);
  const roof = railTop-dip;
  const start = ribs[world][5][1]*size;
  const end = ribs[world][11][1]*size;
  const height = y*size;
  const lift = air<0 ? 0 : land>=0 ? roof
    : start+(railTop+end-start)*u+1050*(flight/1000)**2*u*(1-u)-height;
  // Leave room for the captain's trailing cape at the right edge.
  const shift = world===2 ? -13-13*Math.sin(Math.PI*crouch) : 10*Math.sin(Math.PI*crouch);
  const lean = -9-14*Math.sin(Math.PI*u)+shift;
  const approach = 1-ease((air+17)/(.94*flight));
  return { frame,size,dx:lean-x*size,lean,height,lift,roof,approach,air,land };
}

export function boardVehicle(sim:Sim) {
  const jump = boarding(sim);
  if (!jump) return false;
  const {arena:{ground,boss:b}} = sim;
  // The push and landing are planted. Stop advancing toward the hunter.
  b.vx = 0;
  b.plantX = undefined;
  b.y = ground-b.h-jump.lift;
  b.lean = jump.lean;
  b.focus = jump.height;
  if (jump.air>=0 && jump.air<ARCADE_STEP_MS) sim.events.push("vault");
  if (jump.land>=0 && jump.land<ARCADE_STEP_MS) sim.events.push("board");
  return true;
}
