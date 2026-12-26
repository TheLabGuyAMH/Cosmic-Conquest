import { broadcastTime, releaseMs } from "./receiver";
import { meter } from "./scenery";
import { broadcast } from "./broadcast";
import { effects } from "./reversal";
import type { Stop } from "./story";
import type { Mystery } from "./mysteries";
import { exhibit, ending } from "./exhibits";
import { prompts } from "./counters";
import { Stage } from "./paint";
import { Sound, worldCue, type Bank } from "./audio";
import { Episode, type Edition, names, lanes } from "./episode";
import { readPad, edges } from "../client/src/arcade/gamepad";
import { ARCADE_STEP_MS, type ArcadeMode } from "../shared/arcade";
import type { ArcadeBoss } from "../shared/arcade";

declare const MEDIA: {
  adventure?: boolean;
  story?: Mystery;
  stops: Record<"farm" | "depot", Stop>;
  freight: typeof import("./story").freight;
  cargo: string[][];
  actions: Record<Edition, string>;
  online?: boolean;
  edition: Edition;
  art: Bank;
  audio: Bank;
  boss: ArcadeBoss;
};
const { story, stops, freight, cargo, actions } = MEDIA;
const rival = story?.rival ?? MEDIA.boss.name.split(" ").at(-1)!;
const heading = story?.title ?? "Return to Sender";
const k = MEDIA.edition;
const full = !!MEDIA.adventure;
const matched = !full && location.hash === "#matched",
  rules = full ? "B" : matched ? "A" : k;
const canvas = document.querySelector("canvas")!,
  c = canvas.getContext("2d", { alpha: false })!;
const screenReader = document.getElementById("access")!;
const art: Record<string, HTMLImageElement> = {};
const page = new Stage(c, art, k, story?.tint);
const { paper, ink, red, gold, ice, title } = page;
const box = page.box.bind(page),
  txt = page.text.bind(page);
const recording = Boolean((window as any).__screening);
const sound = new Sound(MEDIA.audio, recording);
let callAt = 0;
const wide = () => page.w > 400;
let w = 640,
  H = 360,
  mid = 320;
type Scene = "farm" | "depot" | "ending" | "title" | "inspect" | "switch" | "brief" | "play" | "result";
let notes: { from: "inspect" | "switch"; choice: number } | undefined;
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
if (MEDIA.online) {
  try {
    mode = localStorage.getItem("cc_arcade_mode") === "easy" ? "easy" : "normal";
    muted = localStorage.getItem("cc_sound_on") !== "1";
    sound.pause(muted);
  } catch {}
}
const modeKey = () =>
  full
    ? (story ? "cc-story-" + story.id + "-" : "cc-mars-story-") + mode + (routed ? "-valves" : "-bypass")
    : "cc-mars-1-" + k + "-" + rules + "-" + mode;
const standard = () => (wide() ? 360 : 540);
function resize() {
  // On mobile the intrinsic 2x backing canvas can expand window.innerWidth.
  // Measure the viewport-constrained grid before updating the backing size.
  const { clientWidth: width, clientHeight: height } = document.body;
  if (scene !== "play") {
    w = page.w = width / height >= 1.23 ? 640 : 360;
    mid = w / 2;
    H = page.h = standard();
    canvas.width = w * 2;
    canvas.height = H * 2;
    c.scale(2, 2);
  }
  const factor = Math.min(width / w, height / H);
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
  if (to === "ending") {
    sound.play(now, "intro", 0.13);
    sound.play(now, "wrap", 0.79);
  }
  if (to === "result") {
    score = episode.score();
    const victory = episode.sim.over === "won";
    sound.play(now, "intro", 0.13);
    if (victory && !full) sound.play(now, "wrap", 0.79);
    try {
      high = Number(localStorage.getItem(modeKey())) || 0;
      if (victory && !episode.checkpoint && score > high) {
        high = score;
        localStorage.setItem(modeKey(), String(score));
      }
    } catch {
      high = 0;
    }
  }
  draw();
}
function start(checkpoint: 0 | 1 | 2 = 0) {
  resize();
  episode = new Episode(MEDIA.boss, rules, mode, wide(), routed, 210, full, checkpoint);
  paused = false;
  end = 0;
  held.clear();
  taps.clear();
  touch.clear();
  if (checkpoint === 2) {
    sound.play(now, "fight", 0.24);
    sound.play(now, "call", 0.92);
    callAt = now;
  } else sound.play(now, "chase", 0.31);
  change("play");
}
function face() {
  const strip = story
    ? scene === "title"
      ? 0
      : scene === "result" && episode.sim.over === "won"
        ? 0
        : 2
    : scene === "result" && episode.sim.over === "won"
      ? 0
      : 2;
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
  txt(
    full ? "COSMIC CONQUEST" : "COSMIC CONQUEST   /   " + k,
    l + (wide() ? 97 : 85),
    25,
    wide() ? 13 : 11,
    gold,
  );
  box(w - l - 109, 13, 109, 24, red, 2);
  txt(story ? story.planet.toUpperCase() : "MARS   •   2:10", w - l - 55, 25, 12, "#fff");
  const won = scene === "result" && episode.sim.over === "won";
  const y = wide() ? 196 : 231;
  const headline =
    scene === "result"
      ? won
        ? (story?.finale ?? "Rain on Mars!")
        : story
          ? "Slipped away"
          : "Train departed"
      : heading;
  txt(headline, mid + 2, y + 3, wide() ? 56 : 42, red, "center", title, w - 24);
  txt(headline, mid, y, wide() ? 56 : 42, paper, "center", title, w - 24);
  if (scene === "title") {
    txt(
      full
        ? (story?.subtitle ?? "An Ares Valley adventure")
        : names[k] + (matched ? "  /  Matched rules" : "  /  Edition " + k),
      mid,
      y + 39,
      17,
      gold,
      "center",
      k === "B" ? "Space" : "Ink",
    );
    para(
      full ? (story?.opening ?? freight.brief) : rival + freight.lost,
      mid,
      y + 68,
      w - 36,
      wide() ? 12 : 15,
    );
    const by = wide() ? 285 : 400;
    button("go", starting ? "Tuning in…" : "Play  ▶", mid - 66, by, 132, 37, true);
    button("mode", mode === "easy" ? "Easy  ↔" : "Normal  ↔", mid - 165, by, 91, 37);
    button("audio", muted ? "Muted" : "Sound on", mid + 74, by, 91, 37);
    if (full) {
      const base = wide() ? 328 : 450;
      button(
        "motion",
        page.reduce ? "Motion reduced" : "Full motion",
        mid - 112,
        base,
        108,
        wide() ? 29 : 38,
        false,
        12,
      );
      if (MEDIA.online) button("exit", "Arcade", mid + 4, base, 108, wide() ? 29 : 38);
      else txt("Enter to play", mid + 59, base + 16, 12);
      if (!wide()) txt("Choose Easy or Normal, then tap Play.", mid, 510, 12);
      return;
    }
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
      story
        ? won
          ? story.planet + "  /  Case closed"
          : rival + " escaped this time."
        : won
          ? "Ares Valley gets its water back."
          : rival + " got away with the shipment.",
      mid,
      y + 41,
      15,
      gold,
    );
    txt(
      sim.stats.cleared +
        (story ? " rivals   /   " : " parcels   /   ") +
        episode.drains +
        " " +
        (story?.burst ?? "cloudbursts") +
        "   /   " +
        score.toLocaleString("en-US") +
        " pts",
      mid,
      y + 66,
      14,
    );
    const by = wide() ? 285 : 390;
    if (full) {
      const checkpoint = !won && sim.act > 0;
      button(
        checkpoint ? "resume" : "again",
        checkpoint
          ? sim.act === 2
            ? "Retry " + rival
            : story
              ? "Retry chase 2"
              : "Retry depot"
          : "Replay chase",
        mid - 165,
        by,
        126,
        37,
        true,
      );
      button("rewire", story ? "Setup" : "Switch", mid - 32, by, 82, 37);
      button("menu", "Title", mid + 57, by, MEDIA.online ? 50 : 105, 37);
      if (MEDIA.online) button("exit", "Arcade", mid + 112, by, 56, 37, false, 11);
      const record = episode.checkpoint
        ? "Practice run  /  No best score"
        : high
          ? "Best win  " + high.toLocaleString("en-US")
          : "Finish a full chase to set a best";
      txt(
        record +
          "   •   " +
          (routed ? (story ? "Counter" : "Valves") : "Bypass") +
          "   •   " +
          (mode === "easy" ? "Easy" : "Normal"),
        mid,
        wide() ? 342 : 460,
        12,
      );
      if (!wide()) txt("Choose Title to replay the investigation.", mid, 494, 12);
      return;
    }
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
function searchSite(place: "farm" | "depot") {
  const stop = stops[place],
    clue = stop.leads[reading];
  const W = wide() ? 396 : 342,
    height = (W * 2) / 3,
    left = wide() ? 13 : 9,
    top = wide() ? 54 : 50;
  const x = wide() ? 423 : 9,
    y = wide() ? 54 : top + height + 12;
  const pw = w - x - (wide() ? 13 : 9),
    ph = wide() ? height : H - y - 11;
  const center = x + pw / 2;
  const tick = page.reduce ? 0 : now - entered;
  box(0, 0, w, H, ink);
  txt(stop.place, left + 2, 26, wide() ? 26 : 21, gold, "left", title, w - 120);
  const count = stop.leads.filter((_, i) => seen & (1 << i)).length;
  txt(count + " / 3  CLUES", w - left - 4, 26, 12, paper, "right");
  box(left - 3, top - 3, W + 6, height + 6, paper, 3);
  c.drawImage(art[place], left, top, W, height);
  for (const [i, l] of stop.leads.entries()) {
    const cx = left + W * l.x,
      cy = top + height * l.y;
    const id = "pick" + i,
      active = hover === id || (keyboard && selection === buttons.length);
    const done = !!(seen & (1 << i)),
      hue = active ? paper : done ? ice : gold;
    buttons.push({
      id,
      x: cx - 23,
      y: cy - 23,
      w: 46,
      h: 46,
      label: "Inspect " + (i + 1) + (done ? ", " + l.title : ""),
    });
    const r = active ? 17 : 14;
    if (!done || active) {
      c.beginPath();
      c.arc(cx, cy, r + 4 + 1.8 * Math.sin(tick / 235 + i), 0, Math.PI * 2);
      c.lineWidth = 1.5;
      c.strokeStyle = paper;
      c.stroke();
    }
    page.oval(cx, cy, r + 2, r + 2, ink);
    page.oval(cx, cy, r, r, hue);
    txt(done ? "✓" : String(i + 1), cx, cy + 1, 16, ink);
  }
  box(x, y, pw, ph, paper, 4);
  for (let i = 0; i < 6; i++) page.oval(x + ((i + 0.5) * pw) / 6, y + 1, 3, 3, ink);
  txt(place === "farm" ? "FIELD NOTES" : story ? "CASE FILE" : "FREIGHT OFFICE", center, y + 23, 11, red);
  txt(
    clue?.title ??
      (story
        ? place === "farm"
          ? "The trail begins"
          : "A second lead"
        : place === "farm"
          ? "The missing rain"
          : "Last call"),
    center,
    y + 48,
    wide() ? 21 : 24,
    ink,
    "center",
    title,
    pw - 12,
  );
  box(x + 14, y + 65, pw - 28, 1, "#b17951");
  para(clue?.text ?? stop.prompt, center, y + 83, pw - 24, wide() ? 13 : 14, ink);
  if (seen === 7)
    button(
      "next",
      notes ? (place === "farm" ? "Next page" : "Back to choice") : stop.next,
      x + 11,
      y + ph - 53,
      pw - 22,
      39,
      true,
    );
  else {
    txt("Inspect the numbered clues", center, y + ph - 37, 12, red);
    for (let i = 0; i < 3; i++)
      box(center - 42 + i * 30, y + ph - 21, 24, 4, seen & (1 << i) ? red : "#cead72", 2);
  }
  if (wide()) txt("1 / 2 / 3    Inspect         Enter    Next clue         M    Sound", mid, H - 19, 11);
}
function homecoming() {
  if (story) {
    const elapsed = now - entered;
    ending(page, story, elapsed);
    para(elapsed < 4350 ? story.rescue : story.epilogue, mid, H - 60, w - 30, wide() ? 14 : 13);
    button("skip", "Results", w - 89, 11, 78, 33);
    return;
  }
  const elapsed = now - entered,
    cut = elapsed < 4250;
  if (cut) {
    page.landscape(now / 2, 1);
    const dx = page.reduce ? 0 : (0.5 - elapsed / 4250) * w * 1.3;
    const base = H * 0.55;
    page.prop(true, mid - 92 + dx, base, 203);
    for (let j = 0; j < 3; j++) {
      const x = mid + dx + 68 + 118 * j;
      box(x - 57, base - 10, 114, 9, ink);
      for (const side of [-1, 1]) page.oval(x + 42 * side, base, 7, 7, ink);
      page.prop(false, x, base - 10, 95);
    }
    box(0, base + 7, w, 5, ink);
  } else {
    page.cover(0, 0, w, H, 0);
    if (!page.reduce)
      for (let i = 0; i < 74; i++) {
        const x = (i * 131 + elapsed * 0.018) % w,
          y = (i * 71 + elapsed * 0.36) % H;
        box(x, y, 1.2, 9, ice + "99");
      }
  }
  box(0, H - 107, w, 107, ink);
  txt(cut ? "Return to sender" : "Ares Valley • Sunrise", mid, H - 82, 24, gold, "center", title);
  para(
    cut
      ? episode.drains
        ? "A final stamp on the paperwork sends the whole shipment home. " +
          rival +
          " gets a one-way ticket to lock-up."
        : freight.ending + rival + " heads to lock-up."
      : "Sprinkles opens his umbrella. “First time in a month I’ve needed this, boss.”",
    mid,
    H - 53,
    w - 30,
    14,
  );
  button("skip", "Results", w - 89, 11, 78, 33);
}

function decision(m: Mystery) {
  const device = scene === "switch",
    info = device ? m.device : m.puzzle;
  const selected = device ? track : reading;
  const top = wide() ? 86 : 134,
    gap = 8,
    pad = wide() ? 18 : 10,
    bw = (w - pad * 2 - 2 * gap) / 3;
  page.landscape(page.reduce ? 0 : now * 0.2, device ? 1 : 0);
  box(0, 0, w, H, ink + "66");
  box(0, 0, w, top - 7, ink);
  txt(info.title, mid, wide() ? 22 : 27, wide() ? 28 : 25, gold, "center", title);
  para(info.question, mid, wide() ? 49 : 61, w - 28, wide() ? 13 : 14);
  const bh = wide() ? 117 : 136;
  for (let j = 0; j < 3; j++) {
    const x = pad + j * (gap + bw);
    const chosen = j === selected;
    box(x, top, bw, bh, chosen ? ice : paper, 5);
    box(x + 3, top + 3, bw - 6, bh - 6, ink, 3);
    exhibit(page, m.world, x + bw / 2, top + (wide() ? 41 : 46), now, wide() ? 1.48 : 1.14, j, device);
    button("pick" + j, info.choices[j][0], x + 5, top + bh - 43, bw - 10, 38, chosen, 14);
    buttons.push({ id: "pick" + j, label: "", x, y: top, w: bw, h: bh - 43 });
  }
  const lower = top + bh + 10;
  box(pad, lower, w - 2 * pad, H - lower - 10, ink, 5);
  txt(
    errorText ? "Check the clues" : selected < 0 ? "Your deduction" : info.choices[selected][0],
    mid,
    lower + 21,
    18,
    gold,
    "center",
    title,
  );
  para(
    errorText || (selected < 0 ? "Inspect each option, then choose one." : info.choices[selected][1]),
    mid,
    lower + 47,
    w - 2 * pad - 22,
    wide() ? 13 : 14,
  );
  const row = H - (wide() ? 70 : 112);
  button("notes", "Field notes", mid - (selected >= 0 ? 143 : 52), row, 104, 37);
  if (selected >= 0) button("tag", device ? "Set mechanism" : "Confirm choice", mid - 31, row, 174, 37, true);
  txt(
    device ? "You can change this before the chase." : "Inspect another option to change your choice.",
    mid,
    H - (wide() ? 21 : 46),
    11,
  );
}

function caseFile() {
  if (story) return decision(story);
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
  para(switches ? freight.line : full ? freight.tower : freight.parcel, mid, wide() ? 51 : 67, w - 42, 13);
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
      switches ? freight.limits[j] : "LOT 0" + (j + 1),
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
      else page.cel("troupe", [0, 8, 10][j], mx, top + (wide() ? 44 : 55), wide() ? 50 : 69);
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
      ? full
        ? freight.details[track]
        : "Choose a track, then pull the switch."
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
  if (story) page.cover(0, 0, w, wide() ? 151 : 191, 1);
  else {
    page.landscape(page.reduce ? 0 : now / 2, 1);
    page.prop(true, mid + (wide() ? 95 : 60), wide() ? 143 : 172, wide() ? 304 : 224);
    page.prop(false, mid - (wide() ? 154 : 105), wide() ? 143 : 172, wide() ? 205 : 127);
  }
  const y = wide() ? 151 : 191;
  if (full && routed) {
    const message = effects[story?.world ?? 1];
    const width = wide() ? 394 : w - 14;
    box(mid - width / 2, y - 27, width, 27, ink + "eb", 6);
    txt(message.tip, mid, y - 13, 12, ice, "center", "Space", width - 10);
  }
  box(0, y, w, H - y, ink);
  txt(
    story
      ? routed
        ? "Counter ready"
        : "Blaster route"
      : routed
        ? "The 2:10 to Phobos"
        : "Freight diverted!",
    mid,
    y + 23,
    26,
    gold,
    "center",
    title,
  );
  para(
    story
      ? routed
        ? story.action
        : "That setting leaves the mechanism idle. Change it or take on " + rival + " with your blaster."
      : routed
        ? actions[rules]
        : full
          ? track === 1
            ? freight.bridge
            : freight.divert + rival + " without the water valves."
          : "No water trap this time. Reroute the crate or take " + rival + " on with your blaster.",
    mid,
    y + 51,
    w - 34,
    14,
  );
  para(
    (story ? "Jump the stripes. " : "Jump the carts. ") +
      (auto ? "Fire is automatic." : "Hold Z or Fire to shoot.") +
      " Tap Jump again at a pink star to catch it.",
    mid,
    y + (wide() ? 89 : 123),
    w - 28,
    12,
  );
  const by = H - (wide() ? 73 : 129);
  button("ride", story ? "Start chase  ▶" : "Board train  ▶", mid - 80, by, 160, 35, true);
  if (story || !routed) button("rewire", story ? "Change" : "Reroute", mid - 167, by, 82, 35);
  button("auto", auto ? "Auto on" : "Auto off", mid + 86, by, 82, 35);
  para(
    full && navigator.maxTouchPoints > 0
      ? "Use both thumbs to move and jump. Dash through danger. Card fires a heavy shot."
      : "← → Move   ↓ Duck   Space Jump   Shift Dash   X Card   Z Fire   P Pause",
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
  if (s.reel && !paused && e.receiver && s.act === 2) {
    const hint = routed ? (story?.action ?? actions[rules]) : "Keep firing and watch for the next attack.";
    const { prompt, deck } = broadcast(page, e, now - callAt, MEDIA.boss.name, hint);
    if (!e.receiver.locked)
      buttons.push({
        id: "tune",
        label: MEDIA.boss.name + ". " + hint + " " + prompt,
        x: 0,
        y: deck,
        w,
        h: H - deck,
      });
    button("skip", "Skip", w - 82, 17, 64, 32);
    return;
  }
  if (s.reel && !paused) {
    if (full && !story && s.act === 1) {
      const img = art.depot,
        z = Math.max(w / img.width, H / img.height);
      c.drawImage(img, (w - img.width * z) / 2, 0, img.width * z, img.height * z);
    } else page.cover(0, 0, w, H, s.act);
    box(0, H - 104, w, 104, ink);
    const stop = s.act === 1;
    txt(
      stop ? (story?.leads[1].place ?? "Next stop • Freight depot") : MEDIA.boss.name,
      mid,
      H - 76,
      24,
      gold,
      "center",
      title,
    );
    const hint = stop
      ? (story?.stage ??
        (full
          ? rival + "’s carriers are diving for the tracks. Watch the high lane."
          : "The mail has legs. Watch for the wheels!"))
      : routed
        ? actions[rules]
        : "The switch is open. Keep firing!";
    para(hint, mid, H - 48, w - 32, 13);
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
  const pct = s.act === 2 ? s.bossHp / s.bossMaxHp : s.travelMs / e.legMs;
  const wid = wide() ? 217 : 136;
  txt(
    s.act === 2
      ? rival.toUpperCase() + "   /   " + s.phase + " OF 3"
      : story
        ? story.leads[s.act].place.split(" •")[0].toUpperCase()
        : s.act === 1
          ? "FREIGHT DEPOT"
          : "ARES VALLEY",
    mid,
    11,
    10.5,
  );
  box(mid - wid / 2, 21, wid, 7, "#6a584a", 1);
  box(mid - wid / 2, 21, wid * Math.max(0, pct), 7, ice, 1);
  button("pause", "Ⅱ", w - 43, 4, 35, 27, false, 16);
  if (wide()) button("audio", muted ? "Off" : "Sound", w - 110, 4, 60, 27, false, 11);
  txt("♠ " + s.meter, w - (wide() ? 143 : 70), 17, 14, gold);
  const targetLocked =
    e.ready ||
    (full &&
      e.open &&
      s.projectiles.some((p) => p.motion === "stamp" && p.y < a.ground - 12 && Math.abs(p.x - e.seal) < 29));
  const cue = targetLocked
    ? story
      ? story.shortcut
      : "Move off blue!"
    : s.cue || (e.noteMs > 0 && e.flash) || (full && s.line?.text) || "";
  if (cue) {
    const d = Math.min(w - 12, Math.max(114, cue.length * 7.5 + 25));
    const cy = full && !wide() ? 366 : hud;
    box(mid - d / 2, cy, d, 24, targetLocked ? ice : s.cue ? gold : ink, 4);
    txt(cue, mid, cy + 12, 13, targetLocked || s.cue ? ink : ice, "center", "Space", d - 9);
  }
  meter(page, e);
  if (e.open) {
    const p = s.projectiles.find(
      (p) => p.motion === "stamp" && p.y < a.ground - 12 && Math.abs(p.x - e.seal) < 29,
    );
    const label = story
      ? e.ready
        ? prompts[e.world]
        : "STAND"
      : p
        ? rules === "C"
          ? Math.max(0, -p.age!) + ((a.ground - 12 - p.y) * 1000) / p.vy < 470
            ? "DASH NOW"
            : "WAIT"
          : "MOVE!"
        : full
          ? "STAND"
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
      if (!e.field)
        txt(
          full && e.open
            ? (story?.shortcut ?? "Lure a stamp onto blue, then step away.")
            : s.act === 2
              ? routed && !full
                ? actions[rules].split(".")[0]
                : "Keep firing!"
              : story
                ? "Jump the stripes. Catch pink stars."
                : "Jump the carts. Catch pink stars.",
          mid,
          400,
          12,
          paper,
        );
      button("audio", muted ? "Muted" : "Sound", 8, 420, 72, 30);
      button("auto", auto ? "Auto fire" : "Manual", w - 96, 420, 88, 30);
    }
    if (!auto)
      button("fire", "Fire", wide() ? w - 251 : mid - 30, wide() ? by : 416, 60, wide() ? 33 : 40, true);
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
    txt(story ? "Paused" : "Train held", mid, H / 2 - 82, 36, gold, "center", title);
    button("pause", "Resume", mid - 73, H / 2 - 43, 146, 34, true);
    button("again", "Restart", mid - 73, H / 2, 146);
    button("menu", "Title screen", mid - 73, H / 2 + 43, 146);
    if (full) {
      button("motion", page.reduce ? "Motion reduced" : "Full motion", mid - 145, H / 2 + 86, 141, 36);
      button("auto", auto ? "Auto fire" : "Manual fire", mid + 4, H / 2 + 86, 141, 36);
    }
  }
}
function draw() {
  buttons = [];
  c.fillStyle = ink;
  c.fillRect(0, 0, w, H);
  if (scene === "play") play();
  else if (scene === "farm" || scene === "depot") searchSite(scene);
  else if (scene === "ending") homecoming();
  else if (scene === "brief") briefing();
  else if (scene === "inspect" || scene === "switch") caseFile();
  else face();
  const context =
    scene === "farm" || scene === "depot"
      ? (stops[scene].leads[reading]?.text ?? stops[scene].prompt) + " "
      : "";
  const signal =
    scene === "play" && !paused && episode.sim.reel && episode.receiver?.locked
      ? "Satellite ready to block one hit. "
      : "";
  const line =
    context +
    signal +
    buttons
      .filter((b) => b.label)
      .map((b) => b.label)
      .join(" • ");
  if (announcement !== line) {
    screenReader.textContent = announcement = line;
    canvas.setAttribute("aria-label", heading + ". " + line);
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
  episode.receiver?.cancel();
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
    notes = undefined;
    seen = 0;
    reading = parcel = -1;
    routed = false;
    track = story ? -1 : 1;
    change(full ? "farm" : "inspect");
    return;
  }
  if (id === "exit" && MEDIA.online) {
    location.assign(story ? "/?adventure=" + story.id + "#/arcade" : "/?mars=1#/arcade");
    return;
  }
  if (id === "motion") {
    page.reduce = !page.reduce;
    draw();
    return;
  }
  if (id === "notes" && (scene === "inspect" || scene === "switch")) {
    notes = { from: scene, choice: reading };
    reading = 0;
    seen = 7;
    change("farm");
    return;
  }
  if (id === "next" && (scene === "farm" || scene === "depot")) {
    if (seen !== 7) {
      void activate("pick" + [0, 1, 2].find((i) => !(seen & (1 << i))));
      return;
    }
    if (notes) {
      if (scene === "farm") {
        reading = 0;
        change("depot");
      } else {
        const { from, choice } = notes;
        notes = undefined;
        seen = 0;
        reading = choice;
        change(from);
      }
      return;
    }
    seen = 0;
    reading = -1;
    sound.play(now, "board");
    change(scene === "farm" ? "depot" : "inspect");
    return;
  }
  if (id === "skip" && scene === "ending") {
    change("result");
    return;
  }
  if (id === "resume" && scene === "result") {
    start(episode.sim.act === 2 ? 2 : 1);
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
  if (id === "tune") return;
  if (id === "skip" && scene === "play") {
    episode.receiver?.cancel();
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
    if (scene === "inspect" || scene === "farm" || scene === "depot") {
      reading = n;
      seen |= 1 << n;
    } else track = n;
    sound.play(now, "lock");
    draw();
    return;
  }
  if (id === "tag") {
    if (scene === "inspect") {
      if (reading !== (story?.puzzle.answer ?? 1)) {
        errorText = story
          ? story.puzzle.hint
          : reading === 2
            ? "Heavy, but bone dry. Try again."
            : "Too light. Check the other lots.";
        sound.play(now, "skid");
        draw();
        return;
      }
      sound.play(now, "parry");
      parcel = reading;
      routed = true;
      change(rules === "B" ? "switch" : "brief");
    } else if (scene === "switch") {
      if (track < 0) {
        void activate("pick0");
        return;
      }
      routed = track === (story?.device.answer ?? 0);
      sound.play(now, routed ? "board" : "skid");
      change("brief");
    }
    return;
  }
  if (id === "rewire") {
    change("switch");
    return;
  }
  if (id === "ride" && parcel === (story?.puzzle.answer ?? 1)) {
    start();
    return;
  }
  if (scene === "play" && !paused) taps.add(id);
}
function focusBy(dx: number) {
  if (!buttons.length) return;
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
      farm: "next",
      depot: "next",
      ending: "skip",
      title: "go",
      inspect: "tag",
      switch: "tag",
      brief: "ride",
      result: full && episode?.sim.over === "lost" && episode.sim.act > 0 ? "resume" : "again",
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
    if (
      /^Digit[123]$/.test(code) &&
      (scene === "inspect" || scene === "switch" || scene === "farm" || scene === "depot")
    ) {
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
  if (
    scene === "play" &&
    !paused &&
    episode.receiver &&
    episode.sim.reel &&
    episode.sim.act === 2 &&
    code === "Space"
  ) {
    held.add(code);
    return;
  }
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
  // Finish the gesture before leaving this document. A navigation on press
  // can strand the release on the new page in a touch browser.
  if (b.id === "exit") {
    touch.set(e.pointerId, b.id);
    return;
  }
  keyboard = false;
  hover = "";
  if (["left", "right", "down", "dash", "card", "jump", "fire", "tune"].includes(b.id))
    touch.set(e.pointerId, b.id);
  void activate(b.id);
};
canvas.onpointermove = (e) => {
  const b = hit(e);
  hover = b?.id ?? "";
  canvas.style.cursor = b ? "pointer" : "default";
  if (e.pointerType === "mouse") keyboard = false;
  if (touch.has(e.pointerId) && ["right", "left", "down", ""].includes(touch.get(e.pointerId)!)) {
    touch.set(e.pointerId, b && ["right", "left", "down"].includes(b.id) ? b.id : "");
  }
};
canvas.onpointercancel =
  canvas.onpointerup =
  canvas.onlostpointercapture =
    (e) => {
      if (e.type === "pointerup" && touch.get(e.pointerId) === "exit" && hit(e)?.id === "exit")
        void activate("exit");
      if (e.type !== "pointerup" && touch.get(e.pointerId) === "tune") episode.receiver?.cancel();
      touch.delete(e.pointerId);
    };
window.addEventListener("blur", () => {
  if (!recording && scene === "play" && !paused) togglePause();
});
window.addEventListener("resize", () => {
  resize();
  if (!document.getElementById("wait")) draw();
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
    else if (press.back && full && scene !== "title") void activate("menu");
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
  if (scene === "ending" && now - entered >= 9400) change("result");
  if (scene !== "play") return;
  const s = episode.sim;
  if (s.over) {
    end += ARCADE_STEP_MS;
    if (end >= (full && s.over === "won" ? 2080 : 1500))
      change(full && s.over === "won" ? "ending" : "result");
    return;
  }
  const down = (id: string) =>
    Array.from(held).some((key) => bind[key] === id) || Array.from(touch.values()).includes(id);
  const left = down("left"),
    right = down("right");
  const tuning = held.has("Space") || down("tune") || pad.west;
  const before = now - callAt - ARCADE_STEP_MS;
  if (full && s.reel > 16 && s.act === 2 && !page.reduce) {
    if (
      broadcastTime(before, episode.checkpoint) < releaseMs &&
      broadcastTime(now - callAt, episode.checkpoint) >= releaseMs
    )
      sound.play(now, worldCue("accent", episode.world), 0.12);
  }
  episode.update(
    {
      left,
      right,
      axis: left || right ? Number(right) - Number(left) : pad.axis,
      fire: auto || down("fire") || pad.north,
      jump: taps.has("jump"),
      jumpHeld: down("jump") || pad.south,
      dash: taps.has("dash"),
      special: taps.has("card"),
      drop: down("down") || pad.down,
    },
    tuning,
  );
  taps.clear();
  for (const event of s.events) {
    if (event === "duel") {
      sound.play(now, "fight", 0.24);
      sound.play(now, "call", 0.92);
      callAt = now;
    }
    if (full && event === "phase" && s.phase === 3) {
      // Bring the local chase band back for the last round.
      sound.play(now, "chase", 0.29);
    }
    const cue = full ? worldCue(event, episode.world) : event;
    sound.play(now, cue);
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
