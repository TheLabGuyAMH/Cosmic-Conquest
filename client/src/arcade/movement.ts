import { plantFoot, takeStride } from "./stride";
import { homeMark } from "./crossing";
import { above, streetSpeed } from "./course";
export { above } from "./course";
import { ARCADE_HERO as H, ARCADE_STEP_MS as tick } from "@shared/arcade";
import type { ArcadeInput, Sim } from "./sim";

// Give steering back after 84 ms, even while the shoulders are still recovering.
export const RECOIL_MS = 205;
const seconds = tick / 1000;

export type Lift = {
  x: number; y: number; w: number; station?: number; px?: number; py?: number;
  spring?: { age: number; load: number; offset: number; rise: number };
  ferry?: { started?: number; impact: number; power: number; lean?: number };
};

// The street or rival supplies a fresh resting height every tick. Keep the
// spring velocity separate from that path so a bobbing lift alone never
// awards the second push. Powered cars already have their own suspension.
function settle(l: Lift) {
  const s = l.spring;
  if (!s) return;
  s.age += tick;
  if (s.age >= 825) {
    l.spring = undefined;
    return;
  }
  const offset = 12*s.load*Math.exp(-s.age/148)*Math.sin(s.age/48);
  s.rise = (s.offset-offset)/seconds;
  s.offset = offset;
  l.y += offset;
}

export function kick(l: Lift) {
  const s = l.spring;
  return s && s.age < 216 && s.rise > 18 ? Math.min(166, 62+1.1*s.rise) : 0;
}

// Keep the previous surface for swept collisions and transfer its displacement
// only to feet planted on it. Jumping up through a lift never carries the hunter.
export function beforeMove(sim: Sim) {
  const h = sim.hero;
  h.px = h.x;
  h.py = h.y;
  let ride: Lift | undefined;
  for (const l of sim.ledges) {
    l.px = l.x;
    l.py = l.y;
    if (h.grounded && above(h.x, l) && Math.abs(h.y + H.height - l.y) < .01) ride = l;
  }
  return ride;
}

// Reserve the tallest drawing and the score strip. A launch from the
// upper lift, including a parry or a recoil, still gets a natural apex.
export function launchVelocity(y: number, speed: number) {
  const room = Math.max(0, y + H.height - 142);
  return -Math.min(speed, Math.sqrt(2 * H.gravity * room));
}

// Gravity still shortens the jump when the button is released.
// After the shoulders turn past the takeoff pose the body keeps its
// angular momentum. Use the same clock for the visor, boots and tuck.
export function rollProgress(h: Sim["hero"], age = h.airMs, vy = h.vy) {
  if (h.spinSpeed) return Math.max(0,1+vy/h.spinSpeed);
  const cut = h.released;
  if (!cut) return 0;
  return cut.spin ? cut.rise+(age-cut.at)*H.gravity/(1000*cut.spin) : cut.rise;
}

function redirect(h:Sim["hero"],vy:number) {
  h.vy=vy;
  h.recoilMs=h.jumpBufferMs=h.coyoteMs=h.queuedDash=0;
  h.liftDrift=h.spinSpeed=h.dashMs=h.airMs=h.clearance=0;
  h.released=undefined;
  h.variableJump=false;
}

// Apply the impulse once, whether the star was in reach at input time
// or crossed into the palm during this tick. Never move the hunter twice.
export function rebound(h:Sim["hero"]) {
  const bounce=H.jumpVelocity*.87 + Math.min(74,Math.max(0,h.vy)*.14);
  redirect(h,launchVelocity(h.y,bounce));
}

export function moveHunter(sim: Sim, input: ArcadeInput, ride: Lift | undefined, parried: boolean, gravityScale = 1) {
  const { hero: h, arena: a } = sim;
  const grounded = h.grounded;
  for (const ledge of sim.ledges) settle(ledge);
  const dropping = !!ride && input.drop;
  h.hurtMs = Math.max(0, h.hurtMs - tick);
  h.recoilMs = Math.max(0, h.recoilMs - tick);
  h.landMs = Math.max(0, h.landMs - tick);
  h.dashCooldown = Math.max(0, h.dashCooldown - tick);
  h.coyoteMs = grounded ? 85 : Math.max(0, h.coyoteMs - tick);
  h.jumpBufferMs = input.jump ? 110 : Math.max(0, h.jumpBufferMs - tick);
  if (grounded) h.launchRun = Math.abs(h.stepTravel) > .01;
  if (ride && !dropping) {
    h.x += ride.x - ride.px!;
    h.y += ride.y - ride.py!;
  }
  if (parried) rebound(h);
  else if (dropping) {
    // A drop must clear even the first dip of the sprung roof.
    const down = ride?.ferry || ride?.spring ? Math.max(120, (ride.y-ride.py!)/seconds + 30) : 120;
    redirect(h,down);
  }
  const dir = input.axis ?? Number(input.right) - Number(input.left);
  h.brakeMs = Math.max(0, h.brakeMs-tick);
  if (grounded && !h.dashMs && dir*h.vx < -125) h.brakeMs = 88;
  if (dir) h.facing = dir > 0 ? 1 : -1;
  // Retain a tap in the final four ticks of recovery, including its
  // direction. Never replay a dash from before a parry or a drop.
  if (parried || dropping) h.queuedDash = 0;
  else if (input.dash && h.dashCooldown <= 4*tick) h.queuedDash = h.facing;
  if (h.queuedDash && !h.dashCooldown) {
    h.released = undefined;
    h.liftDrift = h.spinSpeed = h.brakeMs = 0;
    h.dashDir = h.queuedDash;
    h.queuedDash = 0;
    h.recoilMs = 0;
    h.dashMs = H.dashMs;
    h.dashCooldown = H.dashCooldownMs;
    h.vy = 0;
    h.variableJump = false;
    sim.events.push("dash");
  }
  // A tapped jump can push off the sliding boot after the first five
  // ticks. It costs the rest of the protected dash, including its glide.
  // Check actual support here, so leaving a ledge cannot buy an air jump.
  const push = grounded && h.jumpBufferMs>0 && h.dashMs>0 && h.dashMs<=H.dashMs-5*tick+.01;
  if (push) {
    h.dashMs = 0;
    h.launchRun = true;
  }
  if (h.jumpBufferMs > 0 && h.coyoteMs > 0 && !h.dashMs) {
    h.recoilMs = h.jumpBufferMs = h.coyoteMs = h.landMs = h.airMs = 0;
    // Inherit the lift's own motion, excluding the chase camera. A
    // sideways stick can still correct the landing, even against the lift.
    const rise = ride ? (ride.py! - ride.y) / seconds : 0;
    h.vy = launchVelocity(h.y, H.jumpVelocity + Math.max(-45,Math.min(45,rise)));
    if (ride && (sim.act === 2 || ride.ferry?.started !== undefined)) {
      const camera = sim.act === 2 ? 0 : streetSpeed(a.width);
      // A powered roof gives a running start. The shorter duelling lifts
      // leave more room to steer on the way down.
      const limit = ride.ferry ? Math.min(246, camera * 1.45) : 115;
      h.liftDrift = Math.max(-limit, Math.min(limit, (ride.x-ride.px!)/seconds + camera));
    }
    if (push) {
      // Transfer only the remaining slide speed. Reverse steering
      // sheds that extra velocity just as it does on a moving lift.
      const excess = Math.max(0,h.vx*h.dashDir-H.speed);
      h.vx -= h.dashDir*excess;
      h.liftDrift = Math.max(-216,Math.min(216,h.liftDrift+h.dashDir*Math.min(127,excess)));
    }
    const boost = ride && dir ? kick(ride) : 0;
    if (boost) {
      // Add to motion in the same direction only. The normal steering
      // rules below can cancel this immediately, including on a phone.
      const side = Math.sign(dir);
      h.liftDrift = side*Math.min(216,boost+Math.max(0,side*h.liftDrift));
      sim.events.push("spring");
    }
    // A low ceiling leaves room for a hop but not a full somersault.
    h.released = undefined;
    h.spinSpeed = h.vy <= -420 ? -h.vy : 0;
    h.brakeMs = 0;
    h.variableJump = true;
    sim.events.push("jump");
  }

  // Preserve the first 50 ms even on a tap. Bleed the excess lift over
  // four ticks, so the body keeps travelling as the knees unfold. A
  // second launch, parry, dash or impact clears this impulse immediately.
  if (h.variableJump && input.jumpHeld === false && h.airMs >= 50) {
    if (h.vy < -218) {
      const rise = h.spinSpeed ? 1 + h.vy/h.spinSpeed : 0;
      h.released = { rise, at:h.airMs, trim:(-175-h.vy)/4, spin:rise>=.43 ? h.spinSpeed : 0 };
      h.spinSpeed = 0;
    }
    h.variableJump = false;
  }
  if (h.released && h.airMs - h.released.at < 3.5*tick) h.vy += h.released.trim;
  const dashing = h.dashMs > 0;
  if (dashing) {
    // Fast attack, short coast, no jump in speed at the end.
    h.vx = h.dashDir * H.dashSpeed * (.44 + 1.04 * h.dashMs / H.dashMs);
    h.dashMs = Math.max(0, h.dashMs - tick);
    h.vy += H.gravity * .14 * seconds;
  } else {
    const wind = sim.projectiles.some(p => p.motion === "gust" && (p.age ?? 0) >= 0) ? 48 : 0;
    const target = dir * (input.drop && grounded ? H.speed * .38 : H.speed) - wind;
    const accel = (grounded ? 4500 : 3250) * seconds;
    if (h.recoilMs <= RECOIL_MS - 84) h.vx += Math.max(-accel, Math.min(accel, target - h.vx));
    if (gravityScale < 1) {
      // Water slows a held jump, but a downward stroke cuts through it.
      // Reserve the same headroom as a jump off the highest moving car.
      const room = Math.max(0, h.y + H.height - 142);
      const pull = input.drop ? 1.8 : input.jumpHeld ? gravityScale : (1 + gravityScale) / 2;
      h.vy = Math.max(h.vy, -Math.sqrt(2 * H.gravity * pull * room));
      h.vy = Math.min(input.drop ? 640 : 365, h.vy + H.gravity * pull * seconds);
    } else h.vy = Math.min(715, h.vy + H.gravity * seconds);
  }
  if (h.spinSpeed && h.vy >= -.64*h.spinSpeed && h.vy-H.gravity*seconds < -.64*h.spinSpeed)
    sim.events.push("swish");
  if (h.liftDrift * dir < 0) h.liftDrift = 0;
  // The lift already moved a planted foot this tick.
  h.x += (h.vx + (ride ? 0 : h.liftDrift)) * seconds;
  h.liftDrift = Math.sign(h.liftDrift)*Math.max(0,Math.abs(h.liftDrift)-480*seconds);
  h.y += h.vy * seconds;
  // During a pass, the rival can cross the hunter without pushing them.
  const wing = sim.crossing ? homeMark(a.width) : a.boss.x;
  const right = (sim.act < 2 ? a.width * .76 : wing - 26) - H.width;
  // Leave room for the trailing boot and scarf during a reversal.
  const left = a.width > 400 ? 36 : 33;
  if (h.x < left || h.x > right) {
    h.x = Math.max(left, Math.min(right, h.x));
    h.vx = h.liftDrift = 0;
  }
  let floor = a.ground;
  let support: Lift | undefined;
  for (const l of sim.ledges) {
    if (!above(h.x, l) || (input.drop && l === ride)) continue;
    // Sweep both surfaces. A rising lift can catch a slow, still-rising
    // boot. A descending one cannot hit the hunter from below.
    if (h.py + H.height <= (l.py ?? l.y) + .01 && h.y + H.height >= l.y && l.y < floor) {
      floor = l.y;
      support = l;
    }
  }
  h.grounded = h.y + H.height >= floor;
  const landed = h.grounded && !grounded;
  if (h.grounded) {
    h.liftDrift = 0;
    if (landed) h.recoilMs = 0;
    if (landed && h.airMs > 80) {
      const surfaceSpeed = support ? (support.y - (support.py ?? support.y))/seconds : 0;
      h.landingSpeed = Math.max(0,h.vy - surfaceSpeed);
      h.landMs = 95;
      if (h.landingSpeed > 180) {
        if (support && !support.ferry) {
          support.spring = {age:0, load:Math.min(1,h.landingSpeed/550),
            offset:support.spring?.offset ?? 0, rise:0};
        }
        sim.events.push("land");
      }
    }
    if (support?.ferry && support.ferry.started === undefined) {
      support.ferry.started = sim.travelMs;
      support.ferry.impact = Math.min(1, Math.max(.25, h.vy / 425));
      sim.events.push("ferry");
    }
    h.guardMs = h.parryMs = h.withdrawMs = 0;
    h.y = floor - H.height;
    h.released = undefined;
    h.vy = h.airMs = h.spinSpeed = 0;
    h.variableJump = false;
  } else h.airMs += tick;
  // A tucked hunter leaves clear air under the boots. Keep the contact
  // plane for landing, but exclude that space from incoming attacks.
  if (!h.parryMs) h.contact = undefined;
  const turn = rollProgress(h);
  const unfold = h.released && !h.released.spin ? Math.max(0, 1-(h.airMs-h.released.at)/115) : 1;
  h.clearance = h.parryMs ? 0 :
    18*Math.sin(Math.PI*Math.max(0,Math.min(1,(turn-.1)/.94)))**2*unfold;
  const duck = input.drop && floor === a.ground && h.grounded && !h.dashMs && !h.recoilMs;
  h.previousDuck = h.duckMs;
  h.duckMs = duck ? Math.min(100,h.duckMs+tick)
    : !h.grounded || h.dashMs || h.recoilMs ? 0 : h.duckMs < tick+.01 ? 0 : h.duckMs-tick;
  // Measure the actual displacement after clipping at the edge of the
  // arena, relative to the surface supporting the foot, not the camera.
  h.stepTravel = 0;
  if (h.grounded && !dashing) {
    const carried = support ? support.x - (support.px ?? support.x) :
      sim.act < 2 ? -streetSpeed(a.width)*seconds : 0;
    if (landed && h.landMs) plantFoot(sim, h.x-h.px-carried);
    takeStride(sim,h.x-h.px-carried);
  }
}
