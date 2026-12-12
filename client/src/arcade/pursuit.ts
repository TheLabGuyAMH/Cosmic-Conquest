import { knockOut, advanceTumbles } from "./tumble";
import { crewMotion } from "./crew";
import { layStreet } from "./course";
import { REEL_MS, ARCADE_HERO, routeFor } from "@shared/arcade";
import type { Sim } from "./sim";

export interface Runner {
  x: number;
  y: number;
  age: number;
  high: boolean;
  hp: number;
  fired: boolean;
  castMs: number;
  flash: number;
  recoil?: number;
  px: number; py: number;
}

// The wave notation describes beats, not screen coordinates. A gap is a rest,
// g runs low, h runs high and capitals take an extra hit and fire back.
export function advanceRoute(sim: Sim, dt: number) {
  const route = routeFor(sim.boss.bounty);
  const { width, ground } = sim.arena;
  sim.travelMs += dt;
  if (sim.travelMs >= route.ms) {
    sim.act++;
    sim.travelMs = sim.beat = 0;
    sim.runners = [];
    sim.ledges = [];
    sim.hurdles = [];
    sim.shots = [];
    sim.projectiles = [];
    sim.bursts = [];
    sim.reel = REEL_MS[sim.act];
    const h = sim.hero;
    h.x = h.px = 40;
    h.y = h.py = ground - ARCADE_HERO.height;
    h.vy = h.dashMs = h.hurtMs = h.dashCooldown = 0;
    h.guardMs = h.parryMs = h.duckMs = h.previousDuck = h.withdrawMs = 0;
    h.contact = undefined;
    h.vx = h.coyoteMs = h.jumpBufferMs = h.landMs = h.airMs = h.recoilMs = 0;
    h.launchRun = false;
    h.clearance = h.liftDrift = h.landingSpeed = 0;
    h.released = h.firedAt = undefined;
    h.queuedDash = h.spinSpeed = h.brakeMs = h.stride = h.stepTravel = 0;
    h.variableJump = false;
    h.grounded = true;
    h.facing = 1;
    sim.events.push(sim.act === 2 ? "duel" : "scene");
    return;
  }
  const wave = route.waves[sim.act];
  if (sim.beat < wave.length && sim.travelMs >= route.ms * sim.beat / (wave.length + 1)) {
    const n = sim.beat++;
    const mark = wave[n];
    if (mark !== " ") {
      const high = mark.toLowerCase() === "h";
      const heavy = mark === mark.toUpperCase();
      sim.runners.push({ x: width + 20, y: ground, px: width + 20, py: ground, age: 0, high,
        hp: (heavy ? 4 : 2) - Number(sim.mode === "easy"), fired: !heavy, castMs: 0, flash: 0 });
    }
  }
  layStreet(sim);
  const pace = (width + 52) / (sim.mode === "easy" ? 3550 : 2900);
  for (const r of sim.runners) {
    r.px = r.x;
    r.py = r.y;
    r.age += dt;
    r.castMs = Math.max(0, r.castMs - dt);
    r.flash = Math.max(0, r.flash - dt);
    const t = r.age / 1000;
    const motion = crewMotion(route.frame,r.age,r.high);
    r.x -= pace * dt * motion.pace;
    if (r.recoil) {
      r.x+=r.recoil*dt/1000;
      r.recoil*=Math.exp(-dt/67);
      if (r.recoil<1) r.recoil=0;
    }
    // Heavy runners already have a throw cue in this beat.
    if (r.age-dt < 940 && r.age >= 940 && !r.castMs) sim.events.push("arrive");
    r.y = ground-25-crewHeight(t,r.high,sim.act===1 && sim.mode==="normal",motion.lift);
    if (t < .02) r.py = r.y;
    if (!r.fired && t >= 0.82) {
      r.fired = true;
      r.castMs = 155;
      const x = r.x - (width>400 ? 22 : 17), y=r.y-5;
      const angle = Math.atan2(sim.hero.y + ARCADE_HERO.height/2 - y, sim.hero.x + 11 - x);
      const v = sim.mode === "easy" ? 115 : 154;
      sim.projectiles.push({ x, y, px:x, py:y, vx: v * Math.cos(angle), vy: v * Math.sin(angle), pink: true, r: 7 });
      // On Normal a second shot travels above the marked parry. A player
      // can stay low, dash through, or bounce off the pink star.
      if (sim.mode === "normal") {
        const high = Math.atan2(ground - 131 - y, Math.min(-90, sim.hero.x - x));
        sim.projectiles.push({ x, y, px:x, py:y, vx: v * .84 * Math.cos(high), vy: v * .84 * Math.sin(high), pink: false, r: 7 });
      }
      sim.events.push("throw");
    }
  }
  advanceTumbles(sim,dt);
  sim.runners = sim.runners.filter(r => r.hp>0 && r.x > -25);
}

export function shootCrew(sim: Sim, x: number, y: number) {
  const r = sim.runners.find(r => r.hp > 0 && Math.abs(r.x - x) < 21 && Math.abs(r.y - y - (r.high ? 7 : 0)) < (r.high ? 17 : 21));
  if (!r) return false;
  r.flash = 90;
  if (--r.hp <= 0) knockOut(sim,r,true);
  else {
    r.recoil = r.high ? 144 : 98;
    sim.events.push("hit");
  }
  return true;
}

function crewHeight(t:number,high:boolean,diveLane:boolean,rise:number) {
  // In the second set, high runners dive through the low lane, then
  // climb away. The first set teaches the high silhouettes in safety.
  const dive = diveLane && high
    ? Math.max(0, Math.sin(Math.PI * Math.max(0, Math.min(1, (t - 1.1) / 1.32)))) ** 2 : 0;
  // Flyers cruise in. The runners drop to the street, then have
  // a short settling bounce. Both the shots and the shadows track it.
  const fall = Math.min(1,t/.94);
  const bounce = Math.min(1,Math.max(0,(t-.94)/.19));
  const lift = high ? rise*(1-dive)+5*dive
    : rise+112*(1-fall*fall)+26*bounce*(1-bounce);
  return lift;
}

// Let the street empty after a loss. Keep the runners' gait and the
// flyers' dive, but never run a second combat tick or generate a throw.
export function leaveStreet(sim:Sim, r:Runner, ms:number) {
  const world=routeFor(sim.boss.bounty).frame;
  const pace=(sim.arena.width+52)/(sim.mode==="easy"?3550:2900);
  const age=r.age+ms;
  const lift=crewMotion(world,age,r.high).lift;
  const y=sim.arena.ground-25-crewHeight(age/1000,r.high,sim.act===1 && sim.mode==="normal",lift);
  let x=r.x;
  for(let t=0;t<ms;t+=32) {
    const part=Math.min(32,ms-t);
    x-=pace*part*crewMotion(world,r.age+t+part/2,r.high).pace;
  }
  return {...r,age,x,y,flash:Math.max(0,r.flash-ms),castMs:Math.max(0,r.castMs-ms),fired:true};
}
