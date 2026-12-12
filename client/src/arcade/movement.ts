import { takeStride } from "./stride";
import { homeMark } from "./crossing";
import { streetSpeed } from "./course";
import { ARCADE_HERO as H, ARCADE_STEP_MS as tick } from "@shared/arcade";
import type { ArcadeInput, Sim } from "./sim";

const seconds = tick / 1000;

export type Lift = { x: number; y: number; w: number; station?: number; px?: number; py?: number };

// The airborne forward boot extends past the narrower damage box.
const above = (x: number, l: Lift) => x + H.width + 7 > l.x && x - 4 < l.x + l.w;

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

export function moveHunter(sim: Sim, input: ArcadeInput, ride: Lift | undefined, parried: boolean) {
  const { hero: h, arena: a } = sim;
  const grounded = h.grounded;
  const dropping = !!ride && input.drop;
  h.hurtMs = Math.max(0, h.hurtMs - tick);
  h.recoilMs = Math.max(0, h.recoilMs - tick);
  h.landMs = Math.max(0, h.landMs - tick);
  h.dashCooldown = Math.max(0, h.dashCooldown - tick);
  h.coyoteMs = grounded ? 85 : Math.max(0, h.coyoteMs - tick);
  h.jumpBufferMs = input.jump ? 110 : Math.max(0, h.jumpBufferMs - tick);
  if (ride && !dropping) {
    h.x += ride.x - ride.px!;
    h.y += ride.y - ride.py!;
  }
  if (dropping || parried) {
    h.jumpBufferMs = h.coyoteMs = 0;
    h.vy = parried ? launchVelocity(h.y, H.jumpVelocity * .87) : 120;
    h.spinSpeed = h.dashMs = h.airMs = 0;
    h.variableJump = false;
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
    h.spinSpeed = h.brakeMs = 0;
    h.dashDir = h.queuedDash;
    h.queuedDash = 0;
    h.dashMs = H.dashMs;
    h.dashCooldown = H.dashCooldownMs;
    h.vy = 0;
    h.variableJump = false;
    sim.events.push("dash");
  }
  if (h.jumpBufferMs > 0 && h.coyoteMs > 0 && !h.dashMs) {
    h.jumpBufferMs = h.coyoteMs = h.landMs = h.airMs = 0;
    h.vy = launchVelocity(h.y, H.jumpVelocity);
    // A low ceiling leaves room for a hop but not a full somersault.
    h.spinSpeed = h.vy <= -420 ? -h.vy : 0;
    h.brakeMs = 0;
    h.variableJump = true;
    sim.events.push("jump");
  }

  // A short launch impulse survives a one-frame tap. Releasing trims only
  // the rising part of that jump, never a parry or a knockback.
  if (h.variableJump && input.jumpHeld === false && h.airMs >= 50) {
    if (h.vy < -218) h.spinSpeed = 0;
    h.vy = Math.max(h.vy, -218);
    h.variableJump = false;
  }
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
    if (h.recoilMs <= 0) h.vx += Math.max(-accel, Math.min(accel, target - h.vx));
    h.vy = Math.min(715, h.vy + H.gravity * seconds);
  }
  h.x += h.vx * seconds;
  h.y += h.vy * seconds;
  // During a pass, the rival can cross the hunter without pushing them.
  const wing = sim.crossing ? homeMark(a.width) : a.boss.x;
  const right = (sim.act < 2 ? a.width * .76 : wing - 26) - H.width;
  // Leave room for the trailing boot and scarf during a reversal.
  const left = a.width > 400 ? 36 : 33;
  if (h.x < left || h.x > right) {
    h.x = Math.max(left, Math.min(right, h.x));
    h.vx = 0;
  }
  let floor = a.ground;
  for (const l of sim.ledges) {
    if (!above(h.x, l) || (input.drop && l === ride)) continue;
    if (h.py + H.height <= (l.py ?? l.y) + .01 && h.y + H.height >= l.y && h.vy >= 0)
      floor = Math.min(floor, l.y);
  }
  h.grounded = h.y + H.height >= floor;
  if (h.grounded) {
    if (!grounded && h.airMs > 80 && (h.spinSpeed || h.vy > 180)) {
      // A lift just under the apex catches a roll softly. Finish the
      // landing drawings there without playing a hard impact.
      h.landMs = 95;
      if (h.vy > 180) sim.events.push("land");
    }
    h.guardMs = h.parryMs = 0;
    h.y = floor - H.height;
    h.vy = h.airMs = h.spinSpeed = 0;
    h.variableJump = false;
  } else h.airMs += tick;
  const duck = input.drop && floor === a.ground && h.grounded && !h.dashMs && !h.recoilMs;
  h.duckMs = duck ? h.duckMs + tick : 0;
  // Measure the actual displacement after clipping at the edge of the
  // arena, relative to the surface supporting the foot, not the camera.
  h.stepTravel = 0;
  if (h.grounded && !dashing && !h.duckMs) {
    const carried = ride && ride.y === floor ? ride.x - ride.px! :
      sim.act < 2 && floor === a.ground ? -streetSpeed(a.width)*seconds : 0;
    takeStride(sim,h.x-h.px-carried);
  }
}
