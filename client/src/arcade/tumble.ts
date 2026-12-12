import { ARCADE_HERO, ARCADE_STEP_MS } from "@shared/arcade";
import type { Runner } from "./pursuit";
import type { Sim } from "./sim";

// A defeated flyer can bowl over one runner on the way down. It never
// hurts the hunter. Both drawings and the second hit use this same arc.
export type Tumble = {
  high: boolean; x: number; y: number; vx: number; vy: number;
  floor: number; age: number; flight: number; spent: boolean;
};
const g = ARCADE_HERO.gravity;
const rest = 212;

export function knockOut(s: Sim, r: Runner, scored: boolean) {
  const wide = s.arena.width > 400;
  const y = r.y - 7;
  const floor = s.arena.ground - 32;
  const incoming = (r.x-r.px)*1000/ARCADE_STEP_MS;
  const vy = (r.high ? -128 : -236) + Math.max(-92, Math.min(96,(r.y-r.py)*280));
  const flight = 1000*(Math.sqrt(vy*vy+2*g*Math.max(0,floor-y))-vy)/g;
  // Edge hits still need a visible follow-through, especially on a
  // phone. Preserve lateral momentum until it would carry the landing
  // past the street. Avoid a position clamp or a mid-flight snap.
  const kick = (r.high ? 230 : 159)*(wide?1:.64) + .32*incoming;
  const space = s.arena.width - 30 - r.x;
  const vx = Math.min(kick,space/(flight/1000+(space<0 ? 0 : .046)));
  r.hp = 0;
  s.bursts.push({high:r.high, x:r.x,y,vx,vy,floor,age:0,flight,spent:!scored});
  if (scored) {
    s.stats.cleared++;
    s.events.push(r.high ? "plunge" : "pop");
  }
}

export function tumblePose(b: Tumble, lag = 0) {
  const age = Math.max(0,b.age-lag);
  const t = Math.min(age,b.flight)/1000;
  const landed = age-b.flight;
  const u = Math.min(1,Math.max(0,landed)/rest);
  const x = b.x + b.vx*(t + .046*u*(2-u));
  const y = landed >= 0 ? b.floor : b.y + t*(b.vy+.5*g*t);
  // The third drawing is already inverted. Continue its rotation into
  // a belly flop. The final drawing is registered to the street.
  const progress = age/b.flight;
  const pose = landed >= 0 ? 15 : progress < .19 ? 12 : progress < .55 ? 13 : 14;
  const turn = pose === 14 ? (progress-.55)*3.5-.45 : pose === 13 ? (progress-.36)*2.1 : 0;
  return { x,y,landed,turn,frame:pose+(b.high ? 16 : 0) };
}

export function advanceTumbles(s: Sim, dt: number) {
  // Only advance bodies that were already in flight at the start of the tick.
  const count = s.bursts.length;
  for (let i=0;i<count;i++) {
    const b=s.bursts[i];
    b.age+=dt;
    const p=tumblePose(b);
    if (p.landed>=0 && p.landed<dt && p.x<s.arena.width+18 && p.x>-18) {
      if (!s.events.includes("splat")) s.events.push("splat");
    }
    if (!b.high || b.spent || p.landed>=dt || b.age<80 || b.vy+g*b.age/1000<=0) continue;
    const other = s.runners.find(r=>!r.high && r.hp>0 && r.x<s.arena.width && Math.hypot(r.x-p.x,r.y-7-p.y)<43);
    if (!other) continue;
    b.spent=true;
    knockOut(s,other,true);
    s.events.push("double");
  }
  s.bursts = s.bursts.filter(b=>b.age<b.flight+rest);
}
