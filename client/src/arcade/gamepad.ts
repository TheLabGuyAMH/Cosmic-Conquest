import type { Controls } from "./controls";

// Standard browser layout. Use positions so the same prompts work on pads
// with different face lettering. The stick has a quiet centre and reaches
// running speed a little before the physical stop.
type Sample = { axes: readonly number[]; buttons: readonly { pressed: boolean }[] };

export function readPad(pad: Sample) {
  const pressed = (i: number) => !!pad.buttons[i]?.pressed;
  const x = pad.axes[0] || 0, y = pad.axes[1] || 0;
  const stick = Math.sign(x) * Math.min(1,Math.max(0,(Math.abs(x)-.2)/.68));
  const axis = pressed(14) || pressed(15) ? Number(pressed(15))-Number(pressed(14)) : stick;
  // Reserve lift drops for a deliberate vertical push. A diagonal runner
  // can still press the down button explicitly to leave a platform.
  const vertical = Math.max(.58, Math.abs(x)*1.16);
  return { axis, left: axis < -.55, right: axis > .55, down: pressed(13) || y > vertical,
    up: pressed(12) || y < -vertical, south: pressed(0), east: pressed(1), west: pressed(2),
    north: pressed(3), start: pressed(9) };
}

export type PadState = ReturnType<typeof readPad>;

// Ignore buttons held across a screen change. A press is latched until the
// fixed clock consumes it, while movement and jump height use held values.
export function edges(now: PadState, last: PadState) {
  return {
    confirm: now.south && !last.south,
    back: now.east && !last.east,
    card: now.west && !last.west,
    toggle: now.north && !last.north,
    start: now.start && !last.start,
    next: (now.right && !last.right) || (now.down && !last.down),
    previous: (now.left && !last.left) || (now.up && !last.up),
  };
}

export function drivePad(controls: Controls, now: PadState, press: ReturnType<typeof edges>) {
  controls.pad.axis = now.axis;
  controls.pad.drop = now.down;
  controls.pad.jump = now.south;
  controls.jump ||= press.confirm;
  controls.dash ||= press.back;
  controls.special ||= press.card;
  if (press.toggle) controls.autoFire = !controls.autoFire;
}
