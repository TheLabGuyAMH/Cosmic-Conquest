import type { Sim } from "../client/src/arcade/sim";
// The hunter can tune a single rescue satellite during the rival's broadcast.
// Dial, pointer and hit test all use the same travel. Let go off-station and the
// pointer stays put, ready for another turn before the fight starts.
const stations = [0.38, 0.6, 0.78, 0.48, 0.67];
export const bandwidth = 0.123;
export const shieldRecovery = 680;
export const demonstrationMs = 4200;
export const practiceMs = 3000;
export const releaseMs = 2520;
export function broadcastTime(age: number, checkpoint: number) {
  return checkpoint === 2 ? (age * demonstrationMs) / practiceMs : age;
}
export class Receiver {
  private position = 0;
  private held = false;
  readonly station: number;
  locked = false;
  constructor(world: number) {
    this.station = stations[world];
  }
  get needle() {
    return 1 - Math.abs(this.position - 1);
  }
  get aligned() {
    return Math.abs(this.needle - this.station) <= bandwidth;
  }
  turn(pressed: boolean, ms: number) {
    if (this.locked) return;
    if (pressed) this.position = (this.position + ms / 1450) % 2;
    if (!pressed && this.held && this.aligned) this.locked = true;
    this.held = pressed;
  }
  cancel() {
    this.held = false;
  }

  launchedAt = 0;
  spentAt = -Infinity;
  absorb(sim: Sim) {
    if (!this.locked || this.spentAt !== -Infinity) return false;
    this.spentAt = sim.t;
    // A floor-wide wave can keep touching for several frames. Use the normal
    // recovery clock, without knockback, damage or a point for a parry.
    sim.hero.hurtMs = shieldRecovery;
    sim.events.push("parry");
    return true;
  }
}
