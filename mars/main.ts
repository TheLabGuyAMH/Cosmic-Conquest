import { Stage } from "./paint";
import { Sound, type Bank } from "./audio";
import { Episode, type Edition, actions, cargo, names, lanes } from "./episode";
import { readPad, edges } from "../client/src/arcade/gamepad";
import { ARCADE_STEP_MS, type ArcadeMode } from "../shared/arcade";
import type { ArcadeBoss } from "../shared/arcade";

declare const MEDIA: { edition: Edition; art: Bank; audio: Bank; boss: ArcadeBoss };
const k = MEDIA.edition;
const matched = location.hash === "#matched",
  rules = matched ? "A" : k;
const canvas = document.querySelector("canvas")!,
  c = canvas.getContext("2d", { alpha: false })!;
const screenReader = document.getElementById("access")!;
const art: Record<string, HTMLImageElement> = {};
const page = new Stage(c, art, k);
const { paper, ink, red, gold, ice, title } = page;
const box = page.box.bind(page),
  txt = page.text.bind(page);
const recording = Boolean((window as any).__screening);
const sound = new Sound(MEDIA.audio, recording);
const wide = () => page.w > 400;
let w = 640,
  H = 360,
  mid = 320;
type Scene = "title" | "inspect" | "switch" | "brief" | "play" | "result";
let scene: Scene = "title",
  episode: Episode,
  mode: ArcadeMode = "normal",
  now = 0,
  entered = 0,
  end = 0;
let paused = false,
  muted = false,
  auto = true,
  starting = false,
  selection = 0;
let seen = 0,
  parcel = -1,
  errorText = "",
  routed = false,
  track = 0,
  reading = -1;
let announcement = "",
  score = 0,
  high = 0;
const modeKey = () => "cc-mars-1-" + k + "-" + rules + "-" + mode;
const standard = () => (wide() ? 360 : 540);
function resize() {
  if (scene !== "play") {
    w = page.w = innerWidth / innerHeight >= 1.23 ? 640 : 360;
    mid = w / 2;
    H = page.h = standard();
    canvas.width = w * 2;
    canvas.height = H * 2;
    c.scale(2, 2);
  }
  const factor = Math.min(innerWidth / w, innerHeight / H);
  canvas.style.width = w * factor + "px";
  canvas.style.height = H * factor + "px";
}
type Btn = { id: string; x: number; y: number; w: number; h: number; label: string };
let buttons: Btn[] = [],
  hover = "",
  keyboard = false;
function button(
  id: string,
  label: string,
  x: number,
  y: number,
  bw: number,
  bh = 32,
  hot = false,
  small = 13,
) {
  const active = hover === id || (keyboard && selection === buttons.length);
  buttons.push({ id, label, x, y, w: bw, h: bh });
  const r = k === "B" ? 1 : 5;
  box(x - 1, y - 1, bw + 2, bh + 4, active ? ice : "#0008", r);
  box(x, y, bw, bh, active ? paper : hot ? gold : ink, r);
  txt(
    label,
    x + bw / 2,
    y + bh / 2 + 1,
    hot && small === 13 ? 17 : small,
    hot || active ? ink : paper,
    "center",
    hot ? title : "Space",
    bw - 9,
  );
}
function para(str: string, x: number, y: number, width: number, size = 13, color = paper) {
  c.font = "600 " + size + "px Space";
  const lines: string[] = [];
  let line = "";
  for (const word of str.split(" ")) {
    if (line && c.measureText(line + " " + word).width > width) {
      lines.push(line);
      line = "";
    }
    line += (line ? " " : "") + word;
  }
  lines.push(line);
  lines.forEach((l, i) => txt(l, x, y + i * size * 1.34, size, color, "center", "Space", width));
}
function change(to: Scene) {
  scene = to;
  selection = 0;
  hover = "";
  keyboard = false;
  entered = now;
  errorText = "";
  if (to !== "play") resize();
  if (to === "result") {
    score = episode.score();
    const victory = episode.sim.over === "won";
    sound.play(now, "intro", 0.13);
    if (victory) sound.play(now, "wrap", 0.79);
    try {
      high = Number(localStorage.getItem(modeKey())) || 0;
      if (victory && score > high) {
        high = score;
        localStorage.setItem(modeKey(), String(score));
      }
    } catch {
      high = 0;
    }
  }
  draw();
}
function start() {
  resize();
  episode = new Episode(MEDIA.boss, rules, mode, wide(), routed);
  paused = false;
  end = 0;
  held.clear();
  taps.clear();
  touch.clear();
  sound.play(now, "chase", 0.31);
  change("play");
}
function face() {
  const strip = scene === "result" && episode.sim.over === "won" ? 0 : 2;
  const top = wide() ? H : 265;
  page.cover(0, 0, w, top, strip);
  const grad = c.createLinearGradient(0, top * 0.27, 0, top);
  grad.addColorStop(0, "#0000");
  grad.addColorStop(0.73, ink + "c9");
  grad.addColorStop(1, ink);
  c.fillStyle = grad;
  c.fillRect(0, 0, w, top);
  if (!wide()) box(0, top, w, H - top, ink);
  const l = wide() ? 20 : 12;
  box(l, 13, wide() ? 195 : 170, 24, ink, 2);
  txt("COSMIC CONQUEST   /   " + k, l + (wide() ? 97 : 85), 25, wide() ? 13 : 11, gold);
  box(w - l - 109, 13, 109, 24, red, 2);
  txt("MARS   •   2:10", w - l - 55, 25, 12, "#fff");
  const won = scene === "result" && episode.sim.over === "won";
  const y = wide() ? 196 : 231;
  let headline = scene === "result" ? (won ? "Rain on Mars!" : "Train departed") : "Return to Sender";
  txt(headline, mid + 2, y + 3, wide() ? 56 : 42, red, "center", title, w - 24);
  txt(headline, mid, y, wide() ? 56 : 42, paper, "center", title, w - 24);
  if (scene === "title") {
    txt(
      names[k] + (matched ? "  /  Matched rules" : "  /  Edition " + k),
      mid,
      y + 39,
      17,
      gold,
      "center",
      k === "B" ? "Space" : "Ink",
    );
    para(
      "Quill hid a stolen Rain-Maker in the mail. Find it before the Phobos express leaves.",
      mid,
      y + 68,
      w - 36,
      wide() ? 12 : 15,
    );
    const by = wide() ? 285 : 400;
    button("go", starting ? "Tuning in…" : "Play  ▶", mid - 66, by, 132, 37, true);
    button("mode", mode === "easy" ? "Easy  ↔" : "Normal  ↔", mid - 165, by, 91, 37);
    button("audio", muted ? "Muted" : "Sound on", mid + 74, by, 91, 37);
    txt(
      "Enter to play   •   M for sound   •   R Reduced motion " + (page.reduce ? "on" : "off"),
      mid,
      wide() ? 343 : 472,
      11,
      paper,
    );
    if (!wide()) txt("Touch any control to use it", mid, 500, 12);
  } else {
    const sim = episode.sim;
    txt(
      won ? "Ares Valley gets its water back." : "Quill got away with the shipment.",
      mid,
      y + 41,
      15,
      gold,
    );
    txt(
      sim.stats.cleared +
        " parcels   /   " +
        episode.drains +
        " cloudbursts   /   " +
        score.toLocaleString("en-US") +
        " pts",
      mid,
      y + 66,
      14,
    );
    const by = wide() ? 285 : 390;
    button("again", won ? "Play again" : "Retry chase", mid - 152, by, 147, 37, true);
    button("menu", "Title screen", mid + 5, by, 147, 37);
    txt(
      high
        ? "Best win   " + high.toLocaleString("en-US")
        : "Jump the carts. Dash through a hit. Keep firing.",
      mid,
      wide() ? 342 : 455,
      12,
    );
  }
}
function caseFile() {
  page.landscape(page.reduce ? 0 : now * 0.25, 1);
  box(0, 0, w, H, ink + "72");
  const switches = scene === "switch",
    p = wide() ? 16 : 10;
  box(0, 0, w, wide() ? 85 : 123, ink);
  txt(
    switches ? "The freight switch" : "Which crate holds the rain?",
    mid,
    wide() ? 24 : 31,
    wide() ? 28 : 25,
    gold,
    "center",
    title,
  );
  para(
    switches
      ? "The blue seal is on the local line. Choose the siding that can carry 410 lb without leaving Mars."
      : "A Rain-Maker weighs 410 lb and leaks water. Inspect the freight, then tag the shipment.",
    mid,
    wide() ? 51 : 67,
    w - 42,
    13,
  );
  const gap = 8,
    bw = (w - p * 2 - 2 * gap) / 3,
    top = wide() ? 107 : 161;
  for (let j = 0; j < 3; j++) {
    const x = p + j * (bw + gap),
      mx = x + bw / 2;
    const pick = (switches ? track : reading) === j;
    box(x, top, bw, wide() ? 96 : 121, pick ? gold : paper, 4);
    box(x + 4, top + 4, bw - 8, wide() ? 88 : 113, ink, 2);
    txt(
      switches ? ["Local • 450", "Local • 200", "Phobos • 500"][j] : "LOT 0" + (j + 1),
      mx,
      top + 16,
      11,
      pick ? gold : paper,
      "center",
      "Space",
      bw - 12,
    );
    if (!switches) {
      if (j === 1 && seen & 2) page.prop(false, mx, top + (wide() ? 66 : 84), wide() ? 85 : 92);
      else page.cel("troupe-1", [0, 8, 10][j], mx, top + (wide() ? 44 : 55), wide() ? 50 : 69);
    } else {
      const yy = top + (wide() ? 46 : 58);
      for (let m = -1; m <= 1; m += 2) box(mx + m * 13 - 1, yy - 15, 3, 32, j === 1 ? red : ice);
      for (let m = -1; m <= 1; m++) box(mx - 19, yy + m * 11, 38, 3, paper);
    }
    button(
      "pick" + j,
      switches ? lanes[j] : seen & (1 << j) ? cargo[j][1] : "Inspect",
      x + 4,
      top + (wide() ? 68 : 86),
      bw - 8,
      wide() ? 28 : 36,
      pick,
      13,
    );
    buttons.push({ id: "pick" + j, label: "", x, y: top, w: bw, h: wide() ? 68 : 86 });
  }
  const y = wide() ? 220 : 308;
  box(p, y, w - 2 * p, H - y - 12, ink, 5);
  txt(
    errorText || (switches ? "Route the Rain-Maker" : reading < 0 ? "Freight manifest" : cargo[reading][0]),
    mid,
    y + 21,
    16,
    gold,
    "center",
    title,
  );
  para(
    switches
      ? "Choose a track, then pull the switch."
      : reading < 0
        ? "Pick a parcel to read its inspection slip."
        : cargo[reading][2],
    mid,
    y + 46,
    w - p * 2 - 18,
    13,
  );
  const by = wide() ? 286 : 430;
  if (switches || reading >= 0)
    button("tag", switches ? "Pull switch" : "Tag lot 0" + (reading + 1), mid - 82, by, 164, 33, true);
  if (!wide()) txt("Tap a different lot or line to change it.", mid, 488, 12);
  txt(
    switches ? "A wrong turn sends the freight away." : "1, 2, 3 to inspect   •   Enter to tag",
    mid,
    H - 25,
    11,
  );
}
function briefing() {
  page.landscape(page.reduce ? 0 : now / 2, 1);
  page.prop(true, mid + (wide() ? 95 : 60), wide() ? 143 : 172, wide() ? 304 : 224);
  page.prop(false, mid - (wide() ? 154 : 105), wide() ? 143 : 172, wide() ? 205 : 127);
  const y = wide() ? 151 : 191;
  box(0, y, w, H - y, ink);
  txt(routed ? "The 2:10 to Phobos" : "Freight diverted!", mid, y + 23, 26, gold, "center", title);
  para(
    routed
      ? actions[rules]
      : "No water trap this time. Reroute the crate or take Quill on with your blaster.",
    mid,
    y + 51,
    w - 34,
    14,
  );
  para(
    "Jump the carts. " +
      (auto ? "Fire is automatic." : "Hold Z or Fire to shoot.") +
      " Tap Jump again at a pink star to catch it.",
    mid,
    y + (wide() ? 89 : 123),
    w - 28,
    12,
  );
  const by = H - (wide() ? 73 : 129);
  button("ride", "Board train  ▶", mid - 80, by, 160, 35, true);
  if (!routed) button("rewire", "Reroute", mid - 167, by, 82, 35);
  button("auto", auto ? "Auto on" : "Auto off", mid + 86, by, 82, 35);
  para(
    "← → Move   ↓ Duck   Space Jump   Shift Dash   X Card   Z Fire   P Pause",
    mid,
    H - (wide() ? 19 : 65),
    w - 14,
    11.6,
  );
}
function play() {
  const e = episode,
    s = e.sim,
    a = s.arena;
  if (s.reel && !paused) {
    page.cover(0, 0, w, H, s.act);
    box(0, H - 104, w, 104, ink);
    txt(s.act === 1 ? "Next stop • Freight depot" : "Rigby Quill", mid, H - 76, 24, gold, "center", title);
    para(
      s.act === 1
        ? "The mail has legs. Watch for the wheels!"
        : routed
          ? actions[rules]
          : "The switch is open. Keep firing!",
      mid,
      H - 48,
      w - 32,
      13,
    );
    button("skip", "Skip", w - 66, 9, 57, 28);
    return;
  }
  if (!wide()) {
    box(0, 0, w, H, ink);
  }
  page.battle(e, end);
  const hud = wide() ? 38 : 43;
  box(0, 0, w, hud, ink);
  const width = wide() ? 111 : 82;
  txt("HUNTER  " + s.hero.hp, 10, 11, 10.5, gold, "left");
  for (let i = 0; i < e.hearts; i++)
    box(10 + (i * width) / e.hearts, 21, width / e.hearts - 1.5, 7, i < s.hero.hp ? red : "#756766", 1);
  const pct = s.act === 2 ? s.bossHp / s.bossMaxHp : s.travelMs / 11000;
  const wid = wide() ? 217 : 136;
  txt(
    s.act === 2 ? "QUILL   /   " + s.phase + " OF 3" : s.act === 1 ? "FREIGHT DEPOT" : "ARES VALLEY",
    mid,
    11,
    10.5,
  );
  box(mid - wid / 2, 21, wid, 7, "#6a584a", 1);
  box(mid - wid / 2, 21, wid * Math.max(0, pct), 7, ice, 1);
  button("pause", "Ⅱ", w - 43, 4, 35, 27, false, 16);
  if (wide()) button("audio", muted ? "Off" : "Sound", w - 110, 4, 60, 27, false, 11);
  txt("♠ " + s.meter, w - (wide() ? 143 : 70), 17, 14, gold);
  const cue = s.cue || (e.noteMs > 0 && e.flash) || "";
  if (cue) {
    const d = Math.min(w - 12, Math.max(114, cue.length * 7.5 + 25));
    box(mid - d / 2, hud, d, 24, s.cue ? gold : ink, 4);
    txt(cue, mid, hud + 12, 13, s.cue ? ink : ice, "center", "Space", d - 9);
  }
  if (e.open && s.act === 2) {
    const p = s.projectiles.find(
      (p) => p.motion === "stamp" && p.y < a.ground - 12 && Math.abs(p.x - e.seal) < 29,
    );
    const label = p
      ? rules === "C"
        ? Math.max(0, -p.age!) + ((a.ground - 12 - p.y) * 1000) / p.vy < 470
          ? "DASH NOW"
          : "WAIT"
        : "MOVE!"
      : "BAIT";
    const y = a.ground + 1;
    box(e.seal - 30, y, 60, 15, ink, 3);
    txt(label, e.seal, y + 8, 10, ice);
  }
  if (!wide() || navigator.maxTouchPoints > 0) {
    const by = wide() ? H - 38 : H - 69;
    const bw = wide() ? 53 : 48;
    ["left", "right", "down", "dash", "jump", "card"].forEach((id, i) => {
      button(
        id,
        ["◀", "▶", "▼", "Dash", "Jump", "Card"][i],
        i < 3 ? 6 + (bw + 6) * i : w - (bw + 6) * (6 - i),
        by,
        bw,
        wide() ? 33 : 55,
        i >= 3,
        13,
      );
    });
    if (!wide()) {
      txt(
        s.act === 2
          ? routed
            ? actions[rules].split(".")[0]
            : "Keep firing!"
          : "Jump the carts. Catch pink stars.",
        mid,
        400,
        12,
        paper,
      );
      button("audio", muted ? "Muted" : "Sound", 8, 420, 72, 30);
      button("auto", auto ? "Auto fire" : "Manual", w - 96, 420, 88, 30);
    }
    if (!auto) button("fire", "Fire", mid - 28, by - 40, 56, 34, true);
  } else
    txt(
      "← → Move     ↓ Duck     Space Jump     Shift Dash     X Card     Z Fire     F Auto " +
        (auto ? "on" : "off") +
        "     P Pause",
      mid,
      H - 18,
      11.5,
    );
  if (paused) {
    buttons = [];
    box(0, 0, w, H, "#081221d4");
    txt("Train held", mid, H / 2 - 82, 36, gold, "center", title);
    button("pause", "Resume", mid - 73, H / 2 - 43, 146, 34, true);
    button("again", "Restart", mid - 73, H / 2, 146);
    button("menu", "Title screen", mid - 73, H / 2 + 43, 146);
  }
}
function draw() {
  buttons = [];
  c.fillStyle = ink;
  c.fillRect(0, 0, w, H);
  if (scene === "play") play();
  else if (scene === "brief") briefing();
  else if (scene === "inspect" || scene === "switch") caseFile();
  else face();
  const line = buttons
    .filter((b) => b.label)
    .map((b) => b.label)
    .join(" • ");
  if (announcement !== line) {
    screenReader.textContent = announcement = line;
    canvas.setAttribute("aria-label", "Return to Sender. " + line);
  }
}
const held = new Set<string>(),
  taps = new Set<string>(),
  touch = new Map<number, string>();
const bind: Record<string, string> = {
  ArrowLeft: "left",
  KeyA: "left",
  KeyD: "right",
  ArrowRight: "right",
  ArrowDown: "down",
  KeyS: "down",
  Space: "jump",
  ArrowUp: "jump",
  KeyW: "jump",
  ShiftLeft: "dash",
  ShiftRight: "dash",
  KeyX: "card",
  KeyZ: "fire",
  KeyM: "audio",
  KeyF: "auto",
  KeyP: "pause",
  Escape: "pause",
};
function togglePause() {
  if (scene !== "play" || episode.sim.over) return;
  paused = !paused;
  held.clear();
  taps.clear();
  touch.clear();
  selection = 0;
  sound.pause(paused || muted);
  draw();
}
async function activate(id: string) {
  if (starting) return;
  if (id === "go") {
    starting = true;
    draw();
    try {
      await sound.prepare();
      sound.play(now, "intro", 0.25);
    } catch {
      muted = true;
      sound.pause(true);
    }
    starting = false;
    seen = 0;
    reading = parcel = -1;
    routed = false;
    track = 1;
    change("inspect");
    return;
  }
  if (id === "audio") {
    muted = !muted;
    sound.pause(muted || paused);
    draw();
    return;
  }
  if (id === "auto") {
    auto = !auto;
    draw();
    return;
  }
  if (id === "mode") {
    mode = mode === "normal" ? "easy" : "normal";
    draw();
    return;
  }
  if (id === "pause") {
    togglePause();
    return;
  }
  if (id === "skip" && scene === "play") {
    episode.sim.reel = Math.min(episode.sim.reel, 16);
    return;
  }
  if (id === "menu" || id === "again") {
    paused = false;
    sound.pause(muted);
    if (id === "again") start();
    else {
      sound.play(now, "intro", 0.25);
      change("title");
    }
    return;
  }
  if (id.startsWith("pick")) {
    const n = Number(id.slice(4));
    errorText = "";
    keyboard = false;
    if (scene === "inspect") {
      reading = n;
      seen |= 1 << n;
    } else track = n;
    sound.play(now, "lock");
    draw();
    return;
  }
  if (id === "tag") {
    if (scene === "inspect") {
      if (reading !== 1) {
        errorText = reading === 2 ? "Heavy, but bone dry. Try again." : "Too light. Check the other lots.";
        sound.play(now, "skid");
        draw();
        return;
      }
      sound.play(now, "parry");
      parcel = reading;
      routed = true;
      change(rules === "B" ? "switch" : "brief");
    } else if (scene === "switch") {
      routed = track === 0;
      sound.play(now, routed ? "board" : "skid");
      change("brief");
    }
    return;
  }
  if (id === "rewire") {
    change("switch");
    return;
  }
  if (id === "ride" && parcel === 1) {
    start();
    return;
  }
  if (scene === "play" && !paused) taps.add(id);
}
function focusBy(dx: number) {
  keyboard = true;
  hover = "";
  do {
    selection = (selection + buttons.length + dx) % buttons.length;
  } while (!buttons[selection]?.label && buttons.length);
  draw();
}
function confirm() {
  if (keyboard && buttons[selection]) {
    void activate(buttons[selection].id);
    return;
  }
  if (scene === "inspect" && reading < 0) {
    void activate("pick0");
    return;
  }
  void activate(
    {
      title: "go",
      inspect: "tag",
      switch: "tag",
      brief: "ride",
      result: "again",
      play: paused ? "pause" : "skip",
    }[scene],
  );
}
const menu = () => scene !== "play" || paused;
function useKey(code: string, down: boolean) {
  const id = bind[code];
  if (!down) {
    held.delete(code);
    return;
  }
  if (code === "KeyR") {
    page.reduce = !page.reduce;
    draw();
    return;
  }
  if (menu()) {
    if (code === "Tab" || code === "ArrowRight" || code === "ArrowDown") {
      focusBy(1);
      return;
    }
    if (code === "ArrowLeft" || code === "ArrowUp") {
      focusBy(-1);
      return;
    }
    if (code === "Enter" || code === "Space") {
      confirm();
      return;
    }
    if (/^Digit[123]$/.test(code) && (scene === "inspect" || scene === "switch")) {
      keyboard = false;
      void activate("pick" + (Number(code.at(-1)) - 1));
      return;
    }
    if (code === "KeyE" && scene === "title") {
      void activate("mode");
      return;
    }
    if (!["audio", "pause", "auto"].includes(id)) return;
  }
  if (scene === "play" && episode.sim.reel > 0 && code === "Enter") {
    void activate("skip");
    return;
  }
  if (!id) return;
  held.add(code);
  void activate(id);
}
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.altKey || e.ctrlKey) return;
  e.preventDefault();
  if (!e.repeat) useKey(e.code, true);
});
window.addEventListener("keyup", (e) => useKey(e.code, false));
function hit(e: PointerEvent) {
  const r = canvas.getBoundingClientRect(),
    x = ((e.clientX - r.left) * w) / r.width,
    y = ((e.clientY - r.top) * H) / r.height;
  return buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
}
canvas.onpointerdown = (e) => {
  const b = hit(e);
  if (!b) return;
  canvas.setPointerCapture(e.pointerId);
  keyboard = false;
  hover = "";
  if (["left", "right", "down", "dash", "card", "jump", "fire"].includes(b.id)) touch.set(e.pointerId, b.id);
  void activate(b.id);
};
canvas.onpointermove = (e) => {
  const b = hit(e);
  hover = b?.id ?? "";
  canvas.style.cursor = b ? "pointer" : "default";
  if (e.pointerType === "mouse") keyboard = false;
  if (touch.has(e.pointerId) && ["right", "left", "down"].includes(touch.get(e.pointerId)!)) {
    touch.set(e.pointerId, b?.id ?? "");
  }
};
canvas.onpointercancel =
  canvas.onpointerup =
  canvas.onlostpointercapture =
    (e) => {
      touch.delete(e.pointerId);
    };
window.addEventListener("blur", () => {
  if (!recording && scene === "play" && !paused) togglePause();
});
window.addEventListener("resize", () => {
  resize();
  draw();
});
let last = readPad({ axes: [], buttons: [] });
function padInput() {
  const pad = Array.from(navigator.getGamepads?.() ?? []).find(Boolean);
  const curr = readPad(pad ?? { axes: [], buttons: [] });
  const press = edges(curr, last);
  last = curr;
  if (press.start) togglePause();
  else if (menu()) {
    if (press.next || press.previous) focusBy(press.next ? 1 : -1);
    if (press.confirm) confirm();
  } else if (episode.sim.reel && press.confirm) void activate("skip");
  else {
    if (press.confirm) taps.add("jump");
    if (press.back) taps.add("dash");
    if (press.card) taps.add("card");
  }
  return curr;
}
function tick() {
  const pad = padInput();
  if (paused) return;
  now += ARCADE_STEP_MS;
  if (scene !== "play") return;
  const s = episode.sim;
  if (s.over) {
    end += ARCADE_STEP_MS;
    if (end >= 1500) change("result");
    return;
  }
  const down = (id: string) =>
    Array.from(held).some((key) => bind[key] === id) || Array.from(touch.values()).includes(id);
  const left = down("left"),
    right = down("right");
  episode.update({
    left,
    right,
    axis: left || right ? Number(right) - Number(left) : pad.axis,
    fire: auto || down("fire") || pad.north,
    jump: taps.has("jump"),
    jumpHeld: down("jump") || pad.south,
    dash: taps.has("dash"),
    special: taps.has("card"),
    drop: down("down") || pad.down,
  });
  taps.clear();
  for (const event of s.events) {
    if (event === "duel") {
      sound.play(now, "fight", 0.24);
      sound.play(now, "call", 0.92);
    }
    sound.play(now, event);
  }
}
async function boot() {
  resize();
  await Promise.all([
    ...Object.entries(MEDIA.art).map(async ([key, url]) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      art[key] = img;
    }),
    ...["Pulp", "Ink", "Space"].map((f) => document.fonts.load("16px " + f)),
  ]);
  document.getElementById("wait")!.remove();
  draw();
  if (recording) {
    (window as any).__screening = {
      tick,
      draw,
      useKey,
      activate,
      sound,
      get state() {
        return { now, scene, episode, paused, reading, routed, score };
      },
    };
    return;
  }
  let prev = performance.now(),
    debt = 0;
  function frame(t: number) {
    debt += Math.min(100, t - prev);
    prev = t;
    while (debt >= ARCADE_STEP_MS) {
      tick();
      debt -= ARCADE_STEP_MS;
    }
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
boot().catch((err) => {
  document.getElementById("wait")!.textContent = "Reopen the complete edition to load the artwork.";
  console.error(err);
});
