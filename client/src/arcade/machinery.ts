import type { ArcadeAttack } from "@shared/arcade";
import type { Projectile, Sim } from "./sim";

// The visible core is 82 pixels tall on a 144-pixel transparent tile.
// Exclude the outer licks of flame, trolley handle and foam from contact.
export function obstacleWidth(world: number, height: number) {
  return Math.round(height*[1.16,.86,.69,.96,1.1][world]);
}

export function rollingFrame(p: Projectile, world: number, x: number, age: number) {
  const h = p.h!;
  const time = Math.max(0,age);
  const beat = Math.floor(time/[68,76,102,110,92][world]);
  const index = world === 3 ? (p.base ?? 0)%4
    : world === 4 || world === 2 ? [0,1,2,3,2,1][beat%6] : beat%4;
  // A cog travels one circumference per revolution. Each of the other
  // hazards is drawn in four stages of a flame, rattle, swing or curl.
  return { frame:world*4+index, size:h*144/82, angle:world===3 ? 2*x/h : 0 };
}

// A negative age marks a safe warning. Clearing a round clears its hazards.
export function releaseMachine(sim: Sim, attack: ArcadeAttack, n: number, speed: number) {
  const { arena: a, hero, projectiles, phase } = sim;
  const x = a.boss.x - 12;
  const y = a.boss.y + a.boss.h + 26;
  const aim = hero.x + 11;
  const make = (cx: number, cy: number, r: number, vx: number, vy: number, age = 0): Projectile =>
    ({ motion: attack.kind, age, warningMs: age < 0 ? -age : undefined, x: cx, y: cy, px: cx, py: cy, vx, vy, r, pink: false, base: n });
  switch (attack.kind) {
    case "griddle": {
      // A hot griddle wheel drops, rolls under the hunter, then hops the curb.
      const wheel = make(x, y, 20, -speed, -132);
      wheel.base = 0;
      projectiles.push(wheel);
      break;
    }
    case "chute": {
      // Out-of-order parcels fall in a staircase. Always leave one bay open.
      const count = a.width > 400 ? 5 : 3;
      const bay = (a.boss.x - 18) / count;
      const gap = (Math.floor((aim - 18) / bay) + 1 + n) % count;
      for (let i = 0; i < count; i++) {
        if (i !== gap) projectiles.push(make(18 + (i + .5) * bay, 65, 21, 0, 0, -715 - i * 100));
      }
      break;
    }
    case "return": {
      // A diving bell banks at the left edge and returns through the high lane.
      const bell = make(x, y, 18, -speed, 0);
      bell.base = x;
      bell.startY = y;
      projectiles.push(bell);
      break;
    }
    case "pendulum": {
      // The arm and pivot are scenery. The two cogs at its ends can hit.
      const start = Math.max(132, x - 34);
      for (const side of [0, Math.PI]) {
        const cog = make(start, a.ground - 87, 17, -speed, 0);
        cog.base = side;
        cog.center = start;
        projectiles.push(cog);
      }
      break;
    }
    case "blowhole": {
      // Lock once, then shoot a plume from that vent with a real climb and fall.
      const vent = make(aim, a.ground, 17, 0, -speed, -780);
      vent.center = aim;
      vent.base = phase === 3 ? 165 : 101;
      projectiles.push(vent);
      break;
    }
    default: return false;
  }
  if (!n) sim.events.push("machine");
  return true;
}

export function advanceMachine(p: Projectile, ground: number, dt: number, age: number) {
  switch (p.motion) {
    case "griddle":
      p.vy += 940 * dt;
      if (p.y >= ground - p.r) {
        p.y = ground - p.r;
        p.vy = p.base === 0 ? -285 : 0;
        p.base = 1;
      }
      break;
    case "chute":
      p.vy = Math.min(525, p.vy + 1160 * dt);
      break;
    case "return": {
      if (p.x < 22 && p.vx < 0) p.vx *= -1;
      const top = Math.max(1, p.base! - 22);
      p.y = ground - 81 + 52 * Math.sin((p.vx < 0 ? 1 : -1) * Math.PI * (p.x - 22) / top);
      break;
    }
    case "pendulum": {
      const angle = p.base! + 3.4 * age;
      p.center! += p.vx * dt;
      p.x = p.center! + Math.cos(angle) * 65;
      p.y = ground - 87 + Math.sin(angle) * 65;
      if (p.center! < -85) p.x = -200;
      break;
    }
    case "blowhole": {
      const height = Math.min(p.base!, -p.vy * age, -p.vy * (1.06 - age));
      p.w = 30;
      p.h = Math.max(0, height);
      p.x = p.center! - p.w / 2;
      p.y = height < 0 ? ground + 200 : ground - height;
    }
  }
}
