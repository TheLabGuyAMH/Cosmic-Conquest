import { bedWidth, boarding, rail, takeSeat } from "./boarding";
import { scattering, tokenPose } from "./volley";
import { drawTown, listen, type StreetLife } from "./town";
import { kick } from "./movement";
import { callFace } from "./acting";
import { rollingFrame } from "./machinery";
import { actorScale, gesture, heldProp } from "./gesture";
import { stanceParts } from "./stance";
import { hunterParts, type Piece } from "./stride";
import { streetSpeed } from "./course";
import { crossingCue, crossingPose, aimSide, leadingEdge, passDust, passStar } from "./crossing";
import { flourishPose, signature } from "./rivals";
import { bounceMs, curtain, debris, landingMs, recoil, scatter } from "./spill";
import { axle, cockpit as cockpitMount, driverPose } from "./cockpit";
import { hunterFrame, finishMotion, finishSounds } from "./hunter";
import Phaser from "phaser";
import { deputyFrame, leaveStreet, WINDUP } from "./pursuit";
import { tumblePose } from "./tumble";
import { flight } from "./relay";
import { crewMotion, crewPose } from "./crew";
import { routeFor, REEL_MS, ARCADE_HERO, ARCADE_STEP_MS, type ArcadeBoss, type ArcadeMode, type ArcadeReport } from "@shared/arcade";
import { bountyById } from "@shared/game";
import { API_BASE } from "@/lib/queryClient";
import { playBlip, playCrewVoice, voiceTime } from "@/lib/sound";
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
  [4,5,3,13,5,28,26,13,18,7,5,4,5,5,7,6,6,5,7,11,10,8,9,7,7,10,8,9],
  [4,5,4,17,4,20,39,8,32,2,5,2,5,4,7,6,7,6,8,9,8,7,9,9,6,5,9,8],
  [4,4,2,14,4,20,37,9,23,8,4,2,4,5,6,6,6,5,8,9,11,8,7,7,8,8,8,9],
  [3,4,4,27,12,33,37,10,30,5,4,6,4,5,7,7,6,5,6,9,8,8,9,7,7,8,11,8],
  [2,3,4,19,11,30,33,10,26,3,5,5,5,5,5,7,7,6,7,9,9,9,12,6,5,9,9,4],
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
  private readonly stillCall = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  private marquee!: Phaser.GameObjects.Text;
  private tally!: Phaser.GameObjects.Text;
  private broken = false;
  private readonly town: StreetLife = {};
  private shadows!: Phaser.GameObjects.Graphics;
  private readonly scenery: Phaser.GameObjects.Image[] = [];
  private stage!: Phaser.GameObjects.Container;
  private jolt = { at: 0, duration: 1, strength: 0 };
  private g!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private cueText!: Phaser.GameObjects.Text;
  private lineText!: Phaser.GameObjects.Text;
  private koText!: Phaser.GameObjects.Text;
  private popText!: Phaser.GameObjects.Text;
  private popMs = 0;
  private overMs = 0;
  private reported = false;
  private lastHitBlip = 0;
  private burst = 0;
  private nearHeel = false;
  // State belongs to one bout. Leave the first attack at full volume,
  // then let the band's rhythm come through a repeated burst.
  private readonly lastSound = new Map<string, number>();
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
    const world = routeFor(boss.bounty).frame;
    this.load.spritesheet("town", "./game/serial/town-"+world+".webp", {frameWidth:192,frameHeight:192});
    this.load.spritesheet("leap", "./game/serial/leap-"+world+".webp", {frameWidth:192,frameHeight:192});
    this.load.spritesheet("troupe", "./game/serial/troupe-"+world+".webp", {frameWidth:192,frameHeight:192});
    this.load.image("panorama", "./game/serial/panorama-" + world + ".webp");
    this.load.spritesheet("ferries", "./game/serial/ferries.webp", { frameWidth: 360, frameHeight: 120 });
    for (const [name, frameWidth] of [["volley",144], ["deputy",144], ["streaks",128], ["shoulders",256], ["sleeves",256], ["pivot",256], ["hazards",144], ["rush", 256], ["tumble", 256], ["guard", 256], ["promenade", 240], ["salute", 256], ["setback", 256], ["stunts", 192], ["braced", 256], ["runner", 256], ["effects", 96], ["reversal", 192]] as const) {
      // New URLs keep old full-body sheets out of the jointed rig.
      const sheet = name === "tumble" ? "acrobat" : name === "guard" ? "gloves" : name;
      const src = "./game/serial/" + sheet + ".webp";
      this.load.spritesheet(name, src, { frameWidth, frameHeight: frameWidth });
    }
    this.load.spritesheet("decks", "./game/serial/decks.webp", { frameWidth: 640, frameHeight: 84 });
    for (const sheet of ["gesture","release","acting","crossing","flourish","spill","boarding"]) {
      this.load.spritesheet(sheet, API_BASE + "/api/art/boss/" + boss.bounty + "/" + sheet + ".webp", { frameWidth: 320, frameHeight: 320 });
    }
    this.load.spritesheet("story", API_BASE + "/api/art/boss/" + boss.bounty + "/story.webp", { frameWidth: 1104, frameHeight: 460 });
    this.load.spritesheet("pilot", API_BASE + "/api/art/boss/" + boss.bounty + "/pilot.webp", { frameWidth: 384, frameHeight: 384 });
    this.load.image("rig", API_BASE + "/api/art/boss/" + boss.bounty + "/rig.webp");
    this.load.image("flatbed", API_BASE + "/api/art/boss/" + boss.bounty + "/flatbed.webp");
    this.load.spritesheet("rival", API_BASE + "/api/art/boss/" + boss.bounty + "/duel.webp", { frameWidth: 288, frameHeight: 288 });
  }

  // Two streets and a finale share one painted sheet per case. Trim the
  // gutters before scaling so the next scene never bleeds through.
  private backdrop(i: number) {
    const sheet = this.textures.get("panorama");
    const art = sheet.getSourceImage();
    const strip = Math.floor(art.height / 3);
    const top = strip*i + 6;
    const height = strip - 12;
    const canvas = document.createElement("canvas");
    const width = canvas.width = art.width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const original = () => {
      sheet.add(i, 0, 0, top, width, height);
      return this.add.image(0, 27, "panorama", i);
    };
    if (!ctx || !(art instanceof HTMLImageElement || art instanceof HTMLCanvasElement)) return original();
    ctx.filter = "saturate(.88) contrast(.85) brightness(1.02) blur(1.28px)";
    ctx.drawImage(art, 0, top, width, height, 0, 0, width, height);
    ctx.filter = "none";
    const [sky,horizon,ground] = [
      ["#43609a","#fff3cd","#afbac7"],
      ["#455e83","#ffe6ba","#977d94"],
      ["#147581","#fff6cb","#82c9b3"],
      ["#584880","#ffe3b2","#88abc2"],
      ["#184565","#c4ffea","#59aeb4"],
    ][routeFor(this.opts.boss.bounty).frame];
    const mist = ctx.createLinearGradient(0,0,0,canvas.height);
    mist.addColorStop(0,sky+"1a");
    mist.addColorStop(.25,sky+"13");
    mist.addColorStop(.54,horizon+(i===2 ? "53" : "64"));
    mist.addColorStop(.79,ground+"85");
    mist.addColorStop(1,sky+"a4");
    ctx.fillStyle = mist;
    ctx.fillRect(0,0,width,canvas.height);
    const texture = this.textures.addCanvas("scenery" + i, canvas);
    return texture ? this.add.image(0,27,texture.key) : original();
  }

  create() {
    if (this.broken) {
      this.opts.onArtError();
      return;
    }
    const { boss, mode, seed, wide } = this.opts;
    this.sim = newSim(boss, mode, seed, wide);
    const a = this.sim.arena;
    const bed = this.textures.get("flatbed");
    bed.add(0,0,0,0,640,128);
    bed.add(1,0,0,128,128,128);
    bed.add(2,0,128,128,128,128);
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.centerOn(a.width / 2, a.height / 2);
    cam.setBackgroundColor("#3a2a1c");
    if (routeFor(boss.bounty).frame < 2) {
      const wheel = this.textures.createCanvas("rivet",96,96)!;
      const pen = wheel.getContext();
      pen.strokeStyle = "#fff0af";
      pen.lineWidth = 5;
      pen.beginPath();
      pen.arc(48,48,40,-.49,.12);
      pen.stroke();
      pen.fillStyle = "#ffc65a";
      pen.strokeStyle = "#482213";
      pen.lineWidth = 3;
      pen.beginPath();
      pen.arc(68,48,5,0,2*Math.PI);
      pen.fill();
      pen.stroke();
      wheel.refresh();
    }
    this.backgrounds = [0,1,2].map(i => {
      const bg = this.backdrop(i).setOrigin(0);
      return bg.setScale(Math.max(a.width / bg.width, (a.ground - 26) / bg.height));
    });
    const shade = this.add.graphics();
    shade.fillStyle(0x301b12).fillRect(0, a.ground, a.width, a.height - a.ground);
    shade.fillStyle(0x593b2a).fillRect(0, a.ground, a.width, a.height - a.ground - 37);
    shade.fillStyle(GOLD).fillRect(0, a.ground, a.width, 3);
    this.shadows = this.add.graphics().setDepth(.5);
    this.g = this.add.graphics();
    this.stage = this.add.container(0,0,[this.g]).setDepth(2);
    this.hud = this.add.graphics().setDepth(5);

    const text = (x: number, y: number, size: number, font: string, fill: string, stroke = 4) =>
      this.add
        .text(x, y, "", { fontFamily: font, fontSize: `${size}px`, color: fill, stroke: "#2a1d12", strokeThickness: stroke })
        .setResolution(RENDER_SCALE).setDepth(6);
    this.title = text(12, 6, 17, FONT_PULP, "#f3ead7");
    this.tally = text(165, a.height-26, 15, FONT_PULP, "#f3ead7");
    this.marquee = text(a.width/2, 35, 25, FONT_PULP, "#912a1a", 0).setOrigin(.5).setAlign("center").setWordWrapWidth(a.width-40);
    this.caption = text(a.width/2, a.height-74, wide ? 17 : 19, "Georgia, serif", "#331c10", 0).setOrigin(.5,0).setAlign("center").setWordWrapWidth(a.width-52);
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
        const opening = sim.act === 0 && sim.reel > 700;
        step(sim, takeInput(c));
        if (opening && sim.reel <= 700) this.opts.onAct(0);
        this.react();
        this.acc -= ARCADE_STEP_MS;
        if (sim.over) {
          this.acc = 0;
          break;
        }
      }
    }
    if (sim.over && !c.paused) {
      if (sim.over === "won") {
        const crossed = (ms:number) => this.overMs<ms && this.overMs+delta>=ms;
        if (crossed(landingMs)) {
          this.shake(130,3);
          playBlip("spill",routeFor(sim.boss.bounty).frame);
        }
        if (crossed(landingMs+bounceMs)) playBlip("scuff",0,.72);
      }
      for (const cue of finishSounds(sim,this.overMs,this.overMs+delta)) playBlip(cue);
      this.overMs += delta;
      if (!this.reported && this.overMs > 1600) {
        this.reported = true;
        this.opts.onOver(reportOf(sim));
      }
    }
    if (!c.paused && this.popMs > 0) this.popMs -= delta;
    this.draw(sim.over || c.paused || sim.hitStopMs > 0 ? 1 : this.acc / ARCADE_STEP_MS);
  }

  // Shake the action, leaving the score, health and lettering pinned.
  private shake(duration: number, strength: number) {
    this.jolt = { at: this.sim.t + this.overMs, duration, strength };
  }

  private react() {
    const sim = this.sim;
    listen(this.town,sim);
    // Leave room in the centre for the band and the spoken call.
    const pan = (x:number) => (x/sim.arena.width-.5)*1.15;
    const player = pan(sim.hero.x + ARCADE_HERO.width/2);
    for (const e of sim.events) {
      if (e === "crewBeat") {
        const crew = sim.projectiles.find(p=>p.crew);
        const world = routeFor(sim.boss.bounty).frame;
        const beat = (["board","spring","gather","spring","plunge"] as const)[world];
        if (crew) playBlip(beat,world,.61,pan(crew.x));
        continue;
      }
      if (e === "throw" && sim.act === 2) {
        const drop = sim.projectiles.at(-1);
        if (drop?.pink && drop.warningMs && !drop.motion) {
          playBlip("tinkle",0,.75,pan(drop.x));
          continue;
        }
      }
      if (e === "duel" || e === "scene") this.opts.onAct(sim.act);
      if (sim.act < 2 && sim.t - this.lastCry > 1150 &&
          (e === "throw" || e === "plunge" || (e === "pop" && sim.stats.cleared % 3 === 1))) {
        const flying = e==="plunge" || (e==="throw" && sim.runners.some(r=>r.high && r.castMs===155));
        playCrewVoice(routeFor(sim.boss.bounty).frame, e !== "throw", flying);
        this.lastCry = sim.t;
      }
      if (e==="pitch" || (e==="throw" && sim.act<2)) {
        const star = e==="throw";
        const p = sim.projectiles.find(p => (star ? p.pink : p.windupY!==undefined) && p.age!==undefined && p.age>=0 && p.age<=ARCADE_STEP_MS);
        playBlip(star ? "tinkle" : "pitch",routeFor(sim.boss.bounty).frame,1,p ? pan(p.x) : .25);
        continue;
      }
      if (e === "double") {
        this.shake(76,1.8);
        this.popText.setText("Double!");
        this.popMs = 650;
        playBlip("double");
        continue;
      }
      if (e==="pop" && sim.events.includes("double")) continue;
      if (e === "hit") {
        if (!sim.events.includes("brace") && sim.t - this.lastHitBlip > 240) {
          this.lastHitBlip = sim.t;
          const cue = sim.act<2 ? "hit" : sim.phase===1 ? "coat" : sim.phase===2 ? "panel" : "glass";
          const x = sim.act<2 ? sim.runners.find(r=>r.flash===90)?.x : sim.impact.x;
          playBlip(cue,0,sim.phase===3 ? .37 : 1,x===undefined ? 0 : pan(x));
        }
      } else if (e === "shot") {
        const gap = sim.t - (this.lastSound.get(e) ?? -Infinity);
        this.lastSound.set(e,sim.t);
        this.burst = gap>210 ? 0 : this.burst+1;
        const cue = !this.burst ? "spark" : this.burst%2 ? "snap" : "shot";
        playBlip(cue,0,this.burst ? (this.burst%4 ? .49 : .76) : 1,player);
      } else if (e === "heel") {
        this.nearHeel = !this.nearHeel;
        playBlip(this.nearHeel ? "heel" : "toe",0,.88,player);
      } else if (e === "scatter") {
        playBlip(e,routeFor(sim.boss.bounty).frame,1,player);
      } else if (e === "board" || e === "vault") {
        if (e==="board") this.shake(86,1.5);
        playBlip(e,routeFor(sim.boss.bounty).frame,1,pan(sim.arena.boss.x+42));
      } else if (e === "spring") {
        playBlip("spring",routeFor(sim.boss.bounty).frame,1,player);
      } else if (e === "jump" && sim.hero.launchRun && sim.hero.dashCooldown > ARCADE_HERO.dashCooldownMs-ARCADE_HERO.dashMs && !sim.events.includes("spring")) {
        playBlip("jump",0,.83,player);
        playBlip("skid",0,.64,player);
      } else if (e === "jump" && sim.events.includes("spring")) {
        continue;
      } else if (e === "land") {
        const lift = sim.hero.y + ARCADE_HERO.height < sim.arena.ground - 1;
        playBlip(lift ? "metal" : "land",0,.38+.62*Math.min(1,sim.hero.landingSpeed/600),player);
      } else if (e === "hurt") {
        this.shake(220, 5);
        // Short metallic ring at visor height. Keep body and boot impacts dry.
        if (sim.injury?.visor) playBlip("metal",0,.67,player);
        playBlip("hurt");
      } else if (e === "parry") {
        const reverse = sim.crossing?.rebound && sim.crossing.rebound.start === sim.crossing.age;
        if (reverse) this.shake(105,3);
        const split = sim.events.includes("scatter");
        this.popText.setText(reverse ? "Reversal!" : sim.returnPass ? "Return!" : split ? "Split!" : sim.staggerMs ? "Counter!" : "Parry!");
        this.popMs = 650;
        const cue = reverse ? "reverse" : sim.staggerMs ? "counter" : sim.act<2 ? "bat" : "parry";
        playBlip(split ? "parry" : cue,0,split ? .71 : 1,player);
      } else if (e === "phase") {
        this.shake(320, 3);
        playBlip("phase");
      } else if (e === "special") {
        playBlip("special",0,sim.phase===3 ? .77 : 1,player);
      } else if (e === "won" || e === "lost") {
        this.shake(e === "won" ? 500 : 260, e === "won" ? 6 : 4);
        playBlip(e);
      } else {
        const world = routeFor(sim.boss.bounty).frame;
        if (e === "stomp") this.shake(88,world === 4 ? 1.2 : 2.2);
        if (e === "accent" && world === 1 && sim.phase === 1) this.shake(98,2);
        const roll = e === "throw" && sim.act === 2 && sim.projectiles.at(-1)?.motion === "wave";
        const kind = roll ? "roll" : e;
        let level = 1;
        if (kind==="throw" || kind==="brace" || kind==="machine" ||
            kind==="accent" || kind==="step" || kind==="roll" || kind==="splat" || kind==="pop") {
          const gap = sim.t - (this.lastSound.get(kind) ?? -Infinity);
          this.lastSound.set(kind,sim.t);
          if (gap<540) level = Math.max(.32,gap/540);
          // Preserve the first warning. Rapid rain can fire ten times
          // in two seconds. Keep those taps away from the band and
          // give the hero’s jumps and dashes priority over a repeat.
          if (kind==="throw" && sim.phase===3) {
            if (gap<750) level *= .38;
            if (sim.events.includes("dash") || sim.events.includes("jump")) level *= .7;
          }
        }
        // The jump has its own onset. Give the band room during
        // the roll and the fast sequence of dashes in the last round.
        if (kind==="swish") level *= .68;
        if (sim.phase===3 && kind==="dash") level *= .77;
        playBlip(kind,world,level,kind==="gather" || (sim.act===2 && kind==="throw") ? .36 : kind==="jump" || kind==="dash" || kind==="rung" || kind==="swish" ? player : 0);
      }
    }
    if (sim.meter !== this.lastMeter) {
      this.lastMeter = sim.meter;
      this.opts.onMeter(sim.meter);
    }
  }

  // Reuse image objects. A frame switch changes the drawing, never its hit box.
  private cel(key: string, frame: number, x: number, y: number, size: number) {
    if (this.used === this.cels.length) {
      const cel = this.add.image(0,0,key,frame);
      this.stage.add(cel);
      this.cels.push(cel);
    }
    const img = this.cels[this.used];
    this.used++;
    return img.setVisible(true).setTexture(key, frame).setOrigin(.5)
      .setPosition(x,y).setDisplaySize(size,size).setRotation(0).setAlpha(1).clearTint().setTintMode(Phaser.TintModes.MULTIPLY).setFlipX(false);
  }

  // A warm ink keyline keeps the small cast legible over busy location art.
  private actor(key: string, frame: number, x: number, y: number, size: number, flip = false, turn = 0) {
    const crew = key === "troupe" || key === "leap";
    const edge = crew ? 1.6 : 1.15;
    if (crew) {
      for (const [dx,dy] of [[-3,1],[3,1],[0,4],[0,-3],[-2,-2],[2,-2],[-2,3],[2,3]]) {
        this.cel(key,frame,x+dx,y+dy,size+2).setFlipX(flip).setRotation(turn).setTint(0x101121).setTintMode(Phaser.TintModes.FILL);
      }
    } else this.cel(key,frame,x+1,y+2,size+3).setFlipX(flip).setRotation(turn).setTint(0x241207).setTintMode(Phaser.TintModes.FILL);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      this.cel(key,frame,x+dx*edge,y+dy*edge,size).setFlipX(flip).setRotation(turn).setTint(0xffefbd).setTintMode(Phaser.TintModes.FILL);
    }
    return this.cel(key,frame,x,y,size).setFlipX(flip).setRotation(turn);
  }

  // Keep the full panorama in portrait. The title moves above it, leaving
  // room below for the longer lines and for the pause control at top right.
  private drawPage(title: string, line: string) {
    const { arena: { width:w, height:h }, act } = this.sim;
    const g = this.g;
    const landscape = w > h;
    const x = w/2;
    const y = landscape ? 10 : 108;
    const art = w-24;
    const bottom = y+art*5/12;
    g.fillStyle(PAPER).fillRect(0,0,w,h);
    g.lineStyle(1.5,0x92311e).strokeRect(5,5,w-10,h-10);
    g.fillStyle(INK).fillRect(10,y-2,art+4,bottom-y+4);
    this.cel("story",act,x,y,art).setOrigin(.5,0).setDisplaySize(art,bottom-y);
    this.marquee.setText(title);
    const speaker = act === 2;
    // Leave the story panorama intact. A small cameo in the margin
    // rehearses the opener, with the name beside it on an upright screen.
    const marginX = speaker ? 42 : 0;
    this.marquee.x = this.caption.x = x - (landscape ? marginX : 0);
    this.caption.setWordWrapWidth(w - 52 - (landscape ? marginX*2 : 0));
    this.marquee.setScale(1);
    if (speaker) {
      const world = routeFor(this.sim.boss.bounty).frame;
      const seconds = voiceTime("arcade/"+this.sim.boss.bounty+"/call");
      const cx = w - (landscape ? 55 : 52);
      const cy = landscape ? 309 : 54;
      const t = this.stillCall ? -1000 : REEL_MS[2] - this.sim.reel - 2460;
      const opening = this.sim.boss.phases[0].attacks[0];
      const action = flourishPose(world,opening.kind,t,.22);
      g.fillStyle(0x993323).fillCircle(cx,cy,40);
      g.fillStyle(0xf7d897).fillCircle(cx,cy,37);
      g.fillStyle(0x2a6264).fillCircle(cx,cy,34);
      const figureX = cx+(world===2 ? -4 : 5)-(action.reach+action.belt)*action.scale;
      const y = cy+29-(152+action.lift+action.tuck)*action.scale;
      this.cel("flourish",action.pose,figureX,y,320*action.scale);
      const bars = this.stillCall ? 0 : callFace(world,seconds);
      for(let i=0;i<bars;i++) g.fillStyle(0x993323).fillRect(cx-46,cy+16-i*5,3,3);
      if (!landscape) {
        this.marquee.x = x-marginX;
        this.marquee.setScale(Math.min(1,(w-119)/this.marquee.width));
      }
    }
    this.marquee.y = landscape ? bottom+21 : 62;
    const margin = this.marquee.x-this.marquee.displayWidth/2-14;
    if (margin>30) {
      for (const dir of [-1,1]) {
        const edge = dir===1 ? 2*this.marquee.x-margin : 21;
        const mark = dir===1 ? 2*this.marquee.x-margin : margin;
        const mid = this.marquee.y;
        g.fillStyle(0xb58135).fillRect(edge,mid-1,margin-21,2);
        g.fillTriangle(mark-5,mid,mark+5,mid,mark,mid-5).fillTriangle(mark-5,mid,mark+5,mid,mark,mid+5);
      }
    }
    this.caption.setText(line);
    this.caption.y = (bottom+h+(landscape ? 26 : -6)-this.caption.height)/2;
    this.popText.setVisible(false);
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
    const elapsed = sim.t + this.overMs - this.jolt.at;
    const shock = this.jolt.strength * Math.max(0, 1-elapsed/this.jolt.duration)**2;
    this.stage.setPosition(shock*Math.sin(elapsed*.12), shock*.72*Math.cos(elapsed*.16));
    this.shadows.clear();
    this.used = 0;
    this.backgrounds.forEach((bg, i) => {
      bg.setVisible(i === sim.act);
      if (i !== sim.act) return;
      bg.x = -(bg.displayWidth - a.width) * (duel ? .5 : progress);
    });
    // Lights in the distance and faster passing platform joints give each
    // chase two depths of motion without moving the player's landing surface.
    if (!sim.reel) this.drawAtmosphere(route.frame);
    const reel = sim.reel > 0;
    this.marquee.setVisible(reel);
    this.caption.setVisible(reel);
    this.title.setVisible(!reel);
    this.tally.setVisible(!reel);
    this.hud.setVisible(!reel);
    if (reel) {
      for (const item of this.scenery) item.setVisible(false);
      this.drawPage(duel ? sim.boss.name : location.name,
        duel ? "“" + sim.boss.call + "”" : route.beats[sim.act]);
      this.hideSpare();
      return;
    }
    const distance = Math.max(0, sim.travelMs - (1-alpha) * ARCADE_STEP_MS) * streetSpeed(a.width) / 1000;
    const scroll = duel ? 0 : distance % 239;
    let count = 0;
    drawTown(sim,this.town,distance,(frame,x,y,size,origin,opacity,angle=0,flip=false)=>{
      if (origin>.9) {
        this.shadows.fillStyle(INK,.24*opacity).fillEllipse(x,y,size*.97,7);
        this.shadows.fillStyle(INK,.29*opacity).fillEllipse(x,y,size*.78,3.5);
      }
      const item = this.scenery[count++] ??= this.add.image(0,0,"town",frame).setDepth(1);
      item.setVisible(true).setFrame(frame).setPosition(x,y).setOrigin(.5,origin)
        .setDisplaySize(size,size).setAlpha(opacity).setRotation(angle).setFlipX(flip);
    });
    for (let i=count;i<this.scenery.length;i++) this.scenery[i].setVisible(false);
    for (let x = -scroll-239; x < a.width+7; x += 239) {
      this.cel("decks",route.frame,x,a.ground-1,240).setOrigin(0).setDisplaySize(240,a.height - a.ground - 35);
    }
    this.title.setText(duel ? sim.boss.name + "   /   " + sim.phase + " of 3" : (sim.act+1) + "   /   " + location.name);
    this.tally.setText(duel ? "Cards" : "Crew  × " + sim.stats.cleared);
    for (const hazard of sim.hurdles) {
      const x = hazard.x + (1-alpha) * streetSpeed(a.width) * ARCADE_STEP_MS/1000;
      const y = a.ground - hazard.h;
      const blink = (.5 + .5*Math.sin(sim.t/100));
      g.fillStyle(0xfa4821,.4+.33*blink).fillEllipse(x,a.ground-1,hazard.w+20,7);
      for (const d of [-1,1]) {
        this.cel("promenade",route.frame,x+1.8*d,y-1,hazard.w+2).setOrigin(.5,0)
          .setTint(0xfff1c8).setTintMode(Phaser.TintModes.FILL);
      }
      this.cel("promenade",route.frame,x,y,hazard.w).setOrigin(.5,0);
      if (route.frame === 0 && blink > .2)
        this.cel("effects",5,x+9*blink,y+11-17*blink,9*blink).setAlpha(1-blink*.62);
    }
    const released = Math.max(0,this.overMs-(sim.injury?.visor ? 70 : 0));
    for (const l of sim.ledges) {
      // Drop the lifts out of the way after the bell instead of
      // showing the hunter sinking through a stationary platform.
      const clear = released/100;
      if (clear>=1) continue;
      const lx = lerp(l.px ?? l.x,l.x);
      const ly = lerp(l.py ?? l.y,l.y)+clear*clear*48;
      if (ly>=a.ground-3) continue;
      if (l.ferry) {
        const power = l.ferry.power*(1-clear);
        const jet = ly + 13;
        const burn = (7 + power * 39) * (1 + .11 * Math.sin(sim.t / 25));
        g.fillStyle(INK,.15).fillEllipse(lx+l.w/2,a.ground-5,l.w*.85,7);
        g.fillStyle(0xe44818,.9).fillTriangle(lx+9,jet-5,lx-burn,jet,lx+9,jet+6);
        g.fillStyle(0xffec83).fillTriangle(lx+9,jet-3,lx-burn*.77,jet,lx+9,jet+4);
        for (let n=0;n<4;n++) {
          const r = (sim.t/315+n*.25)%1;
          g.fillStyle(0xfff8da,power*(1-r)).fillCircle(lx-10-70*r,jet+6*Math.sin(11*r),2+6*r);
        }
        this.cel("ferries", route.frame*2+sim.act, lx-1, ly-1, l.w)
          .setOrigin(0).setDisplaySize(l.w+2, (l.w+2)/3).setAlpha(1-clear);
      } else {
        const board = this.cel("promenade",5+route.frame,lx,ly-1,l.w).setOrigin(0).setAlpha(1-clear);
        if (!clear && kick(l)) {
          board.setTint(0xfff2ac);
          const rise = (l.spring!.age-65)/150;
          for (const side of [-1,1]) {
            this.cel("effects",5,lx+l.w*(.5+side*.38),ly-6-13*rise,10+7*Math.sin(Math.PI*rise))
              .setRotation(side*rise).setAlpha(1-rise*.68);
          }
        }
      }
    }
    if (duel) {
      if (!sim.over) this.drawWarning(g);
      const b = a.boss;
      const down = sim.over === "won";
      // Ready, crouch, wind up, release, follow through, recover. The throw
      // starts on the very tick the projectile leaves the rival's hand.
      const move = signature(sim);
      const acting = gesture(sim);
      const pass = !down && crossingPose(sim);
      const braced = !down && sim.attack.state === "telegraph";
      const reaction = recoil(sim);
      const signal = sim.projectiles.find(p => p.crew && p.age! >= -650 && p.age! < 0);
      const pose = sim.staggerMs > 0 || (sim.line && sim.phase > 1 && sim.line.ms > 1300) ? 2
        : signal && !braced ? (signal.age! < -450 ? 23 : 24)
        : sim.throwMs > 292 ? 1 : sim.throwMs > 204 ? 12 : sim.throwMs > 130 ? 5
        : sim.throwMs > 61 ? 3 : sim.throwMs > 0 ? 13
        : braced ? (sim.attack.ms < 122 ? 11 : sim.attack.ms < 278 ? 4 : sim.attack.ms < 460 ? 10 : 3)
        : sim.attack.state === "attack" && sim.attack.nextMs < 230 ? 11
        : 0;
      const bx = lerp(b.px,b.x) + 42 - ([0, 12, 0, 4, -3, 9, 0, 0, 0, 0, -3, 4, 14, 2][pose] ?? 0);
      const foot = lerp(b.py,b.y) + b.h;
      const wide = a.width > 400;
      const change = sim.phase === 3 && sim.line ? (1800-sim.line.ms)/730 : 1;
      const seat = takeSeat(sim);
      const cockpit = sim.phase === 3 && !seat && !down;
      const fall = down ? curtain(this.overMs,b.y+b.h,a.ground,route.frame,wide) : null;
      const jump = down ? undefined : boarding(sim);
      if (!down) g.fillStyle(INK,.55).fillEllipse(lerp(b.px,b.x)+42,a.ground-1,sim.phase === 1 ? 84 : 136,10);
      if (fall && sim.phase === 3) {
        // Keep the last chassis under the rider until it has rolled out.
        const shift = 369 * Math.min(1,this.overMs/690)**2;
        this.drawCockpit(b.x+42,foot,route.frame,false,shift);
      } else if (sim.phase===2 || seat) {
        const center=lerp(b.px,b.x)+42;
        if(seat) this.drawCockpit(center,foot,route.frame,false,(a.width-center+127)*seat.approach);
        const offset=(a.width-center+125)*(jump?.approach ?? 0);
        this.drawFlatbed(route.frame,center+offset,a.ground-(jump?.roof ?? rail(sim)));
      }
      // Keep each drawing's planted foot at the same height. The widest
      // poses need more space, and the upper lane has less headroom.
      const onFoot = sim.phase < 3 ? 1 : 0;
      const scale = wide ? 1.12 + .59*onFoot : 1.19 + .07*onFoot;
      const normal = [126, 155, 125, 124, 131, 139, 135, 118, 131, 131, 119, 133, 149, 112][pose];
      const rest = [123,152][pose - 23];
      const feet = foot;
      const size = Math.min((normal ?? rest)*scale,(feet-44)*1.02);
      const sole = size * (SOLE[route.frame][pose] ?? 4) / 288;
      const ax = bx + 2.4*Math.sin(Math.PI*sim.bossFlashMs/60);
      if (down ? this.overMs < 420 : change < 1) {
        const u = down ? this.overMs/420 : change;
        const ring = 125*u;
        for (let i=0;i<9;i++) {
          const theta = i*2*Math.PI/9;
          this.cel("effects",i%3===0 ? 7 : 8,bx+(down ? this.overMs*.18 : 0)+ring*Math.sin(theta),foot+ring*Math.cos(theta),
            55+56*Math.sin(Math.PI*u)).setAlpha(1-u*u);
        }
      }
      // Vent steam at the couplings, behind both poses. A plume over the
      // centre hides the driver at the exact instant the player is aiming.
      if (!down && change>.21 && change<.64) {
        const u = (change-.21)/.43;
        const puff = Math.sin(u*Math.PI);
        const extent = bedWidth(wide);
        for (const side of [-1,1]) {
          this.cel("effects",8,bx+extent*(.29+.19*u)*side,a.ground-19-32*u,
            extent*(.23+.17*puff)).setAlpha(.86*puff);
        }
      }
      if (fall) {
        const x = Math.max(119*fall.size,b.x+42+fall.dx);
        const y = a.ground;
        const shadow = Math.min(1,(y-fall.foot)/122);
        g.fillStyle(INK,.47-.26*shadow).fillEllipse(x,y-1,fall.size*(200-90*shadow),10-4*shadow);
        this.actor("spill",fall.pose,x+fall.x,fall.y,fall.size*320,false,fall.angle);
        if (fall.after>=0) {
          const u = fall.after/365;
          if (u<1) for (const side of [-1,1]) {
            this.cel("effects",8,x+side*(30+54*u),y-17-12*u,66+27*u).setAlpha(1-u);
          }
          for (let i=0;i<5;i++) {
            const piece = debris(fall.after,i);
            if (!piece) continue;
            this.cel("effects",route.frame,x+piece.dx*fall.size,y-piece.height-10,26+4*(i%2))
              .setRotation(piece.angle).setAlpha(piece.alpha);
          }
        }
      } else if (cockpit) this.drawCockpit(lerp(b.px,b.x)+42,foot,route.frame,!!signal);
      else if (seat) {
        this.actor("boarding",seat.frame,lerp(b.px,b.x)+42+seat.dx,foot-157*seat.size,320*seat.size);
      } else if (jump) {
        const x = lerp(b.px,b.x)+42;
        // On the contact frame both soles and the sprung roof move together.
        const y = jump.land>=0 ? a.ground-jump.roof : foot;
        this.actor("boarding",jump.frame,x+jump.dx,y-157*jump.size,320*jump.size);
        const u = jump.land/191;
        if (u>=0 && u<1) for (const side of [-1,1]) {
          this.cel("effects",8,x+side*(24+u*34),y-6-11*u,28+19*u)
            .setFlipX(side>0).setAlpha(.87*(1-u*u));
        }
      }
      else if (reaction) {
        const { pose, size: ink, time } = reaction;
        const x = lerp(b.px,b.x)+42;
        this.actor("spill",pose,x,feet-152*ink,320*ink);
        if (time>=0 && time<152) {
          const t = time/152;
          this.cel("stunts",6,x+(48+52*t)*ink,feet-(9+12*t)*ink,(45+28*t)*ink)
            .setAlpha(1-t*t).setFlipX(true);
        }
        if (time>=0 && pose<7) for (let j=0;j<3;j++) {
          const a = time/85+j*2.094;
          const top = pose===4 ? 213 : pose===5 ? 209 : 236;
          this.cel("effects",5,x+reaction.lean+42*ink*Math.cos(a),feet-(top+10*Math.sin(a))*ink,19*ink)
            .setRotation(a);
        }
      }
      else if (pass) {
        const c = sim.crossing;
        const body = wide ? 224 : 224*.74;
        const cx = lerp(b.px,b.x)+42;
        const height = Math.max(0, a.ground-feet);
        const shade = Math.min(1,height/150);
        g.fillStyle(INK,.44-.26*shade).fillEllipse(cx,a.ground-1,(wide ? 112 : 85)*(1-.44*shade),8-shade*3);
        const dust = passDust(sim);
        if (dust) {
          const { t, x, skid } = dust;
          for (const side of [-1,1]) {
            const drift = (skid ? 30 : 0)+side*(22+47*t);
            this.cel("effects",8,x+drift*(wide ? 1 : .7),a.ground-8-15*t,31+60*t)
              .setFlipX(side>0).setAlpha(.85*(1-t*t));
          }
        }
        const edge = leadingEdge(sim);
        if (edge && c) {
          // A streak behind the boot, sparks at the leading edge.
          const y = edge.y;
          for (let j=0;j<3;j++) {
            const u = ((sim.t/270) + j/3)%1;
            this.cel("stunts",c.high ? 8 : 6,cx+body*.25+u*51,y-8*j,43+u*32)
              .setAlpha(.84*(1-u)).setFlipX(true);
          }
        }
        // The last six source pixels are padding. Keep one scale
        // through the turn in the air, including the top of the leap.
        this.actor("crossing",pass.frame,cx,feet-body*154/320,body);
        const star = passStar(sim);
        if (star) {
          const x = star.x + lerp(b.px,b.x)-b.x;
          const y = star.y + feet-b.y-b.h;
          const pulse = 2*Math.sin(sim.t/39);
          this.cel("effects",9,x,y,43+pulse).setTint(0x39162a).setTintMode(Phaser.TintModes.FILL);
          this.cel("effects",9,x,y,39+pulse).setTint(0xfff9dd).setTintMode(Phaser.TintModes.FILL);
          this.cel("effects",9,x,y,33+pulse);
        }
      } else if (move && sim.phase < 3) {
        const { pose, scale, tuck, belt, t } = move;
        const cx = lerp(b.px,b.x)+42;
        this.actor("flourish",pose,cx-belt*scale,feet-(152+tuck)*scale,320*scale);
        // Split the dust on either side of the seal. Neptune's
        // backwash follows the hand that touches the deck.
        if (sim.phase === 1 && t >= 0 && t < 185 && (route.frame === 1 || route.frame === 4)) {
          const u = t/185;
          const x = cx - (route.frame === 1 ? 82 : 101)*scale;
          for (const side of [-1,1]) {
            this.cel("stunts",route.frame === 1 ? 6 : 4,x+side*(24+43*u)*scale,
              a.ground-(9+17*u)*scale,(31+55*u)*scale).setFlipX(side>0).setAlpha(1-u*u);
          }
        }
      } else if (acting !== undefined) {
        const ink = actorScale(sim);
        const center = lerp(b.px,b.x)+42;
        this.actor(acting < 16 ? "gesture" : "release",acting % 16,center,feet-188*ink,400*ink);
        const palm = heldProp(route.frame,acting);
        if (palm && (acting !== 24 || sim.phase === 1)) {
          const x = center + ink*palm.x, y = feet - ink*palm.y;
          if (acting === 24) this.cel("hazards",route.frame*4,x,y,ink*60);
          else this.cel("effects",route.frame,x,y,ink*34).setRotation(acting === 17 ? .35 : -.2);
        }
      } else if (sim.stance && !down) {
        this.drawParts(stanceParts(sim,sim.stance,alpha),lerp(b.px,b.x)+42,feet,1,undefined,1);
      } else this.actor("rival",pose,ax,feet+1-size/2+sole,size);
      if (!down && sim.bossFlashMs > this.overMs) {
        const t = 1-(sim.bossFlashMs-this.overMs)/60;
        this.cel("streaks",8+Math.floor(4*t),sim.impact.x,sim.impact.y,22+23*t)
          .setRotation(sim.stats.shotsHit * .7).setAlpha(1-t*t);
      }
      // A held prop is already inked into the wind-up. Keep the floating
      // cue for a machine, where there is no throwing hand.
      if (!sim.over && !cockpit && !pass && braced && !move && acting === undefined) {
        this.cel("effects",route.frame,b.x-4,b.y+18,32);
      }
      if (!sim.over && !cockpit && move && move.t >= 0 && move.t < 175) {
        const u = move.t / 175;
        const x = bx - size * .33;
        const y = route.frame === 0 ? foot-size*.42 : route.frame === 2 ? foot-size*.79 : foot;
        const effect = [7, 6, 8, 7, 4][route.frame];
        this.cel("stunts",effect,x,y-14-13*u,38+57*u).setAlpha(1-u*u);
      }
    } else {
      const wide = a.width>400;
      for (const runner of sim.runners) {
        const r = released ? leaveStreet(sim,runner,released) : runner;
        if (r.x < -45) continue;
        const height = a.ground - r.y - 25;
        const x = lerp(r.px,r.x), y = lerp(r.py,r.y)-7;
        const move = crewMotion(route.frame,r.age-(1-alpha)*ARCADE_STEP_MS,r.high);
        const pose = crewPose(r,move.frame);
        const feet = !r.high && (route.frame===0 || route.frame===1 || route.frame===3) && !r.flash;
        const size = (wide ? 76 : 66) + (r.high ? 7 : 0);
        const pitch = r.high ? Math.atan2(runner.py-runner.y, Math.max(4,runner.px-runner.x))*.46 * Math.max(0,1-released/130) : 0;
        const tilt = r.flash ? .17*r.flash/90 : move.angle+pitch;
        const shadow = Math.max(.28,1-height/196);
        g.fillStyle(INK,.40*shadow).fillEllipse(x,a.ground-1,48*shadow,5);
        const body = this.actor("troupe",pose,x,feet ? y+32-size*89/192 : y,size,false,tilt);
        if (r.flash>0) {
          body.setTint(0xe86429).setTintMode(Phaser.TintModes.SCREEN);
          const t = 1-r.flash/90;
          this.cel("streaks",8+Math.floor(4*t),x-18,y,21+21*t).setAlpha(1-t*t);
        }
        if (!r.fired) {
          const growth = Math.min(1,r.age/790);
          const ready = r.age<460 ? 0 : r.age<610 ? 1 : r.age<724 ? 2 : 3;
          this.cel("deputy",ready,x-(wide ? 22 : 17),y-14+16*growth,20+17*growth);
        }
      }
      for (const b of sim.bursts) {
        const {x,y,landed,turn,frame} = tumblePose(b,(1-alpha)*ARCADE_STEP_MS-released);
        if (landed>=212) continue;
        const size = wide ? 74 : 64;
        if (landed<0) {
          this.actor("troupe",frame,x,y,size,false,turn);
          if (b.high && !b.spent) {
            // A falling flyer remains useful until its first collision.
            for (let n=1;n<=3;n++) {
              const trail = tumblePose(b,n*33-released);
              this.cel("effects",5,trail.x-11,trail.y+5*n,13-2*n).setAlpha(1-n/4);
            }
          }
        } else {
          const u=landed/212;
          this.cel("troupe",frame,x,a.ground-size*89/192,size).setAlpha(Math.min(1,2.4*(1-u)));
          for (const sign of [-1,1]) {
            this.cel("stunts",6,x+sign*(22+29*u),a.ground-8-10*u,23+28*u)
              .setFlipX(sign===1).setAlpha((1-u)*.86);
          }
        }
        const u=(b.age+released)/215;
        if (u<1) this.cel("effects",u<.4?7:8,b.x,b.y,39+30*u).setAlpha(1-u*u);
      }
    }

    // The visor holds for the impact. Everything already in flight
    // clears the stage while the hunter falls, without further contacts.
    for (const shot of sim.shots) {
      if (released>=150) break;
      const x = lerp(shot.px, shot.x)+shot.vx*released/1000;
      const y = lerp(shot.py, shot.y)+shot.vy*released/1000;
      if (shot.deputy) {
        const scale = 1-released/150;
        const angle = Math.atan2(shot.vy,shot.vx);
        this.cel("streaks",0,x-15,y-15*Math.sin(angle),60*scale).setRotation(angle);
        this.cel("effects",5,x-22,y-13,15*scale);
        this.cel("effects",5,x-31,y+8,11*scale);
        this.cel("deputy",7,x,y,38*scale).setFlipX(true).setRotation(angle);
        continue;
      }
      if (released) {
        const faded = 1-released/150;
        if (shot.big) this.cel("stunts",5,x,y,39*faded).setRotation((sim.t+released)/97).setAlpha(faded);
        else this.cel("streaks",0,x,y,29*faded).setRotation(Math.atan2(shot.vy,shot.vx)).setAlpha(faded);
        continue;
      }
      if (shot.big) {
        // A long return travels more than a card length per tick. Leave
        // two fading impressions so the player can follow it to contact.
        const turn = sim.t/97;
        if (Math.hypot(shot.vx,shot.vy) > ARCADE_HERO.specialSpeed+1) {
          for (const n of [2,1]) {
            this.cel("stunts",5,x-n*(shot.x-shot.px),y-n*(shot.y-shot.py),39-4*n)
              .setFlipX(true).setRotation(turn-.17*n).setAlpha(n===1 ? .48 : .22);
          }
        }
        this.cel("stunts",5,x,y,39).setFlipX(true).setRotation(turn);
      } else {
        const dx = shot.vx / ARCADE_HERO.shotSpeed, dy = shot.vy / ARCADE_HERO.shotSpeed;
        // The head of the painted comet is the simulated point. Only
        // its wake trails the action, including when aiming back left.
        const frame = Math.floor((sim.t+Math.abs(x)*.23)/47)%4;
        const tail = [9.4,9.6,9.1,9.5][frame];
        this.cel("streaks",frame,x-dx*tail+dy*.8,y-dy*tail-dx*.8,33)
          .setRotation(Math.atan2(dy,dx));
      }
    }

    // Draw small, active hazards in front of clothing. The visor used
    // to hide a falling stamp immediately before the hit froze play.
    const foreground: { frame:number; x:number; y:number; size:number; angle:number; face:number; flip:boolean }[] = [];
    for (const p of sim.projectiles) {
      if (released) {
        if (p.motion==="flood") {
          const water = a.ground-(a.ground-p.y)*Math.max(0,1-released/240)**2;
          if (water<a.ground && (p.age ?? 0)>=0) this.drawFinale(p,p.x,water);
          continue;
        }
        const piece = scatter(p,a.ground,released);
        if (!piece || piece.y<30) continue;
        const {x,y,size,t,opacity} = piece;
        const sprite = p.motion==="chute" ? this.cel("stunts",1,x,y-12,72*(1-t))
          : p.crew ? this.cel("leap",5,x,y,96*(1-t))
          : this.cel("effects",p.pink ? 9 : route.frame,x,y,size*(1-t));
        sprite.setAlpha(opacity).setRotation(t*2.7);
        for(const side of [-1,1]) {
          this.cel("effects",5,x+side*(5+21*t),y-13*t,14*Math.sin(Math.PI*t)).setAlpha(opacity);
        }
        continue;
      }
      const x = lerp(p.px, p.x);
      const y = lerp(p.py, p.y);
      if (p.crew) {
        if (p.age! < -650) continue;
        const warning = p.age! < 0;
        const cx = warning ? a.width - 22 : x;
        if (!warning) {
          const move = flight(route.frame,Math.max(0,p.age!-(1-alpha)*ARCADE_STEP_MS));
          const depth = Math.max(0,1-move.rise/164);
          g.fillStyle(INK,.19+.31*depth).fillEllipse(cx,a.ground-2,20+29*depth,4+3*depth);
          if (move.feet && move.land<148) {
            const t=move.land/148;
            this.cel("stunts",6,cx+14+53*t,a.ground-6-10*t,25+18*t).setAlpha(1-t);
          }
          this.actor("leap",move.frame,cx,move.feet ? a.ground-move.feet : y,96,false,move.angle);
        }
        // The pink halo identifies the body you can return. While the
        // caller whistles the same star warns at the actual entry height.
        const pulse = Math.sin(sim.t/62);
        g.lineStyle(2.8,PINK,.80).strokeCircle(cx,y,warning ? 14+3*pulse : 33+2*pulse);
        this.drawToken(9,cx-(warning ? 0 : 26),y-(warning ? 0 : 20),warning ? 23+5*pulse : 17,0,deputyFrame(sim.t));
        continue;
      }
      if (p.motion && this.drawFinale(p,x,y)) continue;
      if (y > a.ground + Math.max(4,p.r) || y < 34) continue;
      if (p.windupY!==undefined && p.age!<0) {
        // Wind the token up in the lane that will actually fire.
        const u = 1+p.age!/WINDUP;
        const lift = (p.windupY-y)*(1-u)**2 - 9*Math.sin(Math.PI*u);
        this.drawToken(route.frame,x,y+lift,14+10*u,(u-1)*.64,u<.5?0:1);
        continue;
      }
      if ((p.age ?? 0) < 0) {
        if (p.warningMs) this.drawLane(p,x,y,route.frame);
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
      if (p.motion === "wave") {
        const cx = x+p.w!/2;
        const age = p.age!-(1-alpha)*ARCADE_STEP_MS;
        const roll = rollingFrame(p,route.frame,x,age);
        g.fillStyle(INK,.64).fillEllipse(cx,a.ground-1,p.w!+5,4);
        const dust = (Math.max(0,age)%148)/148;
        this.cel("stunts",6,cx+p.w!*.45+dust*13,a.ground-6-dust*5,19+14*dust)
          .setAlpha(.8*(1-dust));
        this.actor("hazards",roll.frame,cx,y+p.h!/2,roll.size,false,roll.angle);
        continue;
      }
      // Keep the contour of a cherry, stamp or cog readable instead
      // of masking it in a solid disc. The tail shows true travel.
      const size = p.r * 2 + 10;
      const dx = p.x - p.px, dy = p.y - p.py;
      const tint = p.pink ? PINK : 0xffcd77;
      const tail = Math.min(1,3.4/Math.max(.01,Math.hypot(dx,dy)));
      g.fillStyle(tint,.51).fillTriangle(x-dx*8*tail,y-dy*8*tail,x+dy*1.5*tail,y-dx*1.5*tail,x-dy*1.5*tail,y+dx*1.5*tail);
      // Stars are painted last so the catch stays visible at a crossing.
      const face = p.pink ? {angle:0,face:deputyFrame(p.age ?? sim.t),flip:false} : tokenPose(p,route.frame);
      foreground.push({frame:p.pink ? 9 : route.frame,x,y,size,...face});
    }
    if (!released && sim.returnPass) {
      const p = sim.returnPass;
      const x = lerp(p.px,p.x), y = lerp(p.py,p.y);
      const angle = p.elapsed/51;
      this.cel("stunts",8,x-36,y,54);
      this.actor("leap",p.elapsed<70 ? 8 : p.elapsed>425 ? 6 : 5,x,y,96,true,Math.PI*2*Math.min(1,Math.max(0,(p.elapsed-70)/355)));
      for (let i=0; i<3; i++) {
        const theta = angle + i*2.094;
        this.cel("effects",9,x+35*Math.cos(theta),y+35*Math.sin(theta),15);
      }
    }
    const h = sim.hero;
    const glass = sim.injury?.visor;
    const held = glass && (sim.over ? this.overMs < 70 : h.hurtMs === ARCADE_HERO.hurtMs);
    const finish = sim.over ? finishMotion(sim,Math.max(0,this.overMs-(glass ? 70 : 0))) : undefined;
    const x = held ? h.x+ARCADE_HERO.width/2 : finish?.x ?? lerp(h.px,h.x) + ARCADE_HERO.width/2;
    const feet = held ? h.y+ARCADE_HERO.height : finish?.feet ?? lerp(h.py,h.y) + ARCADE_HERO.height;
    const art = held ? glass : hunterFrame(sim, h.fireCooldown > 0, finish, alpha);
    const dash = !finish && h.dashMs > 0;
    const land = finish ? (finish.contact < 0 ? 0 : Math.max(0,95-finish.contact)) : h.landMs;
    const radius = Math.max(12,38-(a.ground-feet)*.12);
    g.fillStyle(INK,.49).fillEllipse(x,a.ground-1,radius,5);
    if (h.brakeMs > 0 && !finish && h.grounded && !h.duckMs) {
      const u = 1-h.brakeMs/88;
      this.cel("stunts",6,x-h.facing*(22+17*u),feet-7,39+9*u).setAlpha(1-u);
    }
    if (land > 0) {
      const gait = 1-land/95;
      const power = finish ? 1 : Math.min(1,h.landingSpeed/600);
      for (const dir of [-1,1]) {
        const plume = power*(dir === -h.facing ? 1 : .72);
        this.cel("streaks",12+Math.floor(4*gait),x+dir*(13+21*gait),feet-6-gait*3,27+plume*(16+16*gait))
          .setFlipX(dir<0).setAlpha(.9*plume*(1-gait*gait));
      }
    }
    const reply = sim.crossing?.rebound;
    const age = reply ? sim.crossing!.age-reply.start : Infinity;
    const point = sim.catchPoint;
    if (point && sim.t-point.at<266 && !finish) {
      const ms=sim.t-point.at;
      for (const piece of point.loose??[]) {
        const c=scattering(piece,ms);
        if (c.y>43 && c.y<a.ground) this.cel("volley",route.frame*6+4,c.x,c.y,34)
          .setRotation(c.angle).setAlpha(c.opacity*.89);
      }
      const frame=ms<48 ? 12 : ms<100 ? 13 : ms<164 ? 14 : 15;
      this.cel("deputy",frame,point.x,point.y,60+ms*.29)
        .setAlpha(Math.min(1,(266-ms)/94));
    }
    if (dash) {
      const sign = h.dashDir;
      const u = 1-h.dashMs/ARCADE_HERO.dashMs;
      const strength = Math.sin(Math.PI*u);
      for (const [lift,tail,lead] of [[39,87,10],[30,104,27],[19,72,5]]) {
        const y = feet-lift;
        const tip = x-sign*lead;
        g.fillStyle(0xffe4a5,.93*strength).fillTriangle(tip,y-2,tip,y+2,x-sign*(tail+20*u),y+3);
      }
      this.cel("stunts",h.grounded ? 6 : 8,x-sign*(34+42*u),feet-(h.grounded ? 8 : 28),35+29*u)
        .setFlipX(sign<0).setAlpha(1-u*u);
    }
    const facing = dash ? h.dashDir : aimSide(sim);
    const tint = this.opts.suit.color === "#b9bec4" ? 0x808080 : color(this.opts.suit.color);
    const opacity = !held && !finish && h.hurtMs>0 && Math.floor(h.hurtMs/90)%2 ? .78 : 1;
    // Use the same two ink contours for the jointed hunter and the
    // full-body ending. The new cels have cooler highlights in the canvas.
    const parts = art.articulated ? hunterParts(art) : [{
      sheet:art.key, frame:art.frame, size:art.size, x:0, y:-art.sole, angle:0, far:false,
    }];
    const fabric = !art.articulated && tint===0x808080 ? 0x897867 : tint;
    this.drawParts(parts,x,feet,facing,fabric,opacity);
    if (h.fireCooldown > 59 && h.hurtMs < 820 && !h.guardMs && h.parryMs <= 90 && !sim.over) {
      const frame = Math.min(3,Math.floor((1000/ARCADE_HERO.fireRate-h.fireCooldown)/ARCADE_STEP_MS));
      const angle = art.articulated ? art.aim?.pitch ?? 0 : 0;
      this.cel("streaks",4+frame,x+facing*(art.handX+3*Math.cos(angle)),feet-art.handY+3*Math.sin(angle),
        [23,27,22,15][frame]).setAlpha([1,1,.65,.46][frame]).setFlipX(facing<0).setRotation(facing*angle);
    }
    // Place the flash where the pink star met the glove. It stays
    // there as the two bodies spring apart, even on a held frame.
    if (reply && age < 396 && !finish) {
      const i = Math.floor(age/33);
      const size = [53,67,84,102,111,120,128,136,141,147,151,154][i];
      this.cel("reversal",i,reply.star.x,reply.star.y,size*(a.width > 400 ? 1 : .78));
    }
    for (const p of foreground) if (p.frame!==9) this.drawToken(p.frame,p.x,p.y,p.size,p.angle,p.face,p.flip);
    for (const p of foreground) if (p.frame===9) this.drawToken(p.frame,p.x,p.y,p.size,p.angle,p.face);
    if (sim.injury) {
      const { x,y,at,token,crew } = sim.injury;
      const ms = sim.t + this.overMs - at;
      if (ms>=0 && ms<214) {
        // The first frame has to read on its own. A 27-pixel stamp and
        // its outline covered the tips of a 38-pixel burst on contact.
        const t = ms/214;
        if (crew!==undefined) {
          // Keep the actual contact pose on the freeze, then kick it
          // back off the hunter. This is debris, with no second hit.
          this.cel("leap",t<.28 ? crew : 5,x+79*t,y-162*t+124*t*t,96)
            .setRotation(4*t).setAlpha(1-t*t);
        }
        const size = (token===undefined && crew===undefined ? 42 : 62) + 26*t;
        this.cel("streaks",8+Math.floor(t*4),x,y,size).setAlpha(1-t*t);
        if (token!==undefined && ms<106) this.drawToken(token,x,y,24,0);
      }
    }
    this.hideSpare();
    this.drawHud(a);
  }

  private drawToken(frame:number,x:number,y:number,size:number,angle:number,face=0,flip=false) {
    if (frame===9) {
      this.cel("deputy",face,x,y,size+12);
      return;
    }
    const cel=frame*6+face;
    const width=size+7;
    const rim=1.42;
    for (const [dx,dy] of [[-rim,0],[rim,0],[0,-rim],[0,rim]]) {
      this.cel("volley",cel,x+dx,y+dy,width+1).setFlipX(flip)
        .setRotation(angle).setTint(0xfff3ce).setTintMode(Phaser.TintModes.FILL);
    }
    this.cel("volley",cel,x,y,width).setFlipX(flip).setRotation(angle);
  }

  // Draw the border around the complete silhouette, never between joints.
  private drawParts(parts: Piece[], x: number, feet: number, side: number, tint: number | undefined, opacity: number) {
    const paint = (part: Piece, dx: number, dy: number) =>
      this.cel(part.sheet,part.frame,x+side*part.x+dx,feet+part.y+dy,part.size)
        .setFlipX(part.flip ?? side<0).setRotation(side*part.angle);
    const rim = tint === undefined ? [[0x241207,1.9],[0xffefbd,1.15]] : [[0x101121,2.9],[0xfff7cf,1.3]];
    for (const [ink,offset] of rim) {
      for (const p of parts) {
        for (const [dx,dy] of [[-offset,0],[offset,0],[0,-offset],[0,offset]]) {
          paint(p,dx,dy).setTint(ink).setTintMode(Phaser.TintModes.FILL);
        }
      }
    }
    for (const p of parts) {
      const cel = paint(p,0,0).setAlpha(opacity);
      if (p.far) cel.setTint(0x9995a5);
      else if (tint !== undefined) cel.setTint(tint).setTintMode(Phaser.TintModes.OVERLAY);
    }
  }

  // Wheel centres come from the painted hubs. A brass bolt and a rim glint
  // turn with distance travelled so braking stops the wheel immediately.
  private drawFlatbed(world:number,x:number,top:number) {
    const width=bedWidth(this.sim.arena.width>400);
    const scale=width/640;
    const place=(slot:number,axis:number,offset:number)=>
      this.cel("flatbed",slot,x+(axis-320)*scale,top+offset*scale,128*scale);
    const floor=this.sim.arena.ground;
    // Compress the tyres on impact. Roll from distance travelled so a
    // stationary wagon and a reversed wagon keep the correct phase.
    const load=world<2 ? (floor-top)/((world===0?114:109)*scale) : 1;
    this.cel("flatbed",0,x,top,width).setOrigin(.5,0).setDisplaySize(width,128*scale*load);
    if(world<2) {
      const hubs=world===0?[139.5,499]:[146.5,504];
      const angle=(x-this.sim.arena.width)/((world===0?40:47)*scale);
      for(let i=0;i<2;i++)
        place(i+1,hubs[i],(world===0?74.5:62)*load).setRotation(angle);
    } else if(world===2) {
      for(let i=0;i<2;i++){
        const span=128*scale*Math.max(.21,Math.abs(Math.sin(this.sim.t/46+i)));
        place(i+1,i ? 476 : 160.5,84).setDisplaySize(span,128*scale);
      }
    } else if(world===3) {
      const tick=this.sim.t/404;
      place(1,319.5,46.5).setRotation(Math.PI/6*(Math.floor(tick)+Math.min(1,(tick%1)*6)));
    } else {
      for(let i=0;i<3;i++) {
        const u=(this.sim.t/570+i/3)%1;
        this.g.lineStyle(1.5,0xbefeff,.88*(1-u)).strokeCircle(x+width*.43+32*u,top+56*scale-36*u,1+5*u);
      }
    }
  }

  private drawWheels(world: number, rig: Phaser.GameObjects.Image) {
    const { x, displayWidth: size } = rig;
    const { angle: rake, margin } = axle(world,size);
    rig.setRotation(rake);
    rig.y = this.sim.arena.ground + margin - rig.displayHeight/2;
    const deck = this.sim.arena.ground;
    const hubs = world === 0 ? [[105,30,28], [208,44,27]]
      : [[151,45,32], [216,53,34], [279,61,34]];
    const ratio = size/335;
    for (const [axle, rise, r] of hubs) {
      const dx = (axle - 167.5)*ratio, dy = rig.displayHeight/2 - rise*ratio;
      const cx = x + dx*Math.cos(rake) - dy*Math.sin(rake);
      const cy = rig.y + dx*Math.sin(rake) + dy*Math.cos(rake);
      const radius = r*ratio;
      const angle = (x-this.sim.arena.width) / radius;
      this.g.fillStyle(0x211018,.54).fillEllipse(cx,deck-1,2.1*radius,6);
      this.cel("rivet",0,cx,cy,radius*2).setRotation(angle);
    }
  }

  private drawCockpit(x: number, feet: number, world: number, calling: boolean, exit?:number) {
    const sim = this.sim;
    const a = sim.arena;
    const frame = driverPose(sim, calling);
    const texture = this.textures.getFrame("rig");
    const mount = cockpitMount(world, a.width, a.ground, x, feet, texture.height / texture.width);
    const { base, height, size, driver, driverX, driverY, seatX, seatY } = mount;
    const cx = mount.cx + (exit ?? 0);
    const cy = base - height/2;
    const spin = (sim.t+this.overMs)*.006;
    for (let i=0;i<3;i++) {
      const u = ((sim.t+this.overMs)/625+i/3)%1;
      const tailX = cx+size*.30+47*u;
      if (world === 4) {
        this.g.lineStyle(1.6,0x9cffff,1-u).strokeCircle(tailX,cy+38-73*u,3+8*u);
      } else if (world < 3) {
        this.cel("effects",8,tailX,base-12-19*u,29+32*u).setAlpha((1-u)*.8);
      }
    }
    const rig = this.cel("rig",0,cx,cy,size).setDisplaySize(size,height);
    if (world < 2) this.drawWheels(world,rig);
    if (world === 3) {
      this.cel("stunts",3,cx+size*.10,base-height*.215,size*.122).setRotation(spin);
    }
    if (exit !== undefined) return;
    // Anchor the brass rail. The body changes pose independently of the hull.
    this.actor("pilot",frame,driverX,driverY,driver);
    if (!sim.over && (sim.attack.state === "telegraph" || sim.throwMs > 290)) {
      const u = sim.attack.state === "telegraph" ? 1-Math.min(1,sim.attack.ms/615) : sim.throwMs/380;
      this.cel("effects",5,x-45,feet-(a.width>400 ? 93 : 69),11+26*u).setRotation(spin).setAlpha(.74+.26*u);
    }
    if (sim.staggerMs) {
      for (let i=0;i<3;i++) {
        this.cel("effects",5,seatX+32*Math.cos(spin+i*2.094),seatY-driver*.69+9*Math.sin(spin+i*2.094),15);
      }
    }
  }

  private drawFinale(p: Sim["projectiles"][number], x: number, y: number) {
    const { arena: a, t } = this.sim;
    const g = this.g;
    const warning = p.age! < 0;
    const pulse = .7+.3*Math.cos(t*.029);
    const floor = a.ground;
    switch (p.motion) {
      case "broil": {
        const w = p.w!;
        if (warning) {
          const heat = Math.max(0,1+p.age!/740);
          g.fillStyle(0xff4d00,.44*heat).fillRect(x,floor-50,w,50);
          g.lineStyle(3,0xffb63c,pulse).lineBetween(x,floor-2,x+w,floor-2);
          if (heat > 0) this.cel("effects",7,x+w/2,floor-8,13+heat*31).setAlpha(heat);
        } else {
          this.cel("promenade",0,x+w/2,y-2,w+7).setOrigin(.5,0);
          for (let i=0;i<3;i++) {
            const u = (p.age!/320+i/3)%1;
            this.cel("effects",5,x+w*(i+.5)/3,y-26*u,9*(1-u)).setAlpha(1-u);
          }
        }
        return true;
      }
      case "express": {
        const dir = Math.sign(p.vx);
        const cx = dir===1 ? 14 : x;
        if (warning) {
          for (let i=0; i<3; i++) {
            const u = cx+dir*(i*16+3);
            g.fillStyle(GOLD,pulse).fillTriangle(u,floor-26,u+dir*12,floor-18,u,floor-10);
          }
        } else {
          const cart = this.actor("promenade",11,x+p.w!/2,floor+p.w!*.03,p.w!,dir===1);
          cart.setTint(0xea8f43).setTintMode(Phaser.TintModes.OVERLAY);
          this.cel("effects",5,x+(dir===1 ? p.w! : 0),floor-12,12+10*pulse);
          this.cel("stunts",6,x+(dir===1?0:p.w!),floor-7,43).setFlipX(dir===1).setAlpha(pulse);
        }
        return true;
      }
      case "searchlight": {
        if (warning) {
          const locked = p.age! > -580;
          const lampX = a.boss.x+8, lampY = a.boss.y+37;
          const rim = locked ? 0xff6329 : PAPER;
          g.fillStyle(locked ? 0xffb73c : PAPER,locked ? .43 : .2)
            .fillTriangle(lampX,lampY,x-31,floor,x+31,floor);
          for (const side of [-1,1]) {
            const end = x+side*31;
            g.lineStyle(3,INK,.55).lineBetween(lampX,lampY,end,floor-3);
            g.lineStyle(1.8,rim,.97).lineBetween(lampX,lampY,end,floor-3);
          }
          g.lineStyle(5,INK,.74).strokeEllipse(x,floor-5,56,10);
          g.lineStyle(3,rim,pulse).strokeEllipse(x,floor-5,56,10);
          if (locked) {
            this.cel("effects",5,x,floor-8,24+6*pulse);
            g.lineStyle(2.5,0xfffbd1,pulse).strokeCircle(x,y,26);
          }
        }
        this.cel("stunts",2,x,y,61).setRotation(warning ? .14*Math.sin(t*.018) : p.vx ? p.age!*.006 : -.3);
        return true;
      }
      case "rewind": {
        const u = p.age!/1000;
        const turn = u>1 && u<1.61;
        if (turn) {
          g.lineStyle(2,0xffc650,pulse).strokeCircle(x,y,25);
          g.fillStyle(PAPER).fillTriangle(x+27,y-6,x+38,y,x+27,y+6);
        }
        this.cel("stunts",3,x,y,41).setAlpha(warning ? .6 : 1)
          .setRotation(Math.min(1.34,u,2.95-u)*-5);
        if (p.pink) this.cel("effects",9,x,y,30);
        return true;
      }
      case "flood": {
        const wave = warning ? floor-2 : y;
        g.fillStyle(0x065786,.76).fillRect(0,wave,a.width,floor-wave);
        for (let j=0;j<a.width;j+=6) {
          const crest = wave+2*Math.cos(.071*j+.018*t);
          g.fillStyle(0x22b6c3,.92).fillRect(j,crest,6,8);
          g.fillStyle(PAPER,.95).fillRect(j,crest,6,2.5);
        }
        for (let j=0;j<a.width;j+=93) {
          const u = (t/530+j*.013)%1;
          this.cel("stunts",4,j+18+8*u,wave-8*u,warning ? 24 : 43).setAlpha(1-u);
        }
        return true;
      }
      default: return false;
    }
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

  // A fixed column is safe to cross until the clock closes. Its rim
  // brightens at the same point in time as the two-note warning.
  private drawLane(p: Sim["projectiles"][number], x: number, y: number, world: number) {
    const g = this.g;
    const floor = this.sim.arena.ground;
    const up = p.motion === "blowhole" || p.motion === "tide";
    const sign = up ? -1 : 1;
    const radius = p.motion === "blowhole" ? 15 : p.r;
    const remaining = -p.age!;
    const u = 1 - remaining/p.warningMs!;
    const colour = p.pink ? PINK : remaining < 180 ? 0xff7338 : 0xffcc4f;
    const cy = up ? floor-21 : y;
    g.fillStyle(colour,.12+u*.12).fillRect(x-radius,47,2*radius,floor-47);
    for (const side of [-1,1]) {
      const edge = x+side*radius;
      g.lineStyle(2.5,INK,.62).lineBetween(edge,47,edge,floor);
      g.lineStyle(1.1,colour,.97).lineBetween(edge,47,edge,floor);
    }
    // A clock at the source, and two travelling chevrons, so the
    // direction stays legible even when the hunter is in front of it.
    for (let j=0;j<2;j++) {
      const ay = cy + sign*(30+(floor-124)*((u+j*.5)%1));
      for (const side of [-1,1]) {
        g.lineStyle(5,INK,.86).lineBetween(x+side*6,ay,x,ay+sign*5);
        g.lineStyle(2.6,PAPER).lineBetween(x+side*6,ay,x,ay+sign*5);
      }
    }
    const r = 13+(1-u)*8;
    g.fillStyle(INK,.82).fillCircle(x,cy,r+1);
    g.lineStyle(3,colour).beginPath().arc(x,cy,r,-Math.PI/2,Math.PI*(1.5-2*u)).strokePath();
    if (p.motion === "chute" || p.motion === "blowhole") this.cel("stunts",world,x,cy,31);
    else if (p.pink) this.cel("deputy",3,x,cy,23);
    else this.cel("volley",world*6+Number(remaining<180),x,cy,26);
  }

  // What the boss is winding up to, so every attack can be seen coming
  private drawWarning(g: Phaser.GameObjects.Graphics) {
    const sim = this.sim;
    const a = sim.arena;
    const attack = sim.attack.state === "telegraph" ? sim.boss.phases[sim.phase - 1].attacks[sim.attack.index % sim.boss.phases[sim.phase - 1].attacks.length] : null;
    if (!attack) return;
    const blink = Math.floor(sim.t / 120) % 2 === 0;
    g.fillStyle(GOLD, blink ? 0.95 : 0.45);
    if (attack.kind === "slide" || attack.kind === "swoop") {
      const y = a.ground - (attack.kind === "slide" ? 18 : 62);
      const shift = (sim.t/9)%44;
      for (let x = a.boss.x-40-shift; x>8; x-=44) {
        g.fillStyle(INK,.94).fillTriangle(x-4,y,x+13,y-9,x+13,y+9);
        g.fillStyle(GOLD,.98).fillTriangle(x,y,x+11,y-6,x+11,y+6);
      }
    } else if (attack.kind === "wave" || attack.kind === "griddle") {
      // Arrows along the ground: jump this one
      for (let x = a.boss.x - 24; x > 8; x -= 26) g.fillTriangle(x, a.ground - 6, x + 9, a.ground - 11, x + 9, a.ground - 1);
    } else if (attack.kind === "stamp" || attack.kind === "tide" || attack.kind === "blowhole") {
      const x = sim.hero.x + ARCADE_HERO.width/2;
      const fall = attack.kind === "stamp";
      const y = fall ? 55 : a.ground-3;
      const d = fall ? 1 : -1;
      g.fillStyle(INK).fillTriangle(x-12,y,x+12,y,x,y+15*d);
      g.fillStyle(GOLD,blink ? 1 : .76).fillTriangle(x-8,y+d,x+8,y+d,x,y+12*d);
    } else if (attack.kind === "pendulum" || attack.kind === "return") {
      this.cel("stunts",routeFor(sim.boss.bounty).frame,a.boss.x-8,a.boss.y+106,49)
        .setRotation(sim.t/240).setAlpha(blink ? .96 : .74);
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

    const cue = sim.cue && sim.counterStreak === 2 ? "Dodge!  " + sim.cue : crossingCue(sim);
    if (cue !== this.lastCue) {
      this.lastCue = cue;
      this.cueText.setText(cue ?? "").setColor(sim.counterStreak === 2 ? "#97f8ff" : "#e0a92a");
      this.cueText.setScale(Math.min(1, (a.width-28)/Math.max(1,this.cueText.width)));
    }
    const line = sim.cue ? null : sim.line?.text ?? null;
    if (line !== this.lastLine) {
      this.lastLine = line;
      this.lineText.setText(line ? `"${line}"` : "");
    }
    if (sim.over && !this.koText.text) {
      this.koText.setY(sim.over === "won" ? a.height*.207 : a.height*.34);
      this.koText.setText(sim.over === "won" ? "Knockout!" : "Downed!");
      this.koText.setColor(sim.over === "won" ? "#e0a92a" : "#f3ead7");
    }
    this.koText.setScale(sim.over ? Math.min(1, 0.4 + this.overMs / 300) : 1);
    this.popText.setVisible(!sim.over && this.popMs > 0);
    if (this.popMs > 0) {
      // Keep the result by the earned cards. The hunter can already
      // be rebounding into a second volley while this text is visible.
      const bounce = Math.sin(Math.PI*Math.min(1,(650-this.popMs)/180));
      this.popText.setPosition(a.width-(sim.mode === "easy" ? 110 : 62),a.height-18-2*bounce)
        .setScale(1+.13*bounce).setAlpha(Math.min(1,this.popMs/300));
    }
  }
}
