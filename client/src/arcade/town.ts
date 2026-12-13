import { tumblePose } from "./tumble";
import type { Sim } from "./sim";
import { ARCADE_HERO as H, routeFor } from "@shared/arcade";

type Shock = { x:number; at:number; impulse:number };
export type StreetLife = { shock?: Shock; flinchUntil?: number };

// Sample the last hard contact once per simulation step. Repeated frames of
// the same landing mustn't restart either the pendulum or the reaction.
export function listen(town: StreetLife, sim: Sim) {
  const {events,hero:h,t,arena:a} = sim;
  if (events.includes("scene") || events.includes("duel")) {
    town.shock = undefined;
    town.flinchUntil = undefined;
  }
  if (events.includes("hurt") || events.includes("parry") || events.includes("special")) {
    town.shock = {x:h.x+H.width/2,at:t,impulse:h.facing};
    town.flinchUntil = t+560;
  } else if (events.includes("phase") || events.includes("stomp") || events.includes("crash")) {
    town.shock = {x:a.boss.x,at:t,impulse:-1.1};
    town.flinchUntil = t+430;
  } else if (events.includes("land")) {
    town.shock = {x:h.x+H.width/2,at:t,impulse:h.facing*Math.min(.85,h.landingSpeed/675)};
  }
}

export function swing(shock:Shock|undefined, x:number, t:number, length:number) {
  const idle = Math.sin(t/466+x*.002)*.045;
  if (!shock) return idle;
  const age = Math.max(0,t-shock.at);
  const force = shock.impulse*Math.max(.08,1-Math.abs(x-shock.x)/405);
  return idle + .48*force*Math.exp(-age/426)*Math.sin(age/(11*Math.sqrt(length)));
}

export function watch(sim: Sim, town: StreetLife, x:number) {
  const h = sim.hero;
  if (sim.over==="lost" || (town.flinchUntil ?? 0)>sim.t ||
      sim.crossing && Math.abs(x-sim.arena.boss.x)<104 ||
      h.dashMs && Math.abs(x-h.x)<94) return 3;
  if (sim.over==="won" || sim.bursts.some(b=>Math.abs(x-tumblePose(b).x)<112) ||
      Math.abs(h.x-x)<61 && !h.grounded) return 2;
  return h.x+H.width/2<x ? 0 : 1;
}

type Draw = (frame:number,x:number,y:number,size:number,originY:number,opacity:number,angle?:number,flip?:boolean)=>void;

// All town cels sit behind the warning ink. Early and late streets have
// different shop fronts and overhead details. In a duel, pin them to the
// room while the locals and distant traffic continue their business.
export function drawTown(sim:Sim, town:StreetLife, distance:number, draw:Draw) {
  const {act,t,arena:{width:w,ground},hero:h} = sim;
  const world = routeFor(sim.boss.bounty).frame;
  const duel = act===2, wide = w>400;
  const k = wide ? 1 : .77;
  const travel = duel ? 0 : distance;
  const low = ground-(wide?36:45);
  const margin = 155;
  const span = w+2*margin;
  const lane = (start:number,rate:number,extra=0) =>
    ((start*w-travel*rate+extra+margin)%span+span)%span-margin;
  const fade = (x:number) => {
    let d = Math.abs(h.x+11-x);
    if (duel) d=Math.min(d,Math.abs(sim.arena.boss.x+42-x)-28);
    for (const r of sim.runners) d=Math.min(d,Math.abs(r.x-x));
    for (const p of sim.hurdles) d=Math.min(d,Math.abs(p.x-x));
    const u = Math.max(0,Math.min(1,(d-14)/96));
    return .23+.77*u*u*(3-2*u);
  };
  const clock = Math.floor(t/136);
  const feet = low-40;
  if (world===3) {
    draw(4+clock%4,lane(act===1 ? .72 : duel ? .63 : .32,.35),feet,107*k,.97,.65);
  } else {
    const cycle = [6400,8250,10400,1,7300][world];
    const u = (t%cycle)/cycle;
    const sky = world===1 ? feet : 104+21*Math.sin(t/750);
    const fromLeft = act!==1;
    const tx = lane(.5,0,(fromLeft?1:-1)*(u-.5)*(w+2*margin));
    draw(4+[0,1,2,3,2,1][clock%6],tx,sky,(world===1 ? 144 : 107)*k,world===1 ? .97 : .5,.54,0,!fromLeft);
  }

  const shop = lane([.72,.32,.39][act],.49);
  const patron = watch(sim,town,shop);
  draw(act===0?10:15,shop-85*k,low,103*k,.97,.68*fade(shop-85*k));
  draw(patron,shop,low,77*k,.97,.74*fade(shop));
  draw(act===0?12:13,shop+67*k,low,69*k,.97,.8*fade(shop+67*k));

  const hanging = (frame:number,x:number,size:number,mirrored=false)=>{
    const reach = size*k;
    draw(frame,x,24,reach,.025,duel && sim.phase>1 ? .88*fade(x) : .91,swing(town.shock,x,t,reach),mirrored);
  };
  hanging(8,lane(act===1 ? .8 : .058,.77),104);
  hanging(act===0?9:14,lane(act===1 ? .22 : .81,.77),80,true);
  if(wide) hanging(act===0?14:9,lane(.5,.77),59);
  const edge = lane(act===0 ? .06 : .912,.86);
  draw(act===0?11:10,edge,ground,104*k,.97,.86*fade(edge));
  draw(act===0?13:11,edge+72*k,ground,79*k,.97,.83*fade(edge+72*k));
}
