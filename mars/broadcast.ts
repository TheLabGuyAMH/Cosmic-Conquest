import { callLevel } from "../client/src/arcade/acting";
import { flourishPose } from "../client/src/arcade/rivals";
import type { Episode } from "./episode";
import type { Stage } from "./paint";
import { bandwidth, type Receiver, broadcastTime, shieldRecovery, releaseMs } from "./receiver";
import { clamp } from "./reversal";

const tau = 2 * Math.PI;
const ease = (u: number) => clamp(u) ** 2 * (3 - 2 * clamp(u));
const planets = ["Luna", "Mars", "Venus", "Saturn", "Neptune"];
const lacquer = "#15494b",
  deep = "#0a232b",
  mint = "#84dfca",
  ivory = "#fff2cb";

// Exposure changes in milliseconds. Every drawing is a complete figure.
// Cookie flips his pan, Quill sizes up the delivery, Vance turns his back,
// Tuttle presents his invention and Finn curls for a dive.
type Take = [number, number][];
const opening: Take[] = [
  [
    [0, 0],
    [601, 1],
    [698, 2],
    [870, 3],
    [951, 4],
    [1045, 3],
    [1170, 2],
    [1350, 1],
  ],
  [
    [0, 0],
    [567, 1],
    [812, 2],
    [932, 3],
    [1160, 4],
    [1300, 3],
    [1432, 2],
  ],
  [
    [0, 0],
    [619, 1],
    [744, 2],
    [846, 3],
    [992, 4],
    [1107, 5],
    [1272, 4],
    [1354, 3],
    [1415, 2],
  ],
  [
    [0, 0],
    [614, 1],
    [746, 2],
    [880, 3],
    [1000, 2],
    [1160, 1],
    [1310, 0],
  ],
  [
    [0, 0],
    [618, 1],
    [790, 2],
    [933, 3],
    [1030, 4],
    [1168, 3],
    [1292, 2],
    [1392, 1],
  ],
];
const lastWord: Take[] = [
  [
    [0, 15],
    [148, 14],
    [290, 13],
    [465, 12],
    [600, 11],
    [682, 10],
    [776, 11],
    [871, 12],
    [970, 13],
    [1120, 14],
    [1200, 15],
  ],
  [
    [0, 15],
    [148, 0],
    [280, 1],
    [411, 2],
    [544, 3],
    [633, 4],
    [708, 5],
    [772, 6],
    [874, 7],
    [1000, 6],
    [1100, 5],
    [1190, 4],
  ],
  [
    [0, 15],
    [170, 14],
    [366, 13],
    [478, 12],
    [630, 11],
    [771, 10],
    [856, 9],
    [952, 10],
    [1036, 11],
    [1104, 12],
    [1192, 13],
  ],
  [
    [0, 15],
    [161, 14],
    [266, 13],
    [370, 12],
    [441, 11],
    [562, 10],
    [675, 9],
    [795, 10],
    [893, 11],
    [983, 12],
    [1105, 13],
    [1180, 14],
  ],
  [
    [0, 15],
    [175, 14],
    [354, 13],
    [528, 12],
    [765, 13],
    [910, 14],
    [1110, 15],
  ],
];
function expose(take: Take, ms: number) {
  let pose = take[0][1];
  for (const [at, cel] of take) if (ms >= at) pose = cel;
  return pose;
}
function performance(p: Stage, e: Episode, ms: number, x: number, floor: number, size: number) {
  const world = e.world;
  const first = e.sim.boss.phases[0].attacks[0];
  const contact = ms - releaseMs;
  const open = contact < -1000;
  const final = contact > 380;
  const step = size / 320;
  const strike = flourishPose(world, first.kind, contact, step);
  const travel = strike.reach * step;
  const cx = x - travel;
  const foot = floor - strike.lift * step;
  const frame = open
    ? expose(opening[world], ms)
    : final
      ? expose(lastWord[world], contact - 380)
      : strike.pose;
  const tuck = !open && !final ? strike.tuck : 0;
  p.oval(cx, floor, size * 0.28 - strike.lift * step * 0.23, 6, "#08121c94");
  const c = p.c;
  c.save();
  c.shadowColor = "#160f17aa";
  c.shadowOffsetX = 3;
  c.shadowOffsetY = 4;
  p.cel("flourish", frame, cx - strike.belt * step, foot - (152 + tuck) * step, size);
  c.restore();
  if (p.reduce) return;
  // The same palm/kitchen pan and the same landing as the attack in play.
  // The demonstration ends at the tube glass. No hit boxes in the broadcast.
  if (contact >= 0 && contact < 520) {
    const u = contact / 520;
    const mark = x - ([51, 54, -42, 68, 76][world] + [114, 65, 105, 102, 52][world]) * step;
    const base = floor - [144, 10, 178, 150, 16][world] * step;
    if (world === 1 || world === 4) {
      for (let n = 0; n < 7; n++) {
        const a = ((n + 1) * Math.PI) / 8;
        const xx = mark + Math.cos(a) * size * 0.54 * u;
        const yy = floor - Math.sin(a) * size * (world === 1 ? 0.23 : 0.55) * 4 * u * (1 - u);
        p.oval(xx, yy, 5 * (1 - u), 8 * (1 - u), world === 1 ? p.gold : p.ice);
      }
    } else {
      const px = mark - size * (0.39 * u - 0.22 * u * u);
      const py = base - size * 0.23 * 4 * u * (1 - u) + size * 0.25 * u * u;
      c.save();
      c.globalAlpha = 1 - ease((u - 0.77) / 0.23);
      p.cel("volley", world * 6 + Math.floor(5 * u), px, py, size * (0.1 + 0.53 * u * u), -u * 5);
      c.restore();
    }
  }
}

function atom(p: Stage, x: number, y: number, r: number, t: number) {
  const c = p.c;
  c.save();
  c.translate(x, y);
  c.strokeStyle = ivory;
  c.lineWidth = 1.1;
  for (let i = 0; i < 3; i++) {
    c.rotate(Math.PI / 3);
    c.beginPath();
    c.ellipse(0, 0, r, r * 0.32, 0, 0, tau);
    c.stroke();
    const a = t + i * 2.5;
    p.oval(r * Math.cos(a), r * 0.32 * Math.sin(a), 1.7, 1.7, p.gold);
  }
  p.oval(0, 0, 3.2, 3.2, p.gold);
  c.restore();
}

// Four aerials and a polished shell. Use the same satellite on the receiver
// and in orbit so it's clear which piece of equipment the player just won.
function satellite(p: Stage, x: number, y: number, r: number, angle: number) {
  const { c } = p;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(r / 10, r / 10);
  for (const side of [-1, 1])
    for (const spread of [-1, 1]) {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(side * 18, spread * 10);
      c.strokeStyle = deep;
      c.lineWidth = 3;
      c.stroke();
      c.strokeStyle = ivory;
      c.lineWidth = 1;
      c.stroke();
      p.oval(side * 18, spread * 10, 2, 2, p.gold);
    }
  const shell = c.createRadialGradient(-4, -5, 0, 0, 0, 11);
  shell.addColorStop(0, "#fff");
  shell.addColorStop(0.48, mint);
  shell.addColorStop(0.6, "#419caa");
  shell.addColorStop(1, deep);
  p.oval(0, 0, 11, 11, deep);
  c.fillStyle = shell;
  c.beginPath();
  c.arc(0, 0, 9.7, 0, tau);
  c.fill();
  p.oval(1, 2, 5, 5, deep);
  p.oval(1, 2, 3.8, 3.8, "#e94d2b");
  p.oval(0, 1, 1.5, 1.5, ivory);
  c.restore();
}

function receiver(p: Stage, dial: Receiver, floor: number) {
  const { c, w, h, gold } = p;
  const wide = w > 400;
  const mid = w / 2,
    y = floor + (wide ? 36 : 42);
  const margin = wide ? 99 : 56;
  const span = w - margin * 2,
    left = margin;
  const channel = left + dial.station * span;
  const needle = left + dial.needle * span;
  const casing = c.createLinearGradient(0, floor, 0, h);
  for (const [point, color] of [
    [0, ivory],
    [0.03, mint],
    [0.12, "#368779"],
    [0.62, lacquer],
    [1, deep],
  ] as const)
    casing.addColorStop(point, color);
  c.fillStyle = casing;
  c.fillRect(0, floor, w, h - floor);
  // A brass lip, thick dark glass, a luminous frequency scale and the pointer.
  p.box(left - 10, y - 22, span + 20, 44, ivory, 10);
  p.box(left - 8, y - 20, span + 16, 40, deep, 8);
  p.box(channel - bandwidth * span, y - 16, bandwidth * span * 2, 32, dial.locked ? mint : gold, 3);
  for (let i = 0; i <= 40; i++) {
    const x = left + (i * span) / 40;
    const major = i % 5 === 0;
    const color = Math.abs(x - channel) < bandwidth * span ? deep : ivory;
    p.box(x - 0.67, y - 14, 1.34, major ? 11 : 5, color);
    if (major) p.text(String(80 + i), x, y + 8, wide ? 10 : 8, color);
  }
  p.box(needle - 2.5, y - 20, 5, 40, ivory, 2);
  p.box(needle - 1.35, y - 20, 2.7, 40, "#e23521");
  const r = wide ? 25 : 16;
  const k = margin * 0.43;
  p.oval(k, y, r + 3, r + 3, deep);
  p.oval(k, y, r + 1, r + 1, ivory);
  p.oval(k, y, r, r, lacquer);
  satellite(p, k, y, r * 0.6, dial.locked ? -0.4 : 0);
  c.save();
  c.translate(w - k, y);
  c.rotate(dial.needle * 5 - 2.5);
  for (const [rr, color] of [
    [r + 3, deep],
    [r + 1, ivory],
    [r - 2, "#ad5c2b"],
    [r - 4, "#f8ae47"],
    [r - 6, "#fadc88"],
  ] as const)
    p.oval(0, 0, rr, rr, color);
  p.box(-1.6, -r + 1, 3.2, r * 0.68, deep, 1);
  c.restore();
  const prompt = dial.locked
    ? "Signal locked!  Your satellite will block one hit."
    : dial.aligned
      ? "Let go now to launch your satellite!"
      : "Hold dial or Space. Release in gold to block one hit.";
  p.text(prompt, mid, y + (wide ? 37 : 40), wide ? 14 : 12.5, ivory, "center", "Space", w - 15);
  return prompt;
}

export function broadcast(p: Stage, e: Episode, age: number, name: string, hint: string) {
  const { c, w, h, ink, paper, gold } = p,
    wide = w > 400;
  const dial = e.receiver!;
  const deck = h - (wide ? 93 : 106);
  const t = p.reduce ? 340 : broadcastTime(age, e.checkpoint);
  const x = wide ? 444 : 180;
  c.save();
  p.box(0, 0, w, h, deep);
  p.box(3, 3, w - 6, deck - 6, mint, 24);
  p.box(5, 5, w - 10, deck - 10, ink, 23);
  c.beginPath();
  c.roundRect(9, 9, w - 18, deck - 18, 21);
  c.clip();
  p.landscape(t * 1.2, 2, deck);
  // The painted skyline is behind the actor. A pool of light sets the feet
  // on the turntable, which never drifts when the camera cuts to the launch.
  const foot = wide ? deck - 26 : deck - 121;
  const pool = c.createRadialGradient(x, foot - 95, 8, x, foot - 95, 224);
  pool.addColorStop(0, "#ffe9a0bd");
  pool.addColorStop(1, "#f9bf6100");
  c.fillStyle = pool;
  c.fillRect(0, 0, w, deck);
  p.oval(x, foot + 12, wide ? 202 : 174, 24, deep);
  p.oval(x, foot + 6, wide ? 202 : 174, 22, gold);
  p.oval(x, foot + 4, wide ? 202 : 174, 22, "#437577");
  p.oval(x, foot + 4, wide ? 148 : 138, 16, mint);
  performance(p, e, t, x + [18, 22, -16, 38, 38][e.world], foot, wide ? 225 : 231);
  // A short vertical sync wipe takes the printed confrontation into live action.
  if (t < 655 && !p.reduce) {
    const bar = (deck + 10) * ease((t - 260) / 395);
    c.save();
    c.beginPath();
    c.rect(0, bar, w, deck - bar);
    c.clip();
    // The Mars cover is a tall poster. Frame the actor's eyes above the
    // scenery and keep the rocket train clear of the frequency markings.
    if (e.world === 1) {
      const img = p.art.cover;
      const crop = wide ? img.width : (img.height * 0.85 * w) / deck;
      const ch = (crop * deck) / w;
      c.drawImage(img, wide ? 0 : img.width - crop, 0, crop, ch, 0, 0, w, deck);
    } else if (wide) p.cover(0, 0, w, deck, 2);
    else {
      const img = p.art.cover;
      const ih = img.height / 3,
        crop = (ih * w) / (deck - 99);
      c.drawImage(img, (img.width - crop) * 0.76, 2 * ih, crop, ih, 0, 0, w, deck - 99);
    }
    p.box(0, bar, w, 2, paper);
    c.restore();
  }
  const shade = wide
    ? c.createLinearGradient(8, 0, 365, 0)
    : c.createLinearGradient(0, foot - 14, 0, deck - 12);
  shade.addColorStop(0, wide ? "#071c27f9" : "#071c2700");
  shade.addColorStop(0.69, wide ? "#071c27db" : "#071c27ff");
  shade.addColorStop(1, wide ? "#071c2700" : "#071c27ff");
  c.fillStyle = shade;
  c.fillRect(0, 0, w, deck);
  const channel = planets[e.world].toUpperCase();
  p.box(20, 19, 135, 28, deep, 14);
  atom(p, 38, 33, 13, t / 320);
  p.text(channel + "   •   LIVE", 59, 34, 11, ivory, "left", "Space", 87);
  const level = p.reduce ? 2 : callLevel(e.world, age / 1000);
  for (let i = 0; i < 7; i++) p.box(161 + i * 4, 39 - i * 1.5, 2, 4 + i * 1.5, i <= level ? gold : deep);
  const width = wide ? 255 : w - 40;
  const label = (s: string, x: number, y: number, size: number) => {
    p.text(s, x + 2, y + 3, size, "#a1331f", wide ? "left" : "center", p.title, width);
    p.text(s, x, y, size, ivory, wide ? "left" : "center", p.title, width);
  };
  const split = name.lastIndexOf(" ");
  if (wide) {
    label(name.slice(0, split), 34, 86, 37);
    label(name.slice(split + 1), 34, 132, 53);
    p.box(34, 162, 183, 2, gold);
  } else label(name, w / 2, deck - 86, 27);
  const lines: string[] = [];
  let row = "";
  c.font = "700 13px Space";
  for (const word of hint.split(" ")) {
    if (c.measureText(row + " " + word).width > width - 4) {
      lines.push(row);
      row = "";
    }
    row += (row ? " " : "") + word;
  }
  lines.push(row);
  lines.forEach((s, i) =>
    p.text(
      s,
      wide ? 34 : w / 2,
      (wide ? 185 : deck - 57) + i * 16,
      13,
      ivory,
      wide ? "left" : "center",
      "Space",
      width,
    ),
  );
  c.restore();
  return { prompt: receiver(p, dial, deck), deck };
}

export function orbit(p: Stage, e: Episode, x: number, y: number) {
  const radio = e.receiver;
  if (!radio?.locked || e.sim.over) return;
  const age = e.sim.t - radio.spentAt;
  if (!Number.isFinite(radio.spentAt)) {
    // Pick up at the receiver's left badge and curve into orbit around
    // the moving hunter. The shield is already armed during the handoff.
    const elapsed = e.sim.t - radio.launchedAt;
    const a = p.reduce ? -0.3 : elapsed / 302;
    const u = p.reduce ? 1 : ease(elapsed / 510);
    const startX = (p.w > 400 ? 99 : 56) * 0.43;
    const startY = p.h - (p.w > 400 ? 57 : 64);
    const cx = startX + (x + Math.cos(a) * 28 - startX) * u;
    const cy = startY + (y - 72 + Math.sin(a) * 8 - startY) * u - 176 * u * (1 - u);
    satellite(p, cx, cy, 7 + (1 - u) * 5, p.reduce ? 0 : a * 0.5 - 0.4);
  } else if (age < shieldRecovery) {
    const u = age / shieldRecovery,
      c = p.c;
    c.save();
    c.globalAlpha = 1 - ease(u);
    const r = p.reduce ? 42 : 36 + u * 24;
    p.oval(x, y - 33, r, r, "#60ffe238");
    c.strokeStyle = mint;
    c.lineWidth = 2.8;
    c.beginPath();
    c.arc(x, y - 33, r, 0, tau);
    c.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6;
      p.oval(x + r * Math.cos(a), y - 33 + r * Math.sin(a), 3, 3, ivory);
    }
    c.restore();
  }
}
