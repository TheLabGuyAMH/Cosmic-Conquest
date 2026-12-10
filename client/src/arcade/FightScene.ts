import Phaser from "phaser";
import { ARCADE_HERO, ARCADE_STEP_MS, type ArcadeBoss, type ArcadeMode, type ArcadeReport } from "@shared/arcade";
import { playBlip } from "@/lib/sound";
import { newSim, reportOf, step, type Sim } from "./sim";
import { takeInput, type Controls } from "./controls";

// The arena, drawn with plain shapes over the case's showdown street until the drawn art
// arrives. The fight itself is the simulation in sim.ts, stepped at a fixed rate; this
// scene only draws it, in between steps where the screen is faster than the fight.

export interface FightOptions {
  boss: ArcadeBoss;
  mode: ArcadeMode;
  seed: number;
  wide: boolean;
  suit: { color: string; trim: string };
  controls: Controls;
  // Once, a moment after the fight ends
  onOver: (report: ArcadeReport) => void;
  // The hunter's cards, for the page's Special button
  onMeter: (cards: number) => void;
  // The WebGL drawing surface was lost (the phone reclaimed it): the page pauses
  onLost: () => void;
}

// The arena is drawn at twice its size and shrunk to fit, so it stays sharp on phones.
export const RENDER_SCALE = 2;

const INK = 0x2a1d12;
const PAPER = 0xf3ead7;
const RED = 0xd3362d;
const GOLD = 0xe0a92a;
const PINK = 0xff5fa2;
const color = (css: string) => parseInt(css.replace("#", ""), 16);

const FONT_PULP = "Bangers, 'Permanent Marker', cursive";
const FONT_MARKER = "'Permanent Marker', cursive";

export class FightScene extends Phaser.Scene {
  private sim!: Sim;
  private acc = 0;
  private g!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private cueText!: Phaser.GameObjects.Text;
  private lineText!: Phaser.GameObjects.Text;
  private koText!: Phaser.GameObjects.Text;
  private popText!: Phaser.GameObjects.Text;
  private pop = { ms: 0, x: 0, y: 0 };
  private overMs = 0;
  private reported = false;
  private lastHitBlip = 0;
  private lastMeter = -1;
  private lastCue: string | null = null;
  private lastLine: string | null = null;

  constructor(private opts: FightOptions) {
    super("fight");
  }

  preload() {
    this.load.image("backdrop", this.opts.boss.scene);
  }

  create() {
    const { boss, mode, seed, wide } = this.opts;
    this.sim = newSim(boss, mode, seed, wide);
    const a = this.sim.arena;
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.centerOn(a.width / 2, a.height / 2);
    cam.setBackgroundColor("#3a2a1c");

    // The street, cropped to fill the arena, dimmed so the fight reads over it
    if (this.textures.exists("backdrop")) {
      const img = this.add.image(a.width / 2, a.height / 2, "backdrop");
      img.setScale(Math.max(a.width / img.width, a.height / img.height));
    }
    const shade = this.add.graphics();
    shade.fillStyle(INK, 0.32);
    shade.fillRect(0, 0, a.width, a.height);
    // The ground the hero stands on
    shade.fillStyle(0x6b4a2e, 1);
    shade.fillRect(0, a.ground, a.width, a.height - a.ground);
    shade.fillStyle(0x8a6440, 1);
    for (let x = 6; x < a.width; x += 22) shade.fillRect(x, a.ground + 14, 10, 3);
    shade.lineStyle(3, INK, 1);
    shade.lineBetween(0, a.ground, a.width, a.ground);

    this.g = this.add.graphics();
    this.hud = this.add.graphics();

    const text = (x: number, y: number, size: number, font: string, fill: string, stroke = 4) =>
      this.add
        .text(x, y, "", { fontFamily: font, fontSize: `${size}px`, color: fill, stroke: "#2a1d12", strokeThickness: stroke })
        .setResolution(RENDER_SCALE);
    this.add
      .text(12, 6, boss.name, { fontFamily: FONT_PULP, fontSize: "17px", color: "#f3ead7", stroke: "#2a1d12", strokeThickness: 4 })
      .setResolution(RENDER_SCALE);
    if (mode === "easy") {
      this.add
        .text(a.width - 12, a.ground + 10, "Easy", { fontFamily: FONT_PULP, fontSize: "15px", color: "#e0a92a", stroke: "#2a1d12", strokeThickness: 4 })
        .setOrigin(1, 0)
        .setResolution(RENDER_SCALE);
    }
    this.cueText = text(a.boss.x - 4, a.ground - 214, 22, FONT_PULP, "#e0a92a", 5).setOrigin(1, 0.5);
    this.lineText = text(a.width / 2, 64, 15, FONT_MARKER, "#f3ead7", 4)
      .setOrigin(0.5, 0)
      .setAlign("center")
      .setWordWrapWidth(a.width - 60);
    this.koText = text(a.width / 2, a.height * 0.42, 46, FONT_PULP, "#e0a92a", 7).setOrigin(0.5);
    this.popText = text(0, 0, 18, FONT_PULP, "#ff5fa2", 4).setOrigin(0.5).setText("Parry!").setVisible(false);

    this.game.events.on(Phaser.Core.Events.CONTEXT_LOST, this.opts.onLost);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.CONTEXT_LOST, this.opts.onLost));
    this.opts.onMeter(0);
  }

  update(_time: number, delta: number) {
    const c = this.opts.controls;
    const sim = this.sim;
    if (!c.paused && !sim.over) {
      // Never more than a quarter second at once, so a stall doesn't fast-forward the fight
      this.acc += Math.min(delta, 250);
      while (this.acc >= ARCADE_STEP_MS) {
        step(sim, takeInput(c));
        this.react();
        this.acc -= ARCADE_STEP_MS;
        if (sim.over) {
          this.acc = 0;
          break;
        }
      }
    }
    if (sim.over) {
      this.overMs += delta;
      if (!this.reported && this.overMs > 1600) {
        this.reported = true;
        this.opts.onOver(reportOf(sim));
      }
    }
    if (this.pop.ms > 0) this.pop.ms -= delta;
    this.draw(sim.over || c.paused ? 1 : this.acc / ARCADE_STEP_MS);
  }

  // Sound and shake for what just happened
  private react() {
    const sim = this.sim;
    const cam = this.cameras.main;
    for (const e of sim.events) {
      if (e === "hit") {
        if (sim.t - this.lastHitBlip > 110) {
          this.lastHitBlip = sim.t;
          playBlip("hit");
        }
      } else if (e === "hurt") {
        cam.shake(220, 0.012);
        playBlip("hurt");
      } else if (e === "parry") {
        this.pop = { ms: 650, x: sim.hero.x + ARCADE_HERO.width / 2, y: sim.hero.y - 6 };
        playBlip("parry");
      } else if (e === "phase") {
        cam.shake(320, 0.008);
        playBlip("phase");
      } else if (e === "special") {
        playBlip("special");
      } else if (e === "won" || e === "lost") {
        cam.shake(e === "won" ? 500 : 260, e === "won" ? 0.014 : 0.01);
        playBlip(e);
      }
    }
    if (sim.meter !== this.lastMeter) {
      this.lastMeter = sim.meter;
      this.opts.onMeter(sim.meter);
    }
  }

  private draw(alpha: number) {
    const sim = this.sim;
    const a = sim.arena;
    const g = this.g;
    const lerp = (from: number, to: number) => from + (to - from) * alpha;
    g.clear();

    this.drawWarning(g);
    this.drawBoss(g);

    // The hunter's shots
    for (const shot of sim.shots) {
      const x = lerp(shot.px, shot.x);
      if (shot.big) {
        // A card, thrown
        g.fillStyle(GOLD, 1);
        g.lineStyle(2, INK, 1);
        const pts = [
          new Phaser.Math.Vector2(x + 9, shot.y),
          new Phaser.Math.Vector2(x, shot.y - 8),
          new Phaser.Math.Vector2(x - 9, shot.y),
          new Phaser.Math.Vector2(x, shot.y + 8),
        ];
        g.fillPoints(pts, true);
        g.strokePoints(pts, true);
      } else {
        g.fillStyle(PAPER, 1);
        g.lineStyle(1.5, RED, 1);
        g.fillEllipse(x, shot.y, 11, 5);
        g.strokeEllipse(x, shot.y, 11, 5);
      }
    }

    // The boss's shots: pink ones can be parried
    const trim = color(sim.boss.trim);
    for (const p of sim.projectiles) {
      const x = lerp(p.px, p.x);
      const y = lerp(p.py, p.y);
      g.lineStyle(2, INK, 1);
      if (p.w !== undefined && p.h !== undefined) {
        g.fillStyle(p.pink ? PINK : trim, 1);
        g.fillRoundedRect(x, y, p.w, p.h, 5);
        g.strokeRoundedRect(x, y, p.w, p.h, 5);
        g.fillStyle(GOLD, 1);
        g.fillTriangle(x + 2, y, x + p.w / 2, y - 9, x + p.w - 2, y);
      } else {
        g.fillStyle(p.pink ? PINK : trim, 1);
        g.fillCircle(x, y, p.r);
        g.strokeCircle(x, y, p.r);
        g.fillStyle(0xffffff, p.pink ? 0.85 : 0.35);
        g.fillCircle(x - p.r * 0.35, y - p.r * 0.35, p.r * 0.3);
      }
    }

    this.drawHero(g, lerp);
    this.drawHud(a);
  }

  // What the boss is winding up to, so every attack can be seen coming
  private drawWarning(g: Phaser.GameObjects.Graphics) {
    const sim = this.sim;
    const a = sim.arena;
    const attack = sim.attack.state === "telegraph" ? sim.boss.phases[sim.phase - 1].attacks[sim.attack.index % sim.boss.phases[sim.phase - 1].attacks.length] : null;
    if (!attack) return;
    const blink = Math.floor(sim.t / 120) % 2 === 0;
    g.fillStyle(GOLD, blink ? 0.95 : 0.45);
    if (attack.kind === "wave") {
      // Arrows along the ground: jump this one
      for (let x = a.boss.x - 24; x > 8; x -= 26) g.fillTriangle(x, a.ground - 6, x + 9, a.ground - 11, x + 9, a.ground - 1);
    } else if (attack.kind === "rain") {
      // Marks along the sky
      for (let x = 22; x < a.boss.x - 20; x += 34) g.fillTriangle(x - 5, 40, x + 5, 40, x, 48);
    } else if (attack.kind === "aimed") {
      // Sights on the hunter
      const hx = sim.hero.x + ARCADE_HERO.width / 2;
      const hy = sim.hero.y + ARCADE_HERO.height / 2;
      g.lineStyle(1.5, GOLD, blink ? 0.9 : 0.4);
      g.strokeCircle(hx, hy, 16);
      g.lineBetween(hx - 22, hy, hx - 10, hy);
      g.lineBetween(hx + 10, hy, hx + 22, hy);
    }
  }

  private drawBoss(g: Phaser.GameObjects.Graphics) {
    const sim = this.sim;
    const a = sim.arena;
    const b = a.boss;
    const fill = color(sim.boss.color);
    const trim = color(sim.boss.trim);
    const winding = sim.attack.state === "telegraph";
    const lean = winding ? 5 : 0;
    // Down and sinking once beaten
    const sink = sim.over === "won" ? Math.min(60, this.overMs / 14) : 0;
    const top = a.ground - 175 + sink;
    const left = b.x + 10 + lean;
    const width = b.w - 12;
    const flash = sim.bossFlashMs > 0;
    // A shadow on the ground
    g.fillStyle(INK, 0.35);
    g.fillEllipse(left + width / 2, a.ground + 2, width + 16, 10);
    // The blaster, pointed at the hunter
    g.fillStyle(winding && Math.floor(sim.t / 90) % 2 === 0 ? GOLD : trim, 1);
    g.lineStyle(3, INK, 1);
    g.fillRoundedRect(b.x - 16 + lean, a.ground - 158 + sink, 34, 16, 4);
    g.strokeRoundedRect(b.x - 16 + lean, a.ground - 158 + sink, 34, 16, 4);
    // The body
    g.fillStyle(flash ? 0xffffff : fill, 1);
    g.fillRoundedRect(left, top, width, a.ground - top, 14);
    g.strokeRoundedRect(left, top, width, a.ground - top, 14);
    // A sash in the boss's colour
    g.fillStyle(trim, 1);
    g.fillRect(left + 3, top + 46, width - 6, 14);
    // The head
    const hx = left + width / 2;
    const hy = top - 20;
    g.fillStyle(flash ? 0xffffff : fill, 1);
    g.fillCircle(hx, hy, 28);
    g.strokeCircle(hx, hy, 28);
    g.fillStyle(INK, 1);
    if (sim.over === "won") {
      // Seeing stars
      g.lineStyle(3, INK, 1);
      for (const ex of [hx - 16, hx - 2]) {
        g.lineBetween(ex - 4, hy - 8, ex + 4, hy);
        g.lineBetween(ex + 4, hy - 8, ex - 4, hy);
      }
    } else {
      g.fillCircle(hx - 12, hy - 4, 3.5);
      g.fillCircle(hx + 2, hy - 4, 3.5);
      g.fillRect(hx - 16, hy + 9, winding ? 20 : 14, winding ? 6 : 3);
    }
    // Sparks where the hunter's shots land
    if (flash && !sim.over) {
      const sx = b.x + 12 + lean;
      const sy = sim.hero.y + ARCADE_HERO.height * 0.4;
      g.lineStyle(2.5, GOLD, 1);
      for (const [dx, dy] of [[-10, 0], [-7, -7], [-7, 7], [0, -10], [0, 10]]) g.lineBetween(sx + dx * 0.4, sy + dy * 0.4, sx + dx, sy + dy);
    }
  }

  private drawHero(g: Phaser.GameObjects.Graphics, lerp: (from: number, to: number) => number) {
    const sim = this.sim;
    const h = sim.hero;
    if (sim.over === "lost" && Math.floor(this.overMs / 200) % 2 === 1) return;
    if (h.hurtMs > 0 && Math.floor(h.hurtMs / 80) % 2 === 1) return;
    const x = lerp(h.px, h.x);
    const y = lerp(h.py, h.y);
    const w = ARCADE_HERO.width;
    const suit = color(this.opts.suit.color);
    const trim = color(this.opts.suit.trim);
    if (h.dashMs > 0) {
      g.lineStyle(2, PAPER, 0.8);
      for (const dy of [12, 20, 28]) g.lineBetween(x - h.dashDir * 6, y + dy, x - h.dashDir * 22, y + dy);
    }
    // Shadow
    g.fillStyle(INK, 0.3);
    g.fillEllipse(x + w / 2, sim.arena.ground + 2, 22, 6);
    // Legs, running when on the move
    const stride = h.grounded && h.px !== h.x ? Math.sin(sim.t / 55) * 3 : 0;
    g.fillStyle(trim, 1);
    g.lineStyle(2, INK, 1);
    g.fillRect(x + 4, y + 26 + stride, 6, 8 - stride);
    g.fillRect(x + 12, y + 26 - stride, 6, 8 + stride);
    // The suit
    g.fillStyle(suit, 1);
    g.fillRoundedRect(x, y + 9, w, 20, 5);
    g.strokeRoundedRect(x, y + 9, w, 20, 5);
    // The raygun, always toward the boss
    g.fillStyle(GOLD, 1);
    g.fillRect(x + w - 2, y + 13, 10, 5);
    g.strokeRect(x + w - 2, y + 13, 10, 5);
    // The helmet
    g.fillStyle(PAPER, 1);
    g.fillCircle(x + w / 2, y + 6, 9);
    g.strokeCircle(x + w / 2, y + 6, 9);
    g.fillStyle(trim, 1);
    g.fillRect(x + w / 2 + (h.facing > 0 ? 0 : -8), y + 3, 8, 5);
  }

  private drawHud(a: Sim["arena"]) {
    const sim = this.sim;
    const hud = this.hud;
    hud.clear();
    // The boss's health, with a notch where each phase begins
    // Short of the top right corner, where the page's pause button sits
    const barX = 12;
    const barW = a.width - 24 - 40;
    hud.fillStyle(INK, 0.85);
    hud.fillRoundedRect(barX - 2, 30, barW + 4, 12, 4);
    hud.fillStyle(RED, 1);
    hud.fillRoundedRect(barX, 32, Math.max(0, barW * (sim.bossHp / sim.bossMaxHp)), 8, 3);
    hud.fillStyle(PAPER, 0.9);
    for (const p of sim.boss.phases.slice(1)) hud.fillRect(barX + barW * p.at - 1, 30, 2, 12);

    // The hunter's hearts and cards, on the ground band
    const y = a.ground + 12;
    for (let i = 0; i < ARCADE_HERO.hp; i++) {
      const x = 14 + i * 20;
      hud.lineStyle(2, INK, 1);
      hud.fillStyle(i < sim.hero.hp ? RED : 0x4a3424, 1);
      hud.fillCircle(x, y + 4, 5);
      hud.fillCircle(x + 7, y + 4, 5);
      hud.fillTriangle(x - 5, y + 6, x + 12, y + 6, x + 3.5, y + 15);
    }
    for (let i = 0; i < ARCADE_HERO.meterMax; i++) {
      const x = 82 + i * 14;
      hud.fillStyle(0x4a3424, 1);
      hud.fillRoundedRect(x, y, 10, 15, 2);
      const fill = i < sim.meter ? 1 : i === sim.meter ? sim.hitsTowardCard / ARCADE_HERO.hitsPerCard : 0;
      if (fill > 0) {
        hud.fillStyle(GOLD, i < sim.meter ? 1 : 0.55);
        hud.fillRect(x, y + 15 * (1 - fill), 10, 15 * fill);
      }
      hud.lineStyle(1.5, INK, 1);
      hud.strokeRoundedRect(x, y, 10, 15, 2);
    }

    if (sim.cue !== this.lastCue) {
      this.lastCue = sim.cue;
      this.cueText.setText(sim.cue ?? "");
    }
    const line = sim.line?.text ?? null;
    if (line !== this.lastLine) {
      this.lastLine = line;
      this.lineText.setText(line ? `"${line}"` : "");
    }
    if (sim.over && !this.koText.text) {
      this.koText.setText(sim.over === "won" ? "Knockout!" : "Downed!");
      this.koText.setColor(sim.over === "won" ? "#e0a92a" : "#f3ead7");
    }
    this.koText.setScale(sim.over ? Math.min(1, 0.4 + this.overMs / 300) : 1);
    this.popText.setVisible(this.pop.ms > 0);
    if (this.pop.ms > 0) this.popText.setPosition(this.pop.x, this.pop.y - (650 - this.pop.ms) / 30).setAlpha(Math.min(1, this.pop.ms / 300));
  }
}
