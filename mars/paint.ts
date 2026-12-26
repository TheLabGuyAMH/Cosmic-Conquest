import { shieldRecovery } from "./receiver";
import { orbit } from "./broadcast";
import { backdrop, specialLift, returned, inHand } from "./scenery";
import { hunterParts, type Piece } from "../client/src/arcade/stride";
import { hunterFrame, finishMotion } from "../client/src/arcade/hunter";
import { stanceDrawing, soleGap } from "../client/src/arcade/stance";
import { aimSide, crossingPose, passStar } from "../client/src/arcade/crossing";
import { crewMotion, crewPose } from "../client/src/arcade/crew";
import { flight } from "../client/src/arcade/relay";
import { signature } from "../client/src/arcade/rivals";
import { curtain, recoil } from "../client/src/arcade/spill";
import { boarding, rail, takeSeat } from "../client/src/arcade/boarding";
import { cockpit, driverPose } from "../client/src/arcade/cockpit";
import { gesture, actorScale } from "../client/src/arcade/gesture";
import { deputyFrame } from "../client/src/arcade/pursuit";
import { tumblePose } from "../client/src/arcade/tumble";
import { tokenPose } from "../client/src/arcade/volley";
import type { Episode, Edition } from "./episode";

const dims: Record<string, number> = {
  cast: 362,
  duel: 288,
  gesture: 320,
  release: 320,
  flourish: 320,
  crossing: 320,
  boarding: 320,
  pilot: 384,
  spill: 320,
  promenade: 240,
  deputy: 144,
  volley: 144,
  hazards: 144,
  streaks: 128,
  effects: 96,
  troupe: 192,
  leap: 192,
  stunts: 192,
  ferries: 360,
  decks: 640,
};
const colors = {
  A: ["#162b36", "#ffefbe", "#fac149", "#bd4226", "#4edee1"],
  B: ["#101833", "#feedc6", "#70f4ee", "#eb592a", "#6afffe"],
  C: ["#341c22", "#fff0c9", "#ffd05b", "#bf2d21", "#54f5ee"],
};
export class Stage {
  w = 640;
  h = 360;
  reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  ink: string;
  paper: string;
  gold: string;
  red: string;
  ice: string;
  constructor(
    readonly c: CanvasRenderingContext2D,
    readonly art: Record<string, HTMLImageElement>,
    readonly k: Edition,
    tint?: string[],
  ) {
    [this.ink, this.paper, this.gold, this.red, this.ice] = tint ?? colors[k];
  }
  get title() {
    return this.k === "B" ? "Space" : "Pulp";
  }
  box(x: number, y: number, w: number, h: number, fill: string, r = 0) {
    let c = this.c;
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  oval(x: number, y: number, w: number, h: number, fill: string) {
    let c = this.c;
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fill();
  }
  text(
    t: string,
    x: number,
    y: number,
    size: number,
    color = this.paper,
    align: CanvasTextAlign = "center",
    face = "Space",
    limit = this.w - 26,
  ) {
    const c = this.c;
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillStyle = color;
    c.font = (face === "Space" ? "700 " : "") + size + "px " + face;
    c.fillText(t, x, y, limit);
  }
  cover(x: number, y: number, w: number, h: number, strip = 2) {
    const img = (strip === 0 && this.art.end) || this.art.cover;
    const ih = img.height / (this.k === "C" ? 3 : 1),
      z = Math.max(w / img.width, h / ih);
    this.c.drawImage(
      img,
      (img.width - w / z) / 2,
      (this.k === "C" ? strip * ih : 0) + (ih - h / z) / 2,
      w / z,
      h / z,
      x,
      y,
      w,
      h,
    );
  }
  cel(key: string, n: number, x: number, y: number, size: number, angle = 0, flip = false, height?: number) {
    const sprite = this.art[key],
      sw = dims[key] ?? 256,
      sh = key === "ferries" ? 120 : key === "decks" ? 84 : sw;
    const c = this.c,
      cols = sprite.width / sw,
      dy = height ?? (size * sh) / sw;
    c.save();
    c.translate(x, y);
    if (angle) c.rotate(angle);
    if (flip) c.scale(-1, 1);
    c.drawImage(sprite, (n % cols) * sw, Math.floor(n / cols) * sh, sw, sh, -size / 2, -dy / 2, size, dy);
    c.restore();
  }
  parts(parts: Piece[], x: number, feet: number, side: number) {
    for (const p of parts)
      this.cel(p.sheet, p.frame, x + side * p.x, feet + p.y, p.size, side * p.angle, p.flip ?? side < 0);
  }
  landscape(t: number, act = 1, H = this.h) {
    const c = this.c,
      img = this.art.journey && act < 2 ? this.art.journey : this.art.back;
    const W = this.w;
    const n = this.k === "C" || img === this.art.journey ? 3 : 1,
      ih = img.height / n;
    const z = Math.max(W / img.width, H / ih);
    const slide = this.reduce
      ? 0.5
      : act < 2
        ? 0.5 - 0.47 * Math.cos(t / 3660)
        : 0.5 + 0.05 * Math.sin(t / 2750);
    c.drawImage(img, (img.width - W / z) * slide, act * ih * (n > 1 ? 1 : 0), W / z, H / z, 0, 0, W, H);
    const v = c.createLinearGradient(0, 0, 0, H);
    v.addColorStop(0, "#0a152883");
    v.addColorStop(0.42, "#0a132000");
    v.addColorStop(0.9, "#100d26af");
    v.addColorStop(1, this.ink);
    c.fillStyle = v;
    c.fillRect(0, 0, W, H);
  }
  // The factory drawings have unequal margins. Source rectangles end at the
  // wheels and crate bases so each edition runs on the same track.
  prop(train: boolean, x: number, y: number, width: number) {
    const i = "ABC".indexOf(this.k);
    const [left, top, right, bottom] = (
      train
        ? [
            [356, 24, 708, 145],
            [352, 178, 707, 315],
            [346, 348, 700, 471],
          ]
        : [
            [20, 1, 317, 159],
            [20, 164, 318, 321],
            [30, 326, 308, 474],
          ]
    )[i];
    const height = (width * (bottom - top)) / (right - left);
    this.c.drawImage(
      this.art.props,
      (left * 1536) / 720,
      (top * 1024) / 480,
      ((right - left) * 1536) / 720,
      ((bottom - top) * 1024) / 480,
      x - width / 2,
      y - height,
      width,
      height,
    );
  }
  // A unique rail siding passes behind the chase. The posts track the same speed
  // as the obstacles so that the rolling deck reads as a single moving surface.
  rail(t: number, ground: number, act: number) {
    const w = this.w,
      z = this.k === "B",
      v = this.reduce ? 0 : t * (act < 2 ? (w > 400 ? 0.177 : 0.139) : 0.028);
    this.box(0, ground - 12, w, 12, z ? "#243448" : "#473237");
    for (let i = -v % 118; i < w; i += 118) {
      this.box(i, ground - 8, 112, 4, z ? "#1a7783" : "#a76133");
      this.box(i + 1, ground - 30, 5, 28, this.ink);
      this.box(i - 1, ground - 31, 9, 6, this.gold);
    }
    this.box(0, ground - 25, w, 2, this.ink);
    this.box(0, ground, w, this.h - ground, this.ink);
    this.box(0, ground, w, 3, this.gold);
    for (let x = -v % 60; x < w; x += 60) {
      this.box(x, ground + 6, 56, 6, z ? "#36415d" : "#755139");
      this.box(x + 5, ground + 8, 3, 2, this.paper);
    }
    this.box(0, ground + 13, w, 2, this.red);
    if (!this.reduce)
      for (let i = 0; i < 34; i++) {
        const y = ground - 13 - ((i * 17) % 148);
        this.oval(
          w - ((i * 87 + t * (0.018 + 0.01 * (i % 4))) % (w + 10)),
          y + Math.sin(t / 700 + i) * 8,
          1.3,
          0.75,
          "#ffdc878c",
        );
      }
  }
  battle(e: Episode, end: number) {
    const world = e.world;
    const s = e.sim,
      c = this.c,
      h = s.hero,
      t = s.t,
      a = s.arena,
      g = a.ground,
      w = a.width,
      wide = w > 400;
    c.save();
    this.landscape(t, s.act);
    if (s.shakeMs > 0 && !this.reduce) c.translate(1.5 * Math.sin(t / 8), 1.2 * Math.cos(t / 13));
    if (s.act < 2 && world === 1) {
      const trainX = w + 180 - (this.reduce ? 0.48 : s.travelMs / e.legMs) * (w + 520);
      c.save();
      c.globalAlpha = 0.72;
      this.prop(true, trainX, g - 92, 158);
      for (let j = 0; j < 3; j++) {
        const x = trainX + 80 + j * 98;
        this.box(x, g - 104, 94, 9, this.ink);
        this.prop(false, x + 47, g - 104, 79);
        for (let l of [13, 77]) this.oval(x + l, g - 96, 4, 4, this.ink);
      }
      c.restore();
    }
    this.rail(s.travelMs || t, g, s.act);
    backdrop(this, e, end);
    for (const l of s.ledges) {
      if (specialLift(this, e, l)) continue;
      this.cel("ferries", world * 2 + Math.min(s.act, 1), l.x + l.w / 2, l.y + l.w / 7, l.w);
      this.box(l.x + 3, l.y, l.w - 6, 2, this.ice);
    }
    for (const f of s.hurdles) {
      const cx = e.adventure ? f.x : f.x + f.w / 2;
      this.box(cx - f.w / 2, g - 3, f.w, 3, "#ff5344");
      if (e.adventure) {
        for (let j = 0; j < 6; j++)
          this.box(cx - f.w / 2 + (j * f.w) / 6, g - 4, f.w / 6, 4, j % 2 ? "#fb5931" : this.paper);
      }
      if (world === 1)
        this.cel("hazards", 4 + (Math.floor(t / 80) % 4), cx, g - f.h / 2 - 5, e.adventure ? 92 : 75);
      else {
        this.cel("promenade", world, cx, g - f.h + f.w / 2 - 1, f.w);
        this.box(cx - f.w / 2, g - 3, f.w, 3, this.gold);
      }
    }
    if (s.act === 2) {
      const b = a.boss,
        x = b.x + 42,
        y = b.y + b.h;
      let impact = s.impact;
      const jump = boarding(s),
        pose = crossingPose(s),
        fl = signature(s),
        action = gesture(s);
      const z = wide ? 1 : 0.76;
      this.oval(x, g - 1, 59 * z, 6, "#1a121bbe");
      const seat = e.adventure ? takeSeat(s) : undefined;
      const fall = e.adventure && s.over === "won" ? curtain(end, y, g, world, wide) : undefined;
      const reaction = e.adventure ? recoil(s) : undefined;
      if (s.phase === 2 || seat) {
        const left = x - 89 * z + (jump?.approach ?? 0) * 230;
        const top = g - (jump?.roof ?? rail(s));
        if (this.art.bed) {
          const bw = wide ? 224 : 164;
          c.drawImage(this.art.bed, x + (jump?.approach ?? 0) * 230 - bw / 2, top - 5, bw, g - top + 9);
        } else {
          this.cel("decks", 1, x + (jump?.approach ?? 0) * 230, top + 13 * z, 191 * z);
          this.box(left, top, 178 * z, 10, this.ink);
          this.box(left, top, 178 * z, 4, this.gold);
          this.box(left + 6, top + 9, 166 * z, 9, this.red);
          for (let i = 0; i < 4; i++) {
            const q = left + (22 + 45 * i) * z;
            this.oval(q, g - 10 * z, 10 * z, 10 * z, this.ink);
            this.oval(q, g - 10 * z, 5 * z, 5 * z, this.paper);
            this.oval(q + 3 * Math.sin(t / 80), g - 10 * z + 3 * Math.cos(t / 80), 2, 2, this.red);
            this.box(q - 10 * z, top + 10, 20 * z, 4, this.gold, 1);
          }
        }
      }
      const dest = s.attack.state === "telegraph";
      const trip = e.rain > 0 || s.staggerMs > 0 || s.over === "won";
      const stamp = s.throwMs > 0 || s.attack.state === "attack";
      const B = this.k === "B";
      if (s.phase === 3) {
        const img = this.art.rig;
        const p = cockpit(world, w, g, x, y, img.height / img.width);
        if (B) {
          // His boots are behind the rail. Both hands and the stamp clear it.
          const height = 167 * z;
          this.cel("cast", trip ? 11 : dest ? 9 : stamp ? 10 : 8, p.seatX, p.seatY - 12, height);
          this.prop(true, p.seatX - p.size * 0.28, g, p.size * 1.2);
        } else {
          const shift = fall ? 369 * Math.min(1, end / 690) ** 2 : (w - x + 127) * (seat?.approach ?? 0);
          c.drawImage(img, p.cx + shift - p.size / 2, p.base - p.height, p.size, p.height);
          if (fall) {
            const cx = Math.max(119 * fall.size, x + fall.dx);
            this.oval(cx, g - 1, 67 * fall.size, 6, "#16112577");
            this.cel("spill", fall.pose, cx + fall.x, fall.y, fall.size * 320, fall.angle);
            if (fall.after >= 0 && fall.after < 280) {
              const u = fall.after / 280;
              for (const side of [-1, 1])
                this.cel("effects", 8, cx + side * (25 + 50 * u), g - 12, 38 * (1 - u));
            }
          } else if (seat) {
            this.cel("boarding", seat.frame, x + seat.dx, y - 157 * seat.size, 320 * seat.size);
          } else {
            const wet = e.adventure && e.rain > 0 && !s.staggerMs;
            const frame = wet
              ? e.rain < 160
                ? 13
                : e.rain < 310
                  ? 12
                  : Math.sin(t / 113) > 0
                    ? 14
                    : 15
              : driverPose(s, !!s.line);
            this.cel("pilot", frame, p.driverX, p.driverY, p.driver);
          }
        }
      } else if (B) {
        this.cel(
          "cast",
          trip ? 11 : dest ? 9 : stamp ? 10 : 8,
          x,
          y - 89 * z,
          188 * z,
          0.03 * Math.sin(t / 186),
        );
      } else if (jump) {
        const foot = e.adventure && jump.land >= 0 ? g - jump.roof : y;
        this.cel("boarding", jump.frame, x + jump.dx, foot - 157 * jump.size, 320 * jump.size);
        if (e.adventure && jump.land >= 0 && jump.land < 191) {
          const u = jump.land / 191;
          for (const side of [-1, 1])
            this.cel("effects", 8, x + side * (25 + 37 * u), foot - 7, 28 * (1 - u));
        }
      } else if (pose) this.cel("crossing", pose.frame, x, y - 108 * z, 224 * z);
      else if (reaction) {
        this.cel("spill", reaction.pose, x, y - 152 * reaction.size, 320 * reaction.size);
        if (!this.reduce && reaction.time >= 0 && reaction.time < 176) {
          const u = reaction.time / 176;
          for (const side of [-1, 1])
            this.cel("effects", 8, x + side * (24 + 31 * u) * z, y - 7, 32 * z * (1 - u));
        }
      } else if (trip && !e.adventure) this.cel("duel", 2, x, y - 198 * z * (144 - soleGap(world, 2)) / 288, 198 * z);
      else if (fl)
        this.cel("flourish", fl.pose, x - fl.belt * fl.scale, y - (152 + fl.tuck) * fl.scale, 320 * fl.scale);
      else if (action !== undefined) {
        this.cel(
          action < 16 ? "gesture" : "release",
          action % 16,
          x,
          y - 188 * actorScale(s),
          400 * actorScale(s),
        );
        if (e.adventure) inHand(this, e, action, x, y);
      } else if (s.stance) {
        const draw = stanceDrawing(s, s.stance, 1, this.reduce);
        this.cel(draw.sheet, draw.frame, draw.x, draw.y, draw.size, draw.angle);
        impact = draw.contact;
      } else {
        const frame = stamp ? 1 : dest ? 3 : 0;
        const size = 216 * z;
        this.cel("duel", frame, x, y - size * (144 - soleGap(world, frame)) / 288, size);
      }
      const star = passStar(s);
      if (star) this.cel("effects", 9, star.x, star.y, 33);
      if (s.bossFlashMs)
        this.cel(
          "streaks",
          8 + Math.min(3, Math.floor((60 - s.bossFlashMs) / 16)),
          impact.x,
          impact.y,
          38,
          t / 50,
        );
    }
    if (e.open) {
      const px = e.seal;
      if (e.adventure) {
        const light = c.createLinearGradient(0, g - 96, 0, g);
        light.addColorStop(0, this.ice + "00");
        light.addColorStop(1, this.ice + "aa");
        c.fillStyle = light;
        c.fillRect(px - 29, g - 96, 58, 96);
      }
      if (world === 1) this.prop(false, px, g - 6, 58);
      else {
        this.oval(px, g - 12, 27, 7, this.ink);
        this.oval(px, g - 12, 23, 5, this.ice);
        this.cel("volley", world * 6 + (e.ready ? 1 : 4), px, g - 28, 29);
        if (e.ready) this.oval(px, g - 66, 14, 12, this.ice);
        if (e.ready) this.text("!", px, g - 65, 18, this.ink, "center", this.title);
      }
      this.box(px - 29, g - 6, 58, 10, this.ice, 3);
      for (let i = -1; i <= 1; i++) this.box(px + i * 14 - 4, g - 4, 8, 5, this.ink, 2);

      this.text("▼", px, g - 44 + (this.reduce ? 0 : 3 * Math.sin(t / 182)), 15, this.ice);
      this.box(px - 30, g - 11, 1, 9, this.paper);
      this.box(px + 29, g - 11, 1, 9, this.paper);
    }
    for (const r of s.runners) {
      const m = crewMotion(world, r.age, r.high);
      this.oval(r.x, g, 20, 3, "#13132391");
      this.cel("troupe", crewPose(r, m.frame), r.x, r.y - 7, wide ? 74 : 66, m.angle);
      if (!r.fired) this.cel("deputy", Math.min(3, Math.floor(r.age / 220)), r.x - 20, r.y - 13, 28);
    }
    for (const b of s.bursts) {
      const p = tumblePose(b, 0);
      if (p.landed < 212) this.cel("troupe", p.frame, p.x, p.y, 66, p.turn);
    }
    const landing = s.over ? finishMotion(s, end) : undefined;
    const feet = landing?.feet ?? h.y + 46,
      hx = landing?.x ?? h.x + 11;
    const side = h.dashMs ? h.dashDir : aimSide(s);
    if (end > 0 && s.over === "won" && !this.reduce) {
      for (let i = 0; i < 14; i++) {
        const d = end / 1000,
          dx = 58 + 110 * Math.sin(i * 4);
        this.cel(
          e.adventure ? "volley" : "stunts",
          e.adventure ? world * 6 + (i % 6) : i % 2 ? 6 : 5,
          a.boss.x + 44 - dx * d,
          g - 42 - (160 + 90 * Math.sin(i)) * d + 150 * d * d,
          24 + 12 * Math.cos(i),
          i + end / 99,
        );
      }
    }
    this.oval(hx, g - 1, 22, 4, "#140f15aa");
    if (e.adventure && !this.reduce && !s.over) {
      // The rocket boots exhaust along the actual dash bearing. Their rings
      // spread and lose pressure as the hunter's speed drops into the skid.
      if (h.dashMs) {
        const pressure = Math.min(1, Math.abs(h.vx) / 495);
        c.save();
        c.translate(hx - h.dashDir * 22, feet - 20);
        c.scale(h.dashDir, 1);
        for (let i = 0; i < 4; i++) {
          const u = ((170 - h.dashMs) / 135 + i / 4) % 1;
          c.globalAlpha = (1 - u) * pressure;
          c.beginPath();
          c.ellipse(-50 * u, 0, 1.4 + u * 3, 4 + u * 11, 0, 0, 2 * Math.PI);
          c.strokeStyle = this.ice;
          c.lineWidth = 2.8;
          c.stroke();
        }
        c.restore();
      }
      if (h.landMs > 0 && h.landingSpeed > 260) {
        const force = Math.min(1, h.landingSpeed / 600);
        const u = 1 - Math.min(1, h.landMs / 150);
        for (const dir of [-1, 1]) {
          this.cel("effects", 8, hx + dir * (11 + u * 24), feet - 5, 28 * force * (1 - u), 0, dir < 0);
        }
      }
    }
    c.save();
    if (h.hurtMs > 0 && t - (e.receiver?.spentAt ?? -Infinity) >= shieldRecovery && Math.floor(t / 85) % 2)
      c.globalAlpha = 0.6;
    if (this.k === "B") {
      const f = h.dashMs
        ? 6
        : h.duckMs || h.landMs || h.recoilMs
          ? 7
          : !h.grounded
            ? 5
            : Math.abs(h.stepTravel) > 0.01
              ? Math.floor(Math.abs(h.stride) / 24) % 4
              : 4;
      const height = f === 5 ? 69 : f === 6 ? 73 : 94;
      this.cel("cast", f, hx, feet - height * 0.44, 96, h.recoilMs ? 0.16 : 0, side < 0);
    } else {
      const art = hunterFrame(s, h.fireCooldown > 0, landing);
      if (art.articulated) this.parts(hunterParts(art), hx, feet, side);
      else this.cel(art.key, art.frame, hx, feet - art.sole, art.size, 0, side < 0);
    }
    c.restore();
    orbit(this, e, hx, feet);
    if (h.guardMs || h.parryMs) this.cel("effects", 9, hx + 22 * side, feet - 56, 33);
    if (h.dashMs) this.cel("stunts", 8, hx - side * 43, feet - 19, 54, 0, side < 0);
    for (const p of s.shots) {
      const a = Math.atan2(p.vy, p.vx);
      if (e.adventure && !p.deputy) {
        // Pin the leading end of every ray to its simulated contact point.
        // A card spins three rings, a runway shot has two, a plain bolt one.
        const n = p.big ? 3 : p.damage === 3 ? 2 : 1;
        const ray = n === 1 ? this.ice : this.gold;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(a);
        this.oval(-6 * n, 0, 7 * n, n + 2, ray);
        this.oval(-5 * n, 0, 5 * n, 1.5, this.paper);
        for (let i = 0; i < n; i++) {
          const opening = this.reduce ? 1 : Math.sin(t / 57 + i * 1.3);
          c.beginPath();
          c.ellipse(-8 - 9 * i, 0, 2 + opening * 0.7, 4.5 + n * 2 + opening, 0, 0, Math.PI * 2);
          c.lineWidth = n === 1 ? 1.3 : 2;
          c.strokeStyle = ray;
          c.stroke();
        }
        if (p.big) this.cel("stunts", 5, 0, 0, 34);
        c.restore();
      } else if (p.big || p.deputy) this.cel("stunts", 5, p.x, p.y, 40, a);
      else {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(a);
        if (p.damage === 3) {
          this.box(-21, -4, 23, 8, this.gold, 4);
          this.box(-29, -1, 18, 2, this.gold, 1);
        } else this.box(-12, -2, 15, 4, this.ice, 2);
        this.box(-5, -1.4, 10, 2.8, "white", 1);
        c.restore();
      }
    }
    for (const p of s.projectiles) {
      const { x, y } = p;
      if (p.crew) {
        if (p.age! < 0) {
          if (p.age! > -650) this.text("◀", w - 15, g - 50, 18, "#ffa6cf");
          continue;
        }
        this.cel("leap", flight(world, p.age!).frame, x, y, 68);
        this.cel("effects", 9, x, y - 34, 20);
        continue;
      }
      const warn = (p.age ?? 0) < 0;
      // Paint the exact footprint used by the simulation, including the
      // warning interval before the moving platform or column can hurt.
      if (p.motion === "broil" || p.motion === "flood") {
        const flood = p.motion === "flood",
          hue = flood ? this.ice : "#ff6737",
          span = p.w!;
        if (warn) {
          this.box(x, g - 48, span, 48, hue + "43");
          this.box(x, g - 3, span, 3, hue);
          this.text("▲", x + span / 2, g - 24, 15, this.paper);
        } else {
          this.box(x, y, span, p.h!, hue + "dc");
          for (let j = 5; j < span; j += 11) {
            this.oval(x + j, y + 2, 6, 3 + 2 * Math.sin(t / 96 + j), flood ? this.paper : this.gold);
            if (!flood) this.cel("effects", 7, x + j, y - 5, 21);
          }
        }
        continue;
      }
      if (p.motion === "blowhole") {
        if (warn) {
          this.box(x, g - 82, 30, 82, this.ice + "50");
          this.text("▲", x + 15, g - 30, 16, this.paper);
        } else {
          this.box(x, y, 30, Math.max(1, g - y), "#2ecad9");
          for (let r = 0; r < g - y; r += 7)
            this.oval(x + 7 + Math.sin(r / 12 + t / 66) * 3, y + r, 4, 6, this.paper);
          this.cel("stunts", 4, x + 15, y + 8, 54);
        }
        continue;
      }
      if (p.motion === "searchlight") {
        if (warn) {
          c.beginPath();
          c.moveTo(a.boss.x + 8, a.boss.y + 37);
          c.lineTo(x - 31, g);
          c.lineTo(x + 31, g);
          c.closePath();
          c.fillStyle = p.age! < -580 ? "#fff5b353" : "#ffad45a0";
          c.fill();
          this.oval(x, g - 4, 31, 6, this.gold);
        }
        this.cel("stunts", 2, x, y, 70);
        continue;
      }
      if (p.motion === "pendulum" && !warn) {
        c.beginPath();
        c.moveTo(p.center!, g - 87);
        c.lineTo(x, y);
        c.lineWidth = 3;
        c.strokeStyle = this.gold;
        c.stroke();
        this.cel("stunts", world, x, y, 46, -t / 125);
        continue;
      }
      if (p.motion === "griddle" || p.motion === "return") {
        this.cel("stunts", world, x, y, 55, world === 0 ? -t / 100 : 0, p.vx > 0);
        continue;
      }
      if (p.motion === "rewind") {
        if (!this.reduce)
          this.box(Math.min(x, p.center!), y - 1, Math.abs(x - p.center!), 2, this.gold + "89");
        if (warn) {
          this.text("◀", x, y, 16, this.gold);
          continue;
        }
      }
      if (p.w) {
        if ((p.age ?? 0) < 0) {
          this.text(p.vx > 0 ? "▶" : "◀", p.vx > 0 ? 18 : w - 18, g - 20, 20, this.gold);
          continue;
        }
        this.cel(
          "hazards",
          world * 4 + (Math.floor(t / 79) % 4),
          x + p.w / 2,
          y + p.h! / 2 - 3,
          p.w * 1.38,
          0,
          p.vx > 0,
        );
        continue;
      }

      if (warn && p.warningMs) {
        const amt = -p.age! / p.warningMs,
          trap = (p.motion === "stamp" || p.motion === "tide") && e.open && Math.abs(x - e.seal) < 29;
        const hue = trap ? this.ice : "#ffba58";
        const start = p.motion === "tide" ? g - 110 : y;
        this.box(x - 1, start, 2, g - start, hue + "c4");
        this.box(x - 12, g - 5, 24, 4, hue);
        c.beginPath();
        c.strokeStyle = hue;
        c.lineWidth = 2.4;
        c.arc(x, y, 13 + amt * 14, 0, Math.PI * 2);
        c.stroke();
      }
      if (p.motion === "chute") this.cel("stunts", 1, x, y - 8, 68);
      else if (p.pink) this.cel("deputy", deputyFrame(p.age ?? t), x, y, 38);
      else {
        const f = tokenPose(p, world);
        this.oval(x, y, p.r + 2, p.r + 2, this.paper);
        this.cel("volley", world * 6 + f.face, x, y, 2 * p.r + 16, f.angle, f.flip);
      }
    }
    if (s.returnPass) this.cel("leap", 5, s.returnPass.x, s.returnPass.y, 76, t / 102);
    if (s.injury)
      this.cel("streaks", 8 + Math.min(3, Math.floor((t - s.injury.at) / 54)), s.injury.x, s.injury.y, 58);
    returned(this, e);
    if (e.rain > 0) {
      if (e.adventure && !this.reduce) {
        const age = (s.act === 2 ? e.rules.window : 1300) - e.rain;
        const right = s.act === 2 ? a.boss.x + 42 : e.seal + 86;
        const endY = s.act === 2 ? a.boss.y + 46 : g - 80;
        for (let i = 0; i < 36; i++) {
          const u = (age - i * 13) / 370;
          if (u < 0 || u > 1) continue;
          const y = g - 9 - (g - endY) * u - (290 + 48 * Math.cos(i)) * u * (1 - u);
          const px = e.seal + (right - e.seal) * u;
          if (world === 1) this.oval(px, y, 4, 3, i % 4 ? this.ice : this.paper);
          else if (i % 6 === 0) this.cel("volley", world * 6 + i / 6, px, y, 33, u * 5, true);
        }
      }
      if (e.kind === "C") {
        const u = Math.min(1, (e.rules.window - e.rain) / 410);
        if (u < 1)
          this.cel(
            "volley",
            8,
            e.seal + (a.boss.x + 42 - e.seal) * u,
            g - 8 - (g - a.boss.y + 9) * u - 95 * 4 * u * (1 - u),
            62,
            u * 9,
          );
      }
      if (world !== 1 && !this.reduce) {
        for (let i = 0; i < 36; i++) {
          const x = (i * 137 + t * 0.16) % w,
            y = (i * 59 + t * 0.07) % g;
          if (world === 0) this.text("✦", x, y, 11, this.gold);
          if (world === 2) this.box(x, y, 14 + (i % 27), 2, this.paper + "88");
          if (world === 3) this.text("✧", x, g - y, 13, this.gold);
          if (world === 4) this.oval(x, g - y, 2 + (i % 5), 2 + (i % 5), this.ice + "99");
        }
      }
      for (let i = 0; i < (this.reduce || world !== 1 ? 0 : 90); i++) {
        const xx = (i * 89 + Math.floor(i / 5) * 12) % w,
          yy = (t * 0.52 + i * 71) % g;
        this.box(xx, yy, 1.5, 8, this.ice + "b0");
      }
      this.box(0, g - 1, w, 3, this.ice);
    }
    c.restore();
  }
}
