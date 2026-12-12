import Phaser from "phaser";
import { routeFor, ARCADE_HERO, ARCADE_STEP_MS, type ArcadeBoss, type ArcadeMode, type ArcadeReport } from "@shared/arcade";
import { bountyById } from "@shared/game";
import { API_BASE } from "@/lib/queryClient";
import { playBlip, playCrewVoice } from "@/lib/sound";
import { newSim, reportOf, step, type Sim } from "./sim";
import { takeInput, type Controls } from "./controls";

// The simulation owns timing and hit boxes. This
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
  onAct: (act: number) => void;
  onArtError: () => void;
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

// Bottom transparent rows per frame, measured on each protected 288px sheet.
// Plant the painted soles on the platform, even on a crouch or follow-through.
const SOLE = [
  [4,5,3,13,4,28,26,13,18,7], [4,5,4,17,4,20,39,8,28,2],
  [4,3,2,14,4,20,36,9,22,7], [3,4,4,26,12,33,37,10,29,5],
  [2,3,4,19,11,30,32,10,26,3],
];

const FONT_PULP = "Bangers, 'Permanent Marker', cursive";
const FONT_MARKER = "'Permanent Marker', cursive";

export class FightScene extends Phaser.Scene {
  private sim!: Sim;
  private acc = 0;
  private backgrounds: Phaser.GameObjects.Image[] = [];
  private cels: Phaser.GameObjects.Image[] = [];
  private used = 0;
  private title!: Phaser.GameObjects.Text;
  private caption!: Phaser.GameObjects.Text;
  private marquee!: Phaser.GameObjects.Text;
  private tally!: Phaser.GameObjects.Text;
  private broken = false;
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
  private lastCry = 0;
  private lastMeter = -1;
  private lastCue: string | null = null;
  private lastLine: string | null = null;

  constructor(private opts: FightOptions) {
    super("fight");
  }

  preload() {
    const { boss } = this.opts;
    this.load.on("loaderror", () => { this.broken = true; });
    const locations = bountyById(boss.bounty)!.locations!;
    [...locations.map(l => l.image), boss.scene].forEach((src, i) => this.load.image("set" + i, src));
    for (const [name, frameWidth] of [["flight", 192], ["follies", 160], ["stunts", 192], ["hunter", 192], ["aim", 192], ["crew", 152], ["stride", 168], ["effects", 96]] as const) {
      this.load.spritesheet(name, "./game/serial/" + name + ".webp", { frameWidth, frameHeight: frameWidth });
    }
    this.load.spritesheet("decks", "./game/serial/decks.webp", { frameWidth: 640, frameHeight: 84 });
    this.load.image("rig", API_BASE + "/api/art/boss/" + boss.bounty + "/rig.webp");
    this.load.image("lift", "./game/serial/lift.webp");
    this.load.spritesheet("rival", API_BASE + "/api/art/boss/" + boss.bounty + "/duel.webp", { frameWidth: 288, frameHeight: 288 });
  }

  create() {
    if (this.broken) {
      this.opts.onArtError();
      return;
    }
    const { boss, mode, seed, wide } = this.opts;
    this.sim = newSim(boss, mode, seed, wide);
    const a = this.sim.arena;
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.centerOn(a.width / 2, a.height / 2);
    cam.setBackgroundColor("#3a2a1c");
    this.backgrounds = [0,1,2].map(i => {
      const bg = this.add.image(0, a.ground/2, "set" + i).setOrigin(0, .5);
      bg.setScale(Math.max(a.width * (i === 2 ? 1.09 : 1.48) / bg.width, a.ground * 1.08 / bg.height));
      return bg.setTint(0xfff7eb);
    });
    const shade = this.add.graphics();
    shade.fillStyle(0x2a1827, 0.18).fillRect(0, 0, a.width, a.height);
    shade.fillStyle(0x301b12).fillRect(0, a.ground, a.width, a.height - a.ground);
    shade.fillStyle(0x593b2a).fillRect(0, a.ground, a.width, a.height - a.ground - 37);
    shade.fillStyle(GOLD).fillRect(0, a.ground, a.width, 3);
    this.g = this.add.graphics();
    this.hud = this.add.graphics().setDepth(5);

    const text = (x: number, y: number, size: number, font: string, fill: string, stroke = 4) =>
      this.add
        .text(x, y, "", { fontFamily: font, fontSize: `${size}px`, color: fill, stroke: "#2a1d12", strokeThickness: stroke })
        .setResolution(RENDER_SCALE).setDepth(6);
    this.title = text(12, 6, 17, FONT_PULP, "#f3ead7");
    this.tally = text(165, a.height-26, 15, FONT_PULP, "#f3ead7");
    this.marquee = text(a.width/2, 35, 26, FONT_PULP, "#f9be43", 5).setOrigin(.5).setAlign("center").setWordWrapWidth(a.width-40);
    this.caption = text(a.width/2, a.height-74, 16, "Georgia, serif", "#331c10", 0).setOrigin(.5,0).setAlign("center").setWordWrapWidth(a.width-42);
    if (mode === "easy") {
      this.add
        .text(a.width - 12, a.height - 26, "Easy", { fontFamily: FONT_PULP, fontSize: "15px", color: "#e0a92a", stroke: "#2a1d12", strokeThickness: 4 })
        .setOrigin(1, 0).setDepth(6)
        .setResolution(RENDER_SCALE);
    }
    this.cueText = text(a.width/2, 65, 22, FONT_PULP, "#e0a92a", 5).setOrigin(.5, 0.5);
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
    if (this.broken) return;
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
    if (sim.over && !c.paused) {
      this.overMs += delta;
      if (!this.reported && this.overMs > 1600) {
        this.reported = true;
        this.opts.onOver(reportOf(sim));
      }
    }
    if (!c.paused && this.pop.ms > 0) this.pop.ms -= delta;
    this.draw(sim.over || c.paused ? 1 : this.acc / ARCADE_STEP_MS);
  }

  // Sound and shake for what just happened
  private react() {
    const sim = this.sim;
    const cam = this.cameras.main;
    for (const e of sim.events) {
      if (e === "duel" || e === "scene") this.opts.onAct(sim.act);
      if (sim.act < 2 && sim.t - this.lastCry > 1150 &&
          (e === "throw" || (e === "pop" && sim.stats.cleared % 3 === 1))) {
        playCrewVoice(routeFor(sim.boss.bounty).frame, e === "pop");
        this.lastCry = sim.t;
      }
      if (e === "hit") {
        if (sim.t - this.lastHitBlip > 110) {
          this.lastHitBlip = sim.t;
          playBlip("hit");
        }
      } else if (e === "hurt") {
        cam.shake(220, 0.012);
        playBlip("hurt");
      } else if (e === "parry") {
        this.popText.setText(sim.staggerMs ? "Counter!" : "Parry!");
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
      } else playBlip(e, routeFor(sim.boss.bounty).frame);
    }
    if (sim.meter !== this.lastMeter) {
      this.lastMeter = sim.meter;
      this.opts.onMeter(sim.meter);
    }
  }

  // Reuse image objects. A frame switch changes the drawing, never its hit box.
  private cel(key: string, frame: number, x: number, y: number, size: number) {
    const img = this.cels[this.used] ??= this.add.image(0, 0, key, frame).setDepth(2);
    this.used++;
    return img.setVisible(true).setTexture(key, frame).setOrigin(.5)
      .setPosition(x,y).setDisplaySize(size,size).setRotation(0).setAlpha(1).clearTint().setTintMode(Phaser.TintModes.MULTIPLY).setFlipX(false);
  }

  // A warm ink keyline keeps the small cast legible over busy location art.
  private actor(key: string, frame: number, x: number, y: number, size: number, flip = false) {
    this.cel(key,frame,x+1,y+2,size+3).setFlipX(flip).setTint(0x241207).setTintMode(Phaser.TintModes.FILL);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      this.cel(key,frame,x+dx*1.12,y+dy*1.12,size).setFlipX(flip).setTint(0xffefbd).setTintMode(Phaser.TintModes.FILL);
    }
    return this.cel(key,frame,x,y,size).setFlipX(flip);
  }

  private draw(alpha: number) {
    const sim = this.sim;
    const a = sim.arena;
    const g = this.g;
    const route = routeFor(sim.boss.bounty);
    const location = bountyById(sim.boss.bounty)!.locations![sim.act];
    const progress = sim.travelMs / route.ms;
    const duel = sim.act === 2;
    const lerp = (from: number, to: number) => from + (to - from) * alpha;
    g.clear();
    this.used = 0;
    this.backgrounds.forEach((bg, i) => {
      bg.setVisible(i === sim.act);
      bg.x = -(bg.displayWidth - a.width) * (duel ? .5 : progress);
    });
    // Lights in the distance and faster passing platform joints give each
    // chase two depths of motion without moving the player's landing surface.
    if (!sim.reel) this.drawAtmosphere(route.frame);
    // Behind the actors, a darkened apron and moving footlights mark the floor.
    for (let i=0; i<12; i++) {
      g.fillStyle(0x150e09, .043 * (i+1)).fillRect(0, a.ground-144+i*12, a.width, 12);
    }
    const reel = sim.reel > 0;
    this.marquee.setVisible(reel);
    this.caption.setVisible(reel);
    this.title.setVisible(!reel);
    this.tally.setVisible(!reel);
    this.hud.setVisible(!reel);
    if (reel) {
      g.fillStyle(INK, .56).fillRect(0,0,a.width,a.height);
      g.fillStyle(GOLD).fillRect(0, 12, a.width, 3).fillRect(0,a.ground-3,a.width,3);
      this.marquee.setText(duel ? sim.boss.name : location.name);
      g.fillStyle(PAPER).fillRect(0,a.height-87,a.width,87);
      g.lineStyle(2,0x95471f).strokeRect(5,a.height-82,a.width-10,77);
      this.caption.setText(duel ? "“" + sim.boss.call + "”" : route.beats[sim.act]);
      this.caption.y = a.height - 44 - this.caption.height / 2;
      // Hold on the illustration while the player reads the page.
      const foot = a.height - 90;
      this.cel("hunter", 0, a.width*.27, foot, 178).setOrigin(.5,1);
      this.cel(duel ? "rival" : "crew", duel ? 0 : route.frame*2+1,
        a.width*.73, foot, duel ? 192 : 130).setOrigin(.5,1);
      this.hideSpare();
      return;
    }
    const scroll = duel ? 0 : (sim.travelMs * .15) % 239;
    for (let x = -scroll; x < a.width; x += 239) {
      this.cel("decks",route.frame,x,a.ground-1,240).setOrigin(0).setDisplaySize(240,a.height - a.ground - 35);
    }
    this.title.setText(duel ? sim.boss.name + "   /   " + sim.phase + " of 3" : (sim.act+1) + "   /   " + location.name);
    this.tally.setText(duel ? "Cards" : route.crew + "  × " + sim.stats.cleared);
    for (const l of sim.ledges) {
      const lx = lerp(l.px ?? l.x, l.x), ly = lerp(l.py ?? l.y, l.y);
      this.cel("lift",0,lx+l.w/2,ly+10,l.w).setDisplaySize(l.w,21);
      this.cel("decks",route.frame,lx,ly,l.w).setOrigin(0).setDisplaySize(l.w,11);
    }
    if (duel) {
      this.drawWarning(g);
      const b = a.boss;
      const down = sim.over === "won";
      // Ready, crouch, wind up, release, follow through, recover. The throw
      // starts on the very tick the projectile leaves the rival's hand.
      const braced = sim.attack.state === "telegraph";
      const walking = sim.phase === 1 && sim.walking && !braced;
      const pose = down || sim.staggerMs > 0 || (sim.line && sim.phase > 1 && sim.line.ms > 1300) ? 2
        : sim.throwMs > 210 ? 1 : sim.throwMs > 80 ? 5 : sim.throwMs > 0 ? 3
        : braced ? (sim.attack.ms < 390 ? 4 : 3)
        : sim.attack.state === "attack" && sim.attack.nextMs < 230 ? 4
        : walking ? 6 + Math.floor(sim.footwork / 12) % 4 : 0;
      const bx = b.x + 42 - [0, 12, 0, 4, -3, 9, 0, 0, 0, 0][pose];
      const foot = b.y + b.h;
      const wide = a.width > 400;
      const rigSize = (sim.phase === 3 ? 199 : 181) * (wide ? 1 : .81);
      g.fillStyle(INK,.55).fillEllipse(bx,a.ground-1,sim.phase === 1 ? 84 : 136,10);
      if (sim.phase > 1) {
        // The chassis enters sideways while the rider vaults up. Keep the
        // native aspect ratio and the bottom of the hull above the deck.
        const approach = Math.max(0, 1 - (a.ground-foot)/99);
        const center = b.x + 48 + 230 * approach**2;
        const rig = this.cel("rig",0,center,0,rigSize);
        const height = rigSize * rig.height / rig.width;
        rig.setDisplaySize(rigSize,height);
        rig.y = Math.min(a.ground-height/2+1,foot+rigSize*.135);
        this.cel("lift",0,center-5,rig.y-rigSize*.135+4,124).setDisplaySize(124,15);
        if (sim.phase === 3) {
          const trail = (sim.t % 540)/540;
          this.cel("effects",8,b.x+97+12*trail,foot+13-42*trail,16+23*trail).setAlpha(1-trail);
        }
      }
      // Keep each drawing's planted foot at the same height. The widest
      // poses need more space, and the upper lane has less headroom.
      const scale = wide ? (sim.phase === 1 ? 1.46 : 1.08) : 1.06;
      const size = [126, 155, 125, 124, 131, 139, 135, 118, 131, 131][pose] * scale;
      const sole = size * SOLE[route.frame][pose] / 288;
      const fall = down ? Math.min(1, this.overMs / 650) : 0;
      const recoil = sim.staggerMs > 0 ? 12 * Math.sin(sim.staggerMs * Math.PI / 650) : 0;
      this.actor("rival",pose,bx+recoil+fall*24,foot+1-size/2+sole-35*Math.sin(Math.PI*fall)+fall*12,size);
      if (sim.staggerMs > 0 || down) {
        for (let i = 0; i < 3; i++) {
          const t = (sim.t+this.overMs)/165 + i*2.094;
          this.cel("effects",5,bx+36*Math.cos(t),foot-size*.93+8*Math.sin(t),16).setRotation(t);
        }
      }
      if (down) this.cel("effects",8,bx,foot-16,64).setAlpha(Math.max(0,1-this.overMs/650));
      else if (sim.bossFlashMs > 0) this.cel("stunts",7,b.x+13,b.y+28,27+(60-sim.bossFlashMs)*.38)
        .setRotation(sim.stats.shotsHit * .7).setAlpha(Math.min(1,sim.bossFlashMs/35));
      if (sim.attack.state === "telegraph") this.cel("effects",route.frame,b.x-4,b.y+18,32);
    } else {
      for (const r of sim.runners) {
        const pose = r.flash ? 2 : r.castMs ? 1 : !r.fired && r.age > 540 ? 0 : -1;
        const size = a.width > 400 ? 69 : 59;
        const dx = r.flash > 0 ? 6*r.flash/90 : r.castMs > 0 ? -5*r.castMs/155 : 0;
        const cycle = Math.floor(r.age/105)%4;
        const alt = pose >= 0 ? pose : cycle === 1 ? 0 : cycle === 3 ? 1 : -1;
        const sprite = this.actor(alt < 0 ? "crew" : "follies",
          alt < 0 ? route.frame*2 + cycle/2 : route.frame*4 + alt,
          lerp(r.px,r.x)+dx, lerp(r.py,r.y) + 25 - size*.46, size);
        if (r.flash > 0) sprite.setTint(0xe86429).setTintMode(Phaser.TintModes.SCREEN);
        if (!r.fired) this.cel("effects",9,r.x-10,r.y-27,18);
      }
      for (const b of sim.bursts) {
        const age = 1 - b.ms / 440;
        if (age < .77) {
          this.cel("follies",route.frame*4+3,b.x+43*age,b.y-140*age+190*age*age,67)
            .setRotation(age*4).setAlpha(Math.min(1, (.77-age)*4));
        }
        this.cel("effects", b.ms > 340 ? 7 : 8, b.x, b.y - 18*age, 34 + 39*age).setAlpha(Math.min(1,b.ms/140));
        for (let n=0; n<5; n++) {
          const angle = 1.257*n + b.y;
          const distance = 16 + 36*age;
          this.cel("effects",5,b.x+distance*Math.cos(angle),b.y+distance*Math.sin(angle)-16*age,15-11*age)
            .setRotation(angle+age*2).setAlpha(1-age);
        }
      }
    }

    // The hunter's shots
    for (const shot of sim.shots) {
      const x = lerp(shot.px, shot.x);
      const y = lerp(shot.py, shot.y);
      if (shot.big) {
        this.cel("stunts",5,x,y,39).setFlipX(true).setRotation(sim.t/97);
      } else {
        const dx = shot.vx / ARCADE_HERO.shotSpeed, dy = shot.vy / ARCADE_HERO.shotSpeed;
        g.fillStyle(0x46fff3,.8).fillTriangle(x-26*dx,y-26*dy,x+4*dy,y-4*dx,x-4*dy,y+4*dx);
        g.fillStyle(0x83fff8).fillCircle(x,y,4.5);
        g.lineStyle(1.25, 0x0a4749).strokeCircle(x,y,4.5);
        g.fillStyle(0xffffff).fillCircle(x+1,y-1,2.5);
      }
    }

    for (const p of sim.projectiles) {
      const x = lerp(p.px, p.x);
      const y = lerp(p.py, p.y);
      if (y > a.ground + 4 || y < 34) continue;
      if ((p.age ?? 0) < 0) {
        const radius = p.motion === "chute" ? 22 : p.motion === "blowhole" ? 16 : 11;
        g.fillStyle(GOLD,.26).fillRect(x-radius,50,radius*2,a.ground-50);
        g.lineStyle(2,PAPER,.94).lineBetween(x-radius,a.ground-2,x+radius,a.ground-2);
        if (p.motion === "chute" || p.motion === "blowhole") {
          this.cel("stunts",route.frame,x,y,33).setAlpha(.75);
          continue;
        }
        g.lineStyle(2,GOLD,.9).strokeCircle(x,y,12);
        this.cel("effects",p.pink ? 9 : route.frame,x,y,21);
        continue;
      }
      if (p.motion === "blowhole") {
        const h = Math.max(1, a.ground-y);
        for (let j=0; j<h; j+=4) {
          const ripple = Math.sin(sim.t*.021 + j*.12);
          const w = 14 + ripple*2 + 6*(1-j/h)**6;
          const cx = x+15 + ripple;
          g.fillStyle(0x0d596d).fillRect(cx-w-1,y+j,w*2+2,5);
          g.fillStyle(0x25bdc9).fillRect(cx-w,y+j,w*2,5);
          g.fillStyle(0x91f8eb).fillRect(cx-w+2,y+j,w*.43,5);
          g.fillStyle(0xe5ffed).fillRect(cx+w-4,y+j,2,5);
        }
        for (let j=0;j<7;j++) {
          const u = (sim.t/310 + j*.417) % 1;
          g.fillStyle(0xfafff2,.9).fillEllipse(x+15+(j%2 ? 1 : -1)*(20+10*u),y+u*h,3,6);
        }
        this.cel("stunts",4,x+15,y+9,58);
        this.cel("stunts",4,x+15,a.ground-9,43).setAlpha(.78);
        continue;
      }
      if (p.motion === "pendulum") {
        g.lineStyle(5,INK).lineBetween(p.center!,a.ground-87,x,y);
        g.lineStyle(2,GOLD).lineBetween(p.center!,a.ground-87,x,y);
        this.cel("stunts",3,x,y,44).setRotation(-sim.t / 125);
        continue;
      }
      if (p.motion === "return" || p.motion === "griddle" || p.motion === "chute") {
        const parcel = p.motion === "chute";
        this.cel("stunts",route.frame,x,y-(parcel ? 12 : 0),parcel ? 72 : 55)
          .setFlipX(p.vx > 0).setRotation(p.motion === "griddle" ? -sim.t/105 : 0);
        continue;
      }
      if (p.w && p.h) {
        g.fillStyle(color(sim.boss.trim)).fillRoundedRect(x,y,p.w,p.h,4);
        g.lineStyle(2, PAPER).strokeRoundedRect(x,y,p.w,p.h,4);
      }
      const size = p.w ? 25 : (p.r * 2 + 10);
      if (p.pink) g.fillStyle(PINK,.68).fillCircle(x,y,size*.58);
      if (!p.pink && !p.w) {
        // A rim around enemy fire keeps it visible even over the darker sets.
        g.fillStyle(0x240d06,.68).fillCircle(x,y,size*.62);
        g.lineStyle(1.25,0xffc866,.95).strokeCircle(x,y,size*.6);
      }
      this.cel("effects",p.pink ? 9 : route.frame,x+(p.w??0)/2,y+(p.h??0)/2,size)
        .setRotation(p.pink || route.frame === 2 ? 0 : sim.t/320);
    }
    const h = sim.hero;
    const x = lerp(h.px,h.x) + ARCADE_HERO.width/2;
    const feet = lerp(h.py,h.y) + ARCADE_HERO.height;
    const running = (!duel && feet > a.ground-2) || Math.abs(h.vx) > 10;
    const hurt = sim.over === "lost" || h.hurtMs > 820;
    const dash = h.dashMs > 0;
    const takeoff = h.vy < -355 ? 0 : h.vy < -140 ? 1 : h.vy < 115 ? 2 : h.vy < 345 ? 6 : 3;
    const flight = sim.over === "won" ? 7 : dash ? 5 : !h.grounded ? takeoff : h.landMs > 0 ? 4 : -1;
    const stride = running && !hurt && flight === -1;
    const frame = Math.floor(sim.t / 100) % 8;
    const radius = Math.max(12,38-(a.ground-feet)*.12);
    g.fillStyle(INK,.49).fillEllipse(x,a.ground-1,radius,5);
    if (stride || h.landMs > 0) {
      const gait = h.landMs > 0 ? 1-h.landMs/95 : (h.stride%43)/43;
      this.cel("stunts",6,x-12-18*gait,feet-7,41+16*gait).setAlpha(.88*(1-gait));
    }
    if (dash) {
      const sign = h.dashDir;
      for (let i=3;i>0;i--) this.cel("flight",5,x-sign*14*i,feet-22,83).setFlipX(sign<0).setAlpha(.24/i);
      this.cel("stunts",8,x-sign*44,feet-20,48).setFlipX(sign<0);
    }
    const boot = Math.floor(h.stride/11)%8;
    const contact = [157,155,158,148,152,156,157,158][boot] / 168 - .5;
    const hero = hurt ? this.actor("hunter",5,x,feet-33,68)
      : flight >= 0 ? this.actor("flight",flight,x,feet-[33,32,30,34,24,21,29,35][flight],
          [70,69,64,71,66,86,75,73][flight],dash && h.dashDir<0)
      : stride ? this.actor("stride",boot,x,feet-75*contact,75)
      : h.fireCooldown ? this.actor("aim",frame,x,feet-35,72)
      : this.actor("hunter",0,x,feet-33,68);
    if (this.opts.suit.color !== "#b9bec4") hero.setTint(color(this.opts.suit.color)).setTintMode(Phaser.TintModes.OVERLAY);
    if (h.hurtMs>0 && Math.floor(h.hurtMs/90)%2) hero.setAlpha(.5);
    if (h.fireCooldown > 92 && !hurt && !dash && !sim.over) {
      const tip = stride ? [30,46] : flight >= 0 ? [29,[51,46,28,43,38,28,45][flight]]
        : [29,[56,50,56,48,46,45,52,54][frame]];
      this.cel("effects",5,x+tip[0],feet-tip[1],16);
    }
    this.hideSpare();
    this.drawHud(a);
  }

  // Set dressing is visual only. Use the simulation clock so it freezes on pause.
  private drawAtmosphere(world: number) {
    const { t, arena, travelMs } = this.sim;
    const g = this.g;
    for (let i = 0; i < 20; i++) {
      const span = arena.width + 120;
      const x = ((i * 137 + 60 - travelMs * (.025 + (i%4) * .007)) % span + span) % span - 60;
      const y = 52 + (i * 71) % (arena.ground - 95);
      const light = (1 + Math.sin(t / 380 + i*5)) / 2;
      if (world === 0) {
        g.fillStyle(0xffec96, .54 * light).fillCircle(x, y, 1 + light);
        g.fillStyle(0xfff5d8, .7 * light).fillRect(x-.5, y-4, 1, 8);
      } else if (world === 1) {
        const dust = (x - t*.06 + span*100) % span;
        g.fillStyle(0xffd4a0,.42).fillEllipse(dust,y+6*light,9,1.4);
      } else if (world === 2) {
        g.fillStyle(0xe1fff5,.06).fillEllipse(x+40*light,y,182,19+light*12);
      } else if (world === 3) {
        const streak = (x - t*.18 + span*100) % span;
        g.fillStyle(0xffeda9,.35).fillRect(streak,y,12+light*20,1);
      } else {
        const rise = 47 + ((i*37 + 0.04*t) % (arena.ground - 68));
        g.lineStyle(.9,0xa6fff6,.42).strokeCircle(x + 6*light,arena.ground+22-rise,1.5 + i%4);
      }
    }
  }

  private hideSpare() {
    for (let i=this.used;i<this.cels.length;i++) this.cels[i].setVisible(false);
  }

  // What the boss is winding up to, so every attack can be seen coming
  private drawWarning(g: Phaser.GameObjects.Graphics) {
    const sim = this.sim;
    const a = sim.arena;
    const attack = sim.attack.state === "telegraph" ? sim.boss.phases[sim.phase - 1].attacks[sim.attack.index % sim.boss.phases[sim.phase - 1].attacks.length] : null;
    if (!attack) return;
    const blink = Math.floor(sim.t / 120) % 2 === 0;
    g.fillStyle(GOLD, blink ? 0.95 : 0.45);
    if (attack.kind === "wave" || attack.kind === "griddle") {
      // Arrows along the ground: jump this one
      for (let x = a.boss.x - 24; x > 8; x -= 26) g.fillTriangle(x, a.ground - 6, x + 9, a.ground - 11, x + 9, a.ground - 1);
    } else if (attack.kind === "rain" || attack.kind === "chute") {
      // Marks along the sky
      for (let x = 22; x < a.boss.x - 20; x += 34) g.fillTriangle(x - 5, 40, x + 5, 40, x, 48);
    } else if (attack.kind === "pendulum" || attack.kind === "return") {
      this.cel("stunts",routeFor(sim.boss.bounty).frame,a.boss.x-8,a.boss.y+106,49)
        .setRotation(sim.t/240).setAlpha(blink ? .96 : .74);
    } else if (attack.kind === "blowhole") {
      const x = sim.hero.x + 11;
      g.fillTriangle(x-12,a.ground-4,x,a.ground-15,x+12,a.ground-4);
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

  private drawHud(a: Sim["arena"]) {
    const sim = this.sim;
    const hud = this.hud;
    hud.clear();
    // Keep the hearts, cards and count above all effects and vehicle art.
    hud.fillStyle(0x301b12).fillRect(0,a.height-37,a.width,37);
    hud.fillStyle(0x1e1110,.56).fillRect(0,0,a.width,27);
    // The boss's health, with a notch where each phase begins
    // Short of the top right corner, where the page's pause button sits
    const barX = 12;
    const barW = a.width - 24 - 40;
    hud.fillStyle(INK, 0.85);
    hud.fillRoundedRect(barX - 2, 30, barW + 4, 12, 4);
    const duel = sim.act === 2;
    const fraction = duel ? sim.bossHp / sim.bossMaxHp : sim.travelMs / routeFor(sim.boss.bounty).ms;
    hud.fillStyle(duel ? RED : GOLD, 1);
    if (fraction > 0) hud.fillRect(barX, 32, barW * fraction, 8);
    hud.fillStyle(PAPER, 0.9);
    if (duel) for (const p of sim.boss.phases.slice(1)) hud.fillRect(barX + barW * p.at - 1, 30, 2, 12);

    // The hunter's hearts and cards, on the ground band
    const y = a.height - 25;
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
    const line = sim.cue ? null : sim.line?.text ?? null;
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
