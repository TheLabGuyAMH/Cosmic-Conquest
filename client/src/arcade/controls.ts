import type { ArcadeInput } from "./sim";

// What the hunter is pressing, from the on-screen pad and the keyboard. The page writes
// it, the fight reads it once per step. A tap between two frames is kept as a press
// until a step uses it, so a quick tap is never lost.
export interface Controls {
  left: boolean;
  right: boolean;
  // Keep controller, keyboard and touch holds independent.
  pad: { axis: number; jump: boolean; drop: boolean };
  keys: { left: boolean; right: boolean; drop: boolean };
  drop: boolean;
  jumpHeld: boolean;
  autoFire: boolean;
  jump: boolean;
  dash: boolean;
  special: boolean;
  paused: boolean;
}

export function createControls(): Controls {
  return {
    left: false,
    right: false,
    pad: { axis: 0, jump: false, drop: false },
    keys: { left: false, right: false, drop: false },
    drop: false,
    jumpHeld: false,
    autoFire: true,
    jump: false,
    dash: false,
    special: false,
    paused: false,
  };
}

// The input for one step; presses are used up by it.
export function takeInput(c: Controls): ArcadeInput {
  const manual = c.left || c.right || c.keys.left || c.keys.right;
  const input: ArcadeInput = {
    axis: manual ? undefined : c.pad.axis,
    left: c.left || c.keys.left,
    right: c.right || c.keys.right,
    fire: c.autoFire,
    jump: c.jump,
    jumpHeld: c.jumpHeld || c.pad.jump,
    drop: c.drop || c.keys.drop || c.pad.drop,
    dash: c.dash,
    special: c.special,
  };
  c.jump = c.dash = c.special = false;
  return input;
}

export function releaseAll(c: Controls) {
  c.pad.axis = 0;
  c.pad.jump = c.pad.drop = false;
  c.drop = c.keys.drop = c.jumpHeld = false;
  c.left = c.right = c.keys.left = c.keys.right = false;
  c.jump = c.dash = c.special = false;
}

// Arrows or WASD to run, Z (or up, W, space) to jump, X (or shift) to dash, V to fire a
// card, C to switch auto-fire, P or Escape to pause. Returns a function that stops
// listening.
export function listenToKeyboard(c: Controls, on: { pause: () => void; fireToggled: (on: boolean) => void }): () => void {
  const held = (e: KeyboardEvent, down: boolean): boolean => {
    switch (e.code) {
      case "ArrowDown":
      case "KeyS":
        c.keys.drop = down;
        return true;
      case "ArrowLeft":
      case "KeyA":
        c.keys.left = down;
        return true;
      case "ArrowRight":
      case "KeyD":
        c.keys.right = down;
        return true;
    }
    return false;
  };
  const onDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (held(e, true)) {
      e.preventDefault();
      return;
    }
    if (e.repeat) {
      if (["Space", "ArrowUp"].includes(e.code)) e.preventDefault();
      return;
    }
    switch (e.code) {
      case "KeyZ":
      case "ArrowUp":
      case "KeyW":
      case "Space":
        c.jump = c.jumpHeld = true;
        break;
      case "KeyX":
      case "ShiftLeft":
      case "ShiftRight":
        c.dash = true;
        break;
      case "KeyV":
        c.special = true;
        break;
      case "KeyC":
        c.autoFire = !c.autoFire;
        on.fireToggled(c.autoFire);
        break;
      case "KeyP":
      case "Escape":
        on.pause();
        break;
      default:
        return;
    }
    e.preventDefault();
  };
  const onUp = (e: KeyboardEvent) => {
    if (["KeyZ", "ArrowUp", "KeyW", "Space"].includes(e.code)) c.jumpHeld = false;
    if (held(e, false)) e.preventDefault();
  };
  // A key let go while the window is in the background never reports its release
  const onBlur = () => releaseAll(c);
  window.addEventListener("keydown", onDown);
  window.addEventListener("keyup", onUp);
  window.addEventListener("blur", onBlur);
  return () => {
    window.removeEventListener("keydown", onDown);
    window.removeEventListener("keyup", onUp);
    window.removeEventListener("blur", onBlur);
  };
}
