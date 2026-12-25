import type { Stage } from "./paint";
import type { Episode } from "./episode";
import { clamp, kitchen } from "./reversal";
import { callFace } from "../client/src/arcade/acting";
import { heldProp, actorScale } from "../client/src/arcade/gesture";
const tau = 2 * Math.PI;
function line(p: Stage, color: string, width: number, ...xy: number[]) {
  const c = p.c;
  c.beginPath();
  c.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function disc(p: Stage, x: number, y: number, r: number, hue: string) {
  p.oval(x, y, r + 2, r + 2, p.ink);
  p.oval(x, y, r, r, hue);
  p.oval(x, y, r * 0.77, r * 0.77, p.ink);
  p.oval(x - r * 0.19, y - r * 0.23, r * 0.21, r * 0.21, p.paper);
}
function star(p: Stage, x: number, y: number, r: number, hue: string) {
  const c = p.c;
  c.save();
  c.translate(x, y);
  c.beginPath();
  for (let i = 0; i < 16; i++) {
    const rad = (i % 2 ? 0.28 : i % 4 ? 0.66 : 1) * r;
    c.lineTo(rad * Math.cos((i * tau) / 16), rad * Math.sin((i * tau) / 16));
  }
  c.closePath();
  c.fillStyle = hue;
  c.fill();
  c.restore();
}
// Countertop machines unfold from the deck. The nozzles also supply the
// exact launch points for the cherries in the simulation.
function diner(p: Stage, e: Episode, t: number, level: number) {
  const { c, ink, paper, gold, red, ice } = p;
  const s = e.sim,
    g = s.arena.ground;
  for (let i = 0; i < s.phase; i++) {
    const { x, y } = kitchen(p.w, g, i);
    const steel = c.createLinearGradient(x - 18, 0, x + 18, 0);
    for (const [j, v] of [ink, "#589593", ice, paper, "#548f93", ink].entries()) steel.addColorStop(j / 5, v);
    line(p, ink, 22, x, g, x, y);
    c.strokeStyle = steel;
    c.lineWidth = 17;
    c.stroke();
    for (let j = g - 10; j > y + 25; j -= 16) line(p, ink, 2, x - 9, j, x + 9, j);
    c.save();
    c.translate(x, y);
    const u = p.reduce ? 0 : Math.sin(t / 135 + i * 3);
    c.rotate(-0.13 + u * 0.055);
    p.box(-34, -13, 65, 45, ink, 10);
    p.box(-31, -10, 59, 36, red, 8);
    p.box(-25, 11, 49, 8, ink, 3);
    for (let j = 0; j < 5; j++) p.box(-22 + 9 * j, 13, 6, 4, j / 5 > level ? gold : "#583441", 1);
    p.box(-36, -7, 72, 12, ink, 4);
    p.box(-34, -5, 68, 7, paper, 3);
    p.box(-31, -1, 62, 3, "#7ac4bb", 2);
    if (i === 0) {
      p.box(-28, -24, 56, 20, ink, 9);
      p.box(-26, -22, 52, 16, ice, 7);
      p.box(-18, -21, 27, 4, paper, 2);
      disc(p, 0, -25, 5, red);
    } else if (i === 1) {
      line(p, ink, 8, -18, -5, -18, -39, 5, -39, 5, -30);
      p.box(-28, -51, 49, 17, ink, 8);
      p.box(-26, -49, 44, 12, red, 8);
      for (let j = -1; j <= 1; j++) line(p, paper, 2, 5, -35, 5 + j * (7 + 5 * u), -19, 5, -9);
    } else {
      for (let j = 0; j < 3; j++) {
        const v = Math.max(0, Math.sin(t / 306 + j * 0.86));
        p.oval(1, -10 - 5 * j - 23 * v, 21, 6, ink);
        p.oval(1, -11 - 5 * j - 23 * v, 19, 4, gold);
      }
    }
    disc(p, -20, 0, 6, gold);
    disc(p, 21, 0, 6, gold);
    c.restore();
    if (!p.reduce)
      for (let j = 0; j < 5; j++) {
        const a = (t / 1130 + j * 0.2) % 1;
        p.oval(x - 24 + Math.sin(a * 9) * 6, y - 24 - 50 * a, 3 + a * 8, 6 + a * 8, "#fff1cc50");
      }
  }
}
function water(p: Stage, e: Episode, t: number, amount: number, deep: boolean) {
  const { c, ice, paper } = p,
    g = e.sim.arena.ground;
  const top = deep ? g - amount * (g - 78) : g - amount * (36 + 7 * e.sim.phase);
  const color = c.createLinearGradient(0, top, 0, g + 8);
  color.addColorStop(0, deep ? "#29e6ea91" : "#b7feef");
  color.addColorStop(0.15, "#1baabaad");
  color.addColorStop(1, "#092744ea");
  c.beginPath();
  function wave(x: number) {
    if (!deep && e.field) return g - e.field.depth(x);
    return top + 5 * Math.sin(x / 34 + t / 320) + 2 * Math.cos(x / 13 - t / 240);
  }
  for (let x = -4; x <= p.w + 5; x += 4) c.lineTo(x, wave(x));
  c.strokeStyle = paper;
  c.lineWidth = 3;
  c.stroke();
  c.lineTo(p.w, g + 20);
  c.lineTo(-5, g + 20);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.save();
  c.clip();
  for (let j = 0; j < 52; j++) {
    const x = ((j * 71 + t * (0.04 + 0.013 * (j % 3))) % (p.w + 64)) - 48;
    const y = top + 5 + ((j * 57) % (g - top + 8)) + 3 * Math.cos(j + t / 230);
    p.oval(x, y, j % 4 === 0 ? 32 : 9, 1.25, j % 3 ? ice + "7a" : paper + "99");
  }
  if (deep) {
    for (let j = 0; j < 8; j++) {
      const x = j * 103 + 42 + Math.sin(t / 700 + j) * 12;
      line(p, "#cbfff629", 17, x, top, x - 80, g);
      line(p, "#cbfff622", 5, x + 17, top, x - 58, g);
    }
    for (let j = 0; j < 62; j++) {
      const x = ((j * 67) % p.w) + Math.sin(t / 480 + j) * 7,
        y = g - ((t * (0.045 + 0.02 * (j % 4)) + 101 * j) % g);
      const r = 2 + (j % 6);
      p.oval(x, y, r, r, "#a4ffff79");
      p.oval(x, y, r - 1, r - 1, "#0851768a");
      p.oval(x - 1, y - 1, 1, 1, paper);
    }
  }
  c.restore();
}
function turbine(p: Stage, x: number, y: number, r: number, t: number) {
  const { c, ink, paper, gold, ice } = p;
  c.save();
  c.translate(x, y);
  disc(p, 0, 0, r, gold);
  p.oval(0, 0, r * 0.88, r * 0.88, ink);
  c.rotate(t / 450);
  for (let j = 0; j < 7; j++) {
    c.rotate(tau / 7);
    p.oval(r * 0.14, -r * 0.49, r * 0.18, r * 0.32, "#579c92");
    p.oval(r * 0.1, -r * 0.49, r * 0.14, r * 0.32, ice);
    p.oval(r * 0.07, -r * 0.6, r * 0.04, r * 0.15, paper);
  }
  disc(p, 0, 0, r * 0.19, gold);
  c.restore();
}
function fog(p: Stage, t: number, open: number) {
  const c = p.c,
    g = p.w > 400 ? 305 : 344;
  c.save();
  c.globalAlpha *= 1 - open;
  for (let i = 0; i < 17; i++) {
    const x = ((i * 171 - t * 0.029 + 6000) % (p.w + 200)) - 100 - open * 125;
    const y = g - 66 - ((i * 37) % 137) + 14 * Math.sin(t / 690 + i);
    const r = 64 + (i % 6) * 8;
    const mist = c.createRadialGradient(x, y, 0, x, y, r);
    mist.addColorStop(0, "#fff6e9ad");
    mist.addColorStop(0.64, "#b5d1d578");
    mist.addColorStop(1, "#efbfa800");
    c.fillStyle = mist;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  c.restore();
}
function clock(p: Stage, t: number, r: number) {
  const { c, ink, gold, paper, ice } = p;
  c.save();
  c.translate(p.w * 0.43, 174);
  c.scale(r / 105, r / 105);
  for (let i = 0; i < 22; i++) {
    c.save();
    c.rotate((i * tau) / 22 - t / 1350);
    p.box(-9, -112, 18, 18, ink, 2);
    p.box(-6, -109, 12, 13, gold, 1);
    c.restore();
  }
  disc(p, 0, 0, 101, gold);
  p.oval(0, 0, 96, 96, "#783c22");
  p.oval(0, 0, 91, 91, paper);
  p.oval(0, 0, 68, 68, ink);
  for (let j = 0; j < 60; j++) {
    if (j % 5) line(p, ink, 1, 0, -86, 0, -82);
    c.rotate(tau / 60);
  }
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12;
    p.text(String(j || 12), 79 * Math.sin(a), -79 * Math.cos(a), 16, ink, "center", p.title);
  }
  for (let j = 0; j < 3; j++) {
    c.save();
    c.rotate(j * 2.094 + t / 2000);
    c.translate(0, -37);
    c.rotate(t / 345);
    for (let i = 0; i < 10; i++) {
      c.rotate(tau / 10);
      p.box(-3, -29, 6, 10, gold, 1);
    }
    disc(p, 0, 0, 24, gold);
    c.restore();
  }
  for (const [a, r] of [
    [-t / 750, 72],
    [-t / 4600 + 1.4, 54],
  ]) {
    const x = r * Math.sin(a),
      y = -r * Math.cos(a);
    line(p, ink, 10, 0, 0, x, y);
    line(p, ice, 5, 0, 0, x, y);
  }
  disc(p, 0, 0, 9, paper);
  c.restore();
}
export function backdrop(p: Stage, e: Episode, end: number) {
  const { c, w, ice, gold } = p,
    s = e.sim,
    g = s.arena.ground,
    f = e.field;
  if (!e.adventure || s.act !== 2) return;
  const won = s.over === "won";
  const t = p.reduce ? 0 : s.t + end;
  const amount = won ? clamp(end / 480) : (f?.intensity ?? 0);
  if (e.world === 2) fog(p, t, amount);
  if (!amount) return;
  c.save();
  c.globalAlpha = amount;
  c.fillStyle = ["#45172c51", "#10325057", "#fff1a12c", "#18163e77", "#07415c68"][e.world];
  c.fillRect(0, 0, w, g);
  if (e.world === 0) diner(p, e, t, f?.reloadFraction ?? 0);
  if (e.world === 1 || e.world === 4) {
    water(p, e, t, amount, e.world === 4);
    if (e.world === 1 && !p.reduce)
      for (let i = 0; i < 57; i++) {
        const x = (i * 317) % w,
          y = (73 * i + t * 0.48) % g;
        line(p, "#e4fffebd", 1.5, x, y, x - 3, y + 9);
      }
    if (e.world === 4) {
      for (let k = 0; k < s.phase; k++) {
        const x = (e.seal + k * w * 0.24) % w;
        const size = 12 + 4 * Math.sin(t / 214 + k);
        p.oval(x, g - 92, size, 102, "#8dfff93e");
        p.oval(x, g - 69, size * 0.47, 76, "#e1fffa65");
        p.oval(x, g, 27, 6, ice);
      }
    }
  }
  if (e.world === 2) {
    turbine(p, 48, g - 58, 43, t);
    for (let j = 0; j < 22; j++) {
      const x = ((w + j * 107 + t * 0.4) % (w + 90)) - 74;
      const y = g - 33 - ((j * 33) % (g - 110));
      line(p, j % 3 ? "#fff3c7a5" : ice, 1.5, x, y, x + 32 + j * 2, y - 4);
    }
    for (const shot of s.projectiles) {
      if (shot.pink) continue;
      // Reveal the launch bearing and the locked searchlight in the mist.
      const x = shot.x,
        y = shot.y;
      c.save();
      c.setLineDash([6, 5]);
      if (shot.motion === "searchlight") line(p, gold, 3, x, y, x, g);
      else line(p, gold, 2, x, y, x + shot.vx * 0.53, y + shot.vy * 0.53);
      c.restore();
      star(p, x, y, shot.r + 8, "#ffe972c0");
    }
  }
  if (e.world === 3) clock(p, t, w > 400 ? 106 : 87);
  c.restore();
}
export function specialLift(p: Stage, e: Episode, l: LiftLike) {
  const f = e.field;
  if (!f) return false;
  const { gold, paper, ice, ink, c } = p,
    x = l.x,
    y = l.y,
    w = l.w;
  if (f.world === 3) {
    p.box(x - 3, y - 2, w + 6, 18, ink, 6);
    p.box(x, y, w, 14, gold, 4);
    for (let i = 8; i < w - 6; i += 14) disc(p, x + i, y + 7, 4, ice);
    p.box(x + 1, y, w - 2, 3, paper);
    return true;
  }
  if (!f.platforms.includes(l)) return false;
  if (f.world === 1) {
    c.save();
    c.translate(x + w / 2, y + 11);
    p.box(-w * 0.5, -11, w, 23, ink, 8);
    p.box(-w * 0.46, -9, w * 0.92, 17, "#cf6b39", 5);
    for (const a of [-1, 1]) {
      p.oval(a * w * 0.45, 1, 6, 11, ink);
      p.oval(a * w * 0.45, 1, 4, 9, gold);
      line(p, ink, 2, a * w * 0.45, 0, a * w * 0.52, 1);
    }
    p.box(-w * 0.25, -8, w * 0.5, 13, paper, 2);
    line(p, ink, 1, -w * 0.25, -7, 0, 2, w * 0.25, -7);
    for (const a of [-1, 1]) p.box(a * w * 0.34 - 2, -10, 4, 20, gold);
    p.box(-w * 0.48, -11, w * 0.96, 3, ice);
    c.restore();
  } else {
    p.box(x, y, w, 11, ink, 3);
    p.box(x + 3, y, w - 6, 4, f.bonus ? gold : ice);
    for (let i = 9; i < w - 8; i += 14) line(p, paper, 2, x + i, y + 3, x + i + 4, y + 6, x + i, y + 9);
    p.text("×3", x + w / 2, y + 21, 15, paper, "center", p.title);
  }
  return true;
}
type LiftLike = import("../client/src/arcade/movement").Lift;
export function returned(p: Stage, e: Episode) {
  const f = e.field;
  if (!f) return;
  const { c, ink, gold, ice, paper } = p;
  for (const shot of f.flights) {
    const b = shot.path;
    if (b.length > 1) {
      c.save();
      c.setLineDash([4, 6]);
      line(p, ice, 2, ...b.flatMap((v) => [v.x, v.y]));
      c.restore();
    }
    const { x, y } = shot;
    p.oval(x, y, 17, 17, ink);
    p.oval(x, y, 15, 15, ice);
    if (e.world === 4) {
      p.oval(x, y, 12, 12, "#88cbd9");
      p.oval(x - 2, y - 2, 10, 10, "#ffe9ce");
      p.oval(x - 5, y - 5, 4, 4, "#ffffff");
    } else p.cel("volley", shot.sprite, x, y, 32, p.reduce ? 0 : f.age / 176, true);
  }
  for (const flash of f.flashes) {
    const u = clamp((f.age - flash.at) / 340);
    star(p, flash.x, flash.y, 30 * (1 - u), gold);
    star(p, flash.x, flash.y, 19 * (1 - u), paper);
  }
}
export function inHand(p: Stage, e: Episode, frame: number, x: number, y: number) {
  const palm = heldProp(e.world, frame);
  if (!palm || (frame === 24 && e.sim.phase !== 1)) return;
  const k = actorScale(e.sim);
  p.cel(
    frame === 24 ? "hazards" : "volley",
    e.world * (frame === 24 ? 4 : 6),
    x + k * palm.x,
    y - k * palm.y,
    k * 60,
  );
}
// The portrait uses the cast's mouth drawings for the recorded challenge
// and a separate anticipation, shock and recovery sequence for the trap.
export function portrait(p: Stage, e: Episode, x: number, y: number, r: number, call?: number) {
  const { c, ink, paper, gold, red } = p;
  const time = e.field?.age ?? 0;
  const face = p.reduce
    ? 1
    : call !== undefined
      ? callFace(e.world, call)
      : time < 115
        ? 9
        : time < 460
          ? 10
          : time < 660
            ? 11
            : time < 1050
              ? 6
              : time < 1420
                ? 7
                : 2;
  const nod = p.reduce
    ? 0
    : call !== undefined
      ? 0.035 * Math.sin(call * 13)
      : -0.24 * Math.sin(time / 120) * Math.exp(-time / 495);
  c.save();
  c.translate(x, y);
  p.oval(0, 0, r + 4, r + 4, ink);
  p.oval(0, 0, r + 2, r + 2, gold);
  p.oval(0, 0, r, r, red);
  c.beginPath();
  c.arc(0, 0, r - 2, 0, tau);
  c.clip();
  for (let i = 0; i < 19; i++) {
    c.rotate(tau / 19);
    line(p, "#ffc25877", 2, 0, 0, 0, r);
  }
  const neck = p.reduce
    ? 0
    : call === undefined
      ? Math.sin(time / 135) * Math.exp(-time / 880)
      : 0.38 * Math.sin(call * 10);
  p.cel("acting", call === undefined ? 14 : 13, r * 0.15, r * 1.27 + neck * 3, r * 2.32, nod * 0.45);
  p.cel("acting", face, neck * 3, -r * 0.12 + neck * 4, r * 2.25, nod);
  c.restore();
}
export function meter(p: Stage, e: Episode) {
  const f = e.field;
  if (!f) return;
  const { w, ink, paper, gold, ice } = p;
  const x = w / 2,
    y = w > 400 ? 77 : 406;
  const forecast = f.forecast(e.sim);
  const title = forecast ? (f.bonus ? "×3  •  " : "") + "Next  /  " + forecast : f.effect.title;
  const bw = forecast ? Math.min(w - 22, 248) : 138;
  p.box(x - bw / 2, y - 12, bw, 24, ink, 6);
  p.text(title, x, y - 2, 15, gold, "center", p.title);
  p.box(x - 59, y + 6, 118, 2, paper + "47");
  p.box(x - 59, y + 6, (118 * f.left) / f.effect.lifetime, 2, ice);
  if (f.age < 1720) portrait(p, e, w > 400 ? 42 : 29, w > 400 ? 84 : 78, w > 400 ? 32 : 23);
}
