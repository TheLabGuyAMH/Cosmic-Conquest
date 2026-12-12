import type { ArcadeAttack } from "@shared/arcade";
import type { Projectile, Sim } from "./sim";

// The last round changes the safe part of the stage. A negative age is
// visible lead time. The same geometry drives both the warning and contact.
export function releaseFinale(sim: Sim, attack: ArcadeAttack, n: number, speed: number) {
  const { arena: a, hero: h } = sim;
  const wide = a.width > 400;
  const make = (x: number,y: number,delay: number): Projectile => ({
    x,y,px:x,py:y,vx:0,vy:0,r:0,pink:false,age:-delay,motion:attack.kind,base:n,
  });
  switch (attack.kind) {
    case "broil": {
      // Light the grills successively from the right. One lift clears them all.
      const count = wide ? 6 : 4;
      const step = (a.boss.x - 9) / count;
      for (let i=0;i<count;i++) {
        const w = step - 5;
        const p = make(10+(count-1-i)*step,a.ground,340 + i*1000*step/speed);
        sim.projectiles.push({ ...p,w,h:0 });
      }
      break;
    }
    case "express": {
      // The mail cart runs the rails, then a second one arrives from behind.
      const w = wide ? 88 : 67;
      const x = n ? 1-w : a.boss.x - 12;
      sim.projectiles.push({ ...make(x,a.ground-w*.39,n ? 690 : 360),
        vx:(n ? 1 : -1)*speed*(wide ? 1 : .74), w, h:w*.39 });
      break;
    }
    case "searchlight": {
      // The spot follows briefly before it locks. The bell then drops and skips.
      const p = make(h.x+11,62,940);
      sim.projectiles.push({ ...p,r:19,base:speed });
      break;
    }
    case "rewind": {
      // The gears brake at different marks, hold, then retrace their arcs.
      for (let i=0;i<3;i++) {
        const p = make(a.boss.x-12, a.ground-32-73*i, 160+i*84);
        sim.projectiles.push({ ...p, r:15, center:p.x,startY:p.y,base:i, pink:i===1,
          vx:-speed*(wide ? 1 : .51) });
      }
      break;
    }
    case "flood":
      // The highest foam stays below the lowest lift at the bottom of its orbit.
      sim.projectiles.push({ ...make(0,a.ground,520),w:a.width,h:0,base:speed });
      break;
    default: return false;
  }
  if (!n) sim.events.push("finale");
  return true;
}

export function advanceFinale(p: Projectile, sim: Sim, dt: number) {
  const t = p.age!/1000;
  const { ground, width } = sim.arena;
  // Remove a spent hazard through the ordinary stage bounds.
  const retire = () => { p.y = ground + 200; };
  switch (p.motion) {
    case "broil":
    case "flood": {
      if (t < 0) return true;
      const flood = p.motion === "flood";
      const life = flood ? .9 + 78/p.base! : .69;
      if (t >= life) retire();
      else {
        const v = Math.min(1,t/(flood ? .32 : .13),(life-t)/.24);
        p.h = (flood ? 48 : 51) * v * v * (3 - 2*v);
        p.y = ground - p.h;
      }
      return true;
    }
    case "express":
      if (t >= 0) p.x += p.vx*dt;
      if (p.x < -p.w! || p.x > width) retire();
      return true;
    case "searchlight": {
      if (t < -.58) p.x += Math.max(-2,Math.min(2,sim.hero.x+11-p.x));
      if (t < 0) return true;
      p.vy += (p.base! + 940)*dt;
      p.y += p.vy*dt;
      p.x += p.vx*dt;
      if (p.y >= ground-p.r && p.vy > 0) {
        p.y = ground-p.r;
        if (!p.vx) {
          p.vx = p.x < width*.34 ? 205 : -205;
          p.vy = -407;
        } else retire();
      }
      return true;
    }
    case "rewind": {
      if (t < 0) return true;
      const turn = 1.34;
      const u = Math.min(1,t/turn);
      const v = Math.min(1,Math.max(0,(t-turn-.27)/turn));
      p.x = p.center! + p.vx * (1-.1*p.base!) * (Math.sin(Math.PI*u/2)-1+Math.cos(Math.PI*v/2));
      p.y = p.startY! - (p.base! === 2 ? -1 : 1)*35*Math.sin(Math.PI*(u+v)/2);
      if (v === 1) retire();
      return true;
    }
    default: return false;
  }
}
