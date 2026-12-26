import { advanceVolley, breakVolley, cover, rainLane, spread, type Knockaway, type Volley } from "./volley";
import { boardingMs, boardVehicle } from "./boarding";
import { overlapsHero } from "./contact";
import { atContact, type Catch } from "./gloves";
import { aimX, aimY, throwOrigin, plantTime } from "./gesture";
import { cross, aimSide, passStar, turnBack, struckByRival, type Crossing } from "./crossing";
import { advanceFinale, releaseFinale } from "./finale";
import { flight, callCrew, advanceCrew, returnCrew, sendBack, type ReturnPass } from "./relay";
import { onStripe, type Hurdle } from "./course";
import { shiftWeight, type Stance } from "./stance";
import { counter, type Stumble } from "./spill";
import { moveRival, flourishOrigin } from "./rivals";
import { hunterFrame } from "./hunter";
import { releaseMachine, advanceMachine, obstacleWidth } from "./machinery";
import { RECOIL_MS, beforeMove, launchVelocity, moveHunter, rebound, type Lift } from "./movement";
import { knockOut, type Tumble } from "./tumble";
import { advancePitch, advanceRoute, batBack, shootCrew, type Runner } from "./pursuit";
import { routeFor, REEL_MS, ARCADE_EASY, ARCADE_HERO, ARCADE_STEP_MS, arcadeBossHp, type ArcadeAttack, type ArcadeBoss, type ArcadeMode, type ArcadeReport } from "@shared/arcade";

// The fight itself, with no drawing and no browser: one fixed step at a time, so the same
// inputs always play out the same way and the screen's frame rate never changes the
// speed. The Phaser scene draws whatever this says.

export interface ArcadeInput {
  left: boolean;
  right: boolean;
  axis?: number;
  fire: boolean;
  // Presses since the last step (a tap between frames still counts)
  jump: boolean;
  jumpHeld?: boolean;
  drop?: boolean;
  dash: boolean;
  special: boolean;
}

export interface Arena {
  width: number;
  height: number;
  ground: number;
  // The rival starts on the right and can cross the stage in the first round.
  boss: { x: number; y: number; px: number; py: number; vx: number; w: number; h: number; focus: number; lean: number; plantX?: number };
}

export function arenaFor(wide: boolean): Arena {
  const width = wide ? 640 : 360;
  const height = wide ? 360 : 420;
  const ground = height - (wide ? 55 : 76);
  const x = width - (wide ? 158 : 125), y = ground - 94;
  return { width, height, ground, boss: { x, y, px: x, py: y, vx: 0, w: 82, h: 94, focus: 67, lean: -6 } };
}

export type Projectile = {
  x: number; y: number; px: number; py: number;
  vx: number; vy: number;
  // A round shot has a radius; a wave along the ground is a box
  r: number;
  w?: number; h?: number;
  pink: boolean;
  crew?: boolean;
  volley?: Volley;
  windupY?: number;
  motion?: ArcadeAttack["kind"];
  age?: number;
  warningMs?: number;
  base?: number;
  center?: number;
  startY?: number;
};
type Shot = { x: number; y: number; px: number; py: number; vx: number; vy: number; damage: number; big: boolean; deputy?: boolean };

export interface Sim {
  course?: import("./course").Course;
  t: number;
  // Two pursuit locations, then the human duel. Reels freeze the action clock.
  act: number;
  travelMs: number;
  beat: number;
  reel: number;
  runners: Runner[];
  returnPass?: ReturnPass;
  crossing?: Crossing;
  ledges: Lift[];
  hurdles: Hurdle[];
  bursts: Tumble[];
  stance?: Stance;
  boardingMs: number;
  suspension: { y: number; v: number };
  impact: { x: number; y: number };
  catchPoint?: { x:number; y:number; at:number; loose?:Knockaway[] };
  injury?: { x:number; y:number; at:number; token?:number; crew?:number; visor?:ReturnType<typeof hunterFrame> };
  throwMs: number;
  staggerMs: number;
  stumble?: Stumble;
  counterStreak: number;
  arena: Arena;
  mode: ArcadeMode;
  boss: ArcadeBoss;
  rng: () => number;
  hero: {
    x: number; y: number; px: number; py: number;
    vx: number; vy: number;
    coyoteMs: number; jumpBufferMs: number; landMs: number; airMs: number;
    clearance: number; spinSpeed: number; released?: { rise: number; at: number; trim: number; spin: number }; liftDrift: number; launchRun: boolean; landingSpeed: number;
    brakeMs: number; duckMs: number; previousDuck: number; guardMs: number; parryMs: number;
    withdrawMs: number; contact?: Catch;
    recoilMs: number; variableJump: boolean; stride: number; stepTravel: number;
    grounded: boolean;
    facing: 1 | -1;
    dashMs: number; dashCooldown: number; dashDir: 1 | -1; queuedDash: -1 | 0 | 1;
    hurtMs: number;
    fireCooldown: number;
    firedAt?: { x:number; y:number };
    hp: number;
  };
  bossHp: number;
  bossMaxHp: number;
  bossFlashMs: number;
  phase: number;
  // Where the boss is in its routine
  attack: { index: number; state: "rest" | "telegraph" | "attack"; ms: number; fired: number; nextMs: number };
  cue: string | null;
  // A phase's opening line, shown for a moment
  line: { text: string; ms: number } | null;
  projectiles: Projectile[];
  shots: Shot[];
  meter: number;
  hitsTowardCard: number;
  stats: { cleared: number; hitsTaken: number; parries: number; shotsHit: number; specials: number };
  // A short freeze and a shake when the hero is hit
  hitStopMs: number;
  buffered?: Pick<ArcadeInput, "jump" | "dash" | "special">;
  shakeMs: number;
  over: "won" | "lost" | null;
  // Things the screen may want to sound or flash, cleared each step
  events: ("crewBeat" | "scatter" | "board" | "pitch" | "scuff" | "gather" | "spring" | "plunge" | "double" | "splat" | "flop" | "skid" | "vault" | "stomp" | "brace" | "ferry" | "step" | "plant" | "lock" | "arrive" | "swish" | "heel" | "rung" | "windup" | "slide" | "swoop" | "finale" | "whistle" | "crash" | "accent" | "land" | "machine" | "pop" | "throw" | "jump" | "dash" | "scene" | "duel" | "shot" | "hit" | "hurt" | "parry" | "special" | "phase" | "won" | "lost")[];
}

// mulberry32, seeded by the server, so the boss's rain falls the same way for the same run
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newSim(boss: ArcadeBoss, mode: ArcadeMode, seed: number, wide: boolean): Sim {
  const arena = arenaFor(wide);
  const hp = arcadeBossHp(boss, mode);
  const x = 40;
  const y = arena.ground - ARCADE_HERO.height;
  return {
    t: 0, act: 0, travelMs: 0, beat: 0, reel: REEL_MS[0], runners: [], ledges: [], hurdles: [], bursts: [], boardingMs: 0, suspension: { y: 0, v: 0 }, impact: { x: 0, y: 0 }, throwMs: 0, staggerMs: 0, counterStreak: 0,
    arena,
    mode,
    boss,
    rng: seeded(seed),
    hero: { x, y, px: x, py: y, vx: 0, vy: 0, coyoteMs: 0, jumpBufferMs: 0, landMs: 0, airMs: 0, clearance: 0, spinSpeed: 0, liftDrift: 0, launchRun: false, landingSpeed: 0, brakeMs: 0, duckMs: 0, previousDuck: 0, guardMs: 0, parryMs: 0, withdrawMs: 0, recoilMs: 0, variableJump: false, stride: 0, stepTravel: 0, grounded: true, facing: 1, dashMs: 0, dashCooldown: 0, dashDir: 1, queuedDash: 0, hurtMs: 0, fireCooldown: 0, hp: ARCADE_HERO.hp },
    bossHp: hp,
    bossMaxHp: hp,
    bossFlashMs: 0,
    phase: 1,
    attack: { index: 0, state: "rest", ms: 1400, fired: 0, nextMs: 0 },
    cue: null,
    line: null,
    projectiles: [],
    shots: [],
    meter: 0,
    hitsTowardCard: 0,
    stats: { cleared: 0, hitsTaken: 0, parries: 0, shotsHit: 0, specials: 0 },
    hitStopMs: 0,
    shakeMs: 0,
    over: null,
    events: [],
  };
}

export function reportOf(sim: Sim): ArcadeReport {
  return { act: sim.act, defeated: sim.over === "won", ...sim.stats, phase: sim.phase };
}

const speedOf = (sim: Sim, speed: number) => (sim.mode === "easy" ? speed * ARCADE_EASY.bulletSpeed : speed);

const heroCentre = (sim: Sim) => ({ x: sim.hero.x + ARCADE_HERO.width / 2, y: sim.hero.y + ARCADE_HERO.height / 2 });

function spawn(sim: Sim, attack: ArcadeAttack, n: number): void {
  const a = sim.arena;
  // A rival that got a shot off can be interrupted again.
  sim.counterStreak = 0;
  const speed = speedOf(sim, attack.speed);
  const pink = attack.pink ? (n + 1) % attack.pink === 0 : false;
  const from = flourishOrigin(sim,attack.kind) ?? throwOrigin(sim,attack);
  if (sim.phase === 3) {
    sim.suspension.v += n === 0 ? 167 : 95;
  }
  if (releaseFinale(sim,attack,n,speed)) {
    sim.throwMs = 380;
    return;
  }
  const machine = releaseMachine(sim, attack, n, speed);
  const signature = ["skip", "stamp", "gust", "orbit", "tide"].includes(attack.kind);
  const accent = n === 0 && signature;
  // Let the crew clear the lane ahead of a physical charge.
  if (signature && "count" in attack && n === (sim.phase === 1 ? 0 : attack.count-1)) callCrew(sim);
  if (!machine || sim.phase === 3 || (sim.mode === "normal" && n === 0)) {
    sim.throwMs = 380;
    if (!machine) sim.events.push(accent ? "accent" : "throw");
  }
  const to = heroCentre(sim);
  const toward = Math.atan2(to.y - from.y, to.x - from.x);
  const shot = (x: number, y: number, angle: number, r = 7): Projectile =>
    ({ x, y, px: x, py: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r, pink });
  if (machine) {
    if(sim.mode==="normal" && n===0) cover(sim,from,true);
    return;
  }
  if(accent && sim.mode==="normal") cover(sim,from,false);
  if (attack.kind === "spread") {
    const arc = (attack.arc * Math.PI) / 180;
    for (let i = 0; i < attack.count; i++) {
      const angle = attack.count === 1 ? toward : toward - arc / 2 + (arc * i) / (attack.count - 1);
      const p = shot(from.x, from.y, angle);
      p.volley=spread(sim.t,i,attack.count,toward);
      p.age=0;
      p.pink = attack.pink ? (i + 1) % attack.pink === 0 : false;
      sim.projectiles.push(p);
    }
  } else if (attack.kind === "aimed") {
    sim.projectiles.push({...shot(from.x, from.y, toward),age:0});
  } else if (attack.kind === "rain") {
    const x = rainLane(sim,pink);
    // Spend the offscreen part of the fall showing where it will land.
    // Keep the original impact time, including the fraction of a tick
    // between crossing the top border and moving through open space.
    const warningMs = 72_000 / speed;
    sim.projectiles.push({ ...shot(x, 62, Math.PI / 2, 8), vx: 0, vy: speed, age: -warningMs, warningMs });
  } else if (attack.kind === "stamp" || attack.kind === "tide") {
    // Lock the column at release. The warning hangs at its edge for half a second.
    const rising = attack.kind === "tide";
    const p = shot(to.x, rising ? a.ground - 2 : 74, rising ? -Math.PI/2 : Math.PI/2, 10);
    sim.projectiles.push({ ...p, motion: attack.kind, age: -560, warningMs: 560 });
  } else if (attack.kind === "orbit" || attack.kind === "skip" || attack.kind === "gust") {
    const p = shot(from.x, from.y, Math.PI, 10);
    if (attack.kind === "orbit") p.center = to.x;
    sim.projectiles.push({ ...p, motion: attack.kind, age: 0, base: n, startY: from.y });
  } else if (attack.kind === "wave") {
    const h = attack.height;
    const w = obstacleWidth(routeFor(sim.boss.bounty).frame,h);
    sim.projectiles.push({ ...shot(from.x-10,a.ground-h,Math.PI,0), vy:0,
      motion:"wave", age:0, base:n, w, h });
  }
}

function addCard(sim: Sim) {
  sim.meter = Math.min(ARCADE_HERO.meterMax, sim.meter + 1);
}

function meetStar(sim:Sim,reach:number) {
  const h=sim.hero;
  if(!h.guardMs) return false;
  const near=(p:Projectile)=>p.pink && (p.age??0)>=0 && overlapsHero(sim,p,reach);
  const pink=sim.projectiles.find(p=>p.crew && near(p)) ?? sim.projectiles.find(near);
  // A loose star has priority over the badge on a charging rival.
  if(pink) {
    if(pink.crew) sim.returnPass=sendBack(pink);
    else {
      sim.catchPoint={x:pink.x,y:pink.y,at:sim.t};
      if(sim.act<2) batBack(sim,pink);
      else if(pink.volley) sim.catchPoint.loose=breakVolley(sim,pink);
    }
    sim.projectiles.splice(sim.projectiles.indexOf(pink),1);
  } else {
    const star=passStar(sim);
    if(!star || !overlapsHero(sim,star,reach)) return false;
    turnBack(sim);
  }
  sim.stats.parries++;
  addCard(sim);
  sim.events.push("parry");
  h.guardMs=0;
  h.contact=atContact(sim);
  h.parryMs=305;
  return true;
}

// Only an adventure can supply terrain. Ranked simulation and reports
// have no reference to the case-specific transformations.
export interface DuelTerrain {
  readonly phase: number;
  readonly gravityScale: number;
  arrange(sim: Sim): void;
  fireMultiplier(sim: Sim): number;
  intercept(sim: Sim): void;
}

// One fixed step of the fight. Presses in `input` are used and should be cleared after.
export function step(sim: Sim, input: ArcadeInput, terrain?: DuelTerrain,
                     guard?: { absorb(sim: Sim): boolean }): void {
  sim.events = [];
  if (sim.over) return;
  const dt = ARCADE_STEP_MS;
  const s = dt / 1000;
  sim.t += dt;
  if (sim.catchPoint && sim.t-sim.catchPoint.at >= 266) sim.catchPoint = undefined;
  if (sim.injury && sim.t-sim.injury.at >= 214) sim.injury = undefined;
  if (sim.reel > 0) {
    sim.reel = Math.max(0, sim.reel - dt);
    if (!sim.reel && sim.act === 2) {
      sim.line = { text: sim.boss.phases[0].line, ms: 1700 };
      shiftWeight(sim);
    }
    return;
  }
  if (sim.hitStopMs > 0) {
    // Collect short presses during impact. The first moving tick takes them
    // once, along with the current direction and actual jump hold.
    const press = sim.buffered ??= { jump: false, dash: false, special: false };
    press.jump ||= input.jump;
    press.dash ||= input.dash;
    press.special ||= input.special;
    sim.hitStopMs = Math.max(0,sim.hitStopMs - dt);
    return;
  }
  if (sim.buffered) {
    const { jump, dash, special } = sim.buffered;
    input = { ...input, jump: jump || input.jump, dash: dash || input.dash, special: special || input.special };
    sim.buffered = undefined;
  }
  sim.shakeMs = Math.max(0, sim.shakeMs - dt);
  sim.bossFlashMs = Math.max(0, sim.bossFlashMs - dt);
  if (sim.line) {
    sim.line.ms -= dt;
    if (sim.line.ms <= 0) sim.line = null;
  }
  const a = sim.arena;
  const h = sim.hero;
  sim.throwMs = Math.max(0, sim.throwMs - dt);
  sim.staggerMs = Math.max(0, sim.staggerMs - dt);
  if (!sim.staggerMs) sim.stumble = undefined;
  const ride = beforeMove(sim);
  const chase = sim.act < 2;
  let flat = false;
  if (chase) {
    advanceRoute(sim, dt);
    if (sim.reel) return;
  } else {
    sim.boardingMs = Math.max(0, sim.boardingMs - dt);
    flat = !!moveRival(sim);
    if (sim.phase > 1) {
      const span = a.width - 216;
      const low = sim.ledges[0] ??= { x: 0, y: 0, w: 83 };
      low.x = 18 + span * (.43 + .37 * Math.sin(sim.t / 970));
      low.y = a.ground - 73 + Math.sin(sim.t / 520) * 13;
      if (sim.phase === 3) {
        const high = sim.ledges[1] ??= { x: 0, y: 0, w: 78 };
        high.x = 9 + span * (.46 - .43 * Math.sin(sim.t / 970));
        high.y = a.ground - 124 + Math.sin(sim.t / 650) * 10;
      }
    }
  }
  if (!chase) terrain?.arrange(sim);
  // A jump in the air near a pink shot is a parry: the shot is gone, the hero bounces.
  // Only a second press in the air opens the palm. Keep it open long
  // enough for a pink star approaching between input and contact.
  h.withdrawMs = h.guardMs > 0 && h.guardMs <= dt ? 82 : Math.max(0,h.withdrawMs-dt);
  h.guardMs = h.grounded ? 0 : input.jump ? 100 : Math.max(0, h.guardMs - dt);
  h.parryMs = Math.max(0, h.parryMs - dt);
  if (h.guardMs) h.withdrawMs=0;
  const parried=meetStar(sim,ARCADE_HERO.parryReach);
  moveHunter(sim, input, ride, parried, terrain?.gravityScale);

  // Lead with the hand. Ordinary fire has a fixed trajectory, so a sudden
  // change of height can beat it. A spent card alone follows the opponent.
  h.fireCooldown = Math.max(0, h.fireCooldown - dt);
  const targetX = aimX(sim);
  const targetY = aimY(sim);
  h.firedAt = undefined;
  function fire(big: boolean) {
    // A hit moves the rival later in this step. Keep the release bearing
    // through that drawing, then follow the moving target on the next.
    h.firedAt = {x:targetX,y:targetY};
    const hand = hunterFrame(sim, true);
    const origin = h.x + ARCADE_HERO.width/2 + (h.dashMs ? h.dashDir : aimSide(sim))*hand.handX;
    const muzzleY = h.y + ARCADE_HERO.height - hand.handY;
    // When answering a wind-up, a card has to be fast enough to cross
    // a wide arena. Use the range at launch, not the distance remaining.
    // It can still arrive late. Only contact interrupts an attack.
    const answering = big && sim.attack.state === "telegraph";
    const speed = !big ? ARCADE_HERO.shotSpeed : answering
      ? Math.max(ARCADE_HERO.specialSpeed, Math.hypot(targetX-origin,targetY-muzzleY) / .32)
      : ARCADE_HERO.specialSpeed;
    const lowLane = h.grounded && h.y + ARCADE_HERO.height >= a.ground;
    const angle = chase ? (lowLane ? Math.atan2(a.ground-27-muzzleY, a.width*.41) : 0)
      : Math.atan2(targetY - muzzleY, targetX - origin);
    sim.shots.push({ x: origin, px: origin, y: muzzleY, py: muzzleY, vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed, damage: big ? ARCADE_HERO.specialDamage : ARCADE_HERO.shotDamage * (terrain?.fireMultiplier(sim) ?? 1), big });
  }
  // Rebounding through a tight cluster of gears must not spend a
  // heart before the hunter can shoot. Machines and bodies still hit.
  const rebounding = h.parryMs > 90;
  if (input.fire && !h.fireCooldown && !h.guardMs && !rebounding) {
    h.fireCooldown = 1000 / ARCADE_HERO.fireRate;
    fire(false);
    sim.events.push("shot");
  }
  if (!chase && input.special && sim.meter > 0) {
    sim.meter--;
    sim.stats.specials++;
    fire(true);
    sim.events.push("special");
  }
  for (const shot of sim.shots) {
    shot.px = shot.x;
    shot.py = shot.y;
    if (shot.big) {
      const angle = Math.atan2(targetY - shot.y, targetX - shot.x);
      const speed = Math.hypot(shot.vx,shot.vy);
      shot.vx = Math.cos(angle) * speed;
      shot.vy = Math.sin(angle) * speed;
    }
    shot.x += shot.vx * s;
    shot.y += shot.vy * s;
  }
  // A diving body turns broadside. Lower shots that would hit an
  // upright torso must pass beneath it until the feet unfold.
  sim.shots = sim.shots.filter((shot) => {
    if (chase) return shot.x < a.width + 8 && shot.y > 26 && shot.y < a.ground + 3 &&
      !shootCrew(sim, shot.x, shot.y, shot.deputy);
    if (Math.abs(shot.x - targetX) > (flat ? 46 : 30) || Math.abs(shot.y - targetY) > (flat ? 15 : 46))
      return shot.x > -10 && shot.x < a.width && shot.y > -10 && shot.y < a.ground + 10;
    if (shot.big && sim.attack.state === "telegraph" && sim.counterStreak < 2) {
      // Stored cards should buy openings without cancelling the entire round.
      // A third card still does full damage during the marked attack.
      if (sim.mode === "normal" && sim.phase === 3) sim.counterStreak++;
      counter(sim);
      sim.attack = { index: sim.attack.index + 1, state: "rest", ms: 1100, fired: 0, nextMs: 0 };
      sim.cue = null;
      sim.events.push("parry");
    }
    sim.bossHp = Math.max(0, sim.bossHp - shot.damage);
    sim.impact = { x: shot.x, y: shot.y };
    sim.bossFlashMs = 60;
    sim.events.push("hit");
    if (!shot.big) {
      sim.stats.shotsHit++;
      if (++sim.hitsTowardCard >= ARCADE_HERO.hitsPerCard) {
        sim.hitsTowardCard = 0;
        addCard(sim);
      }
    }
    return false;
  });
  sim.runners = sim.runners.filter(r => r.hp > 0);
  if (sim.bossHp <= 0) {
    sim.over = "won";
    sim.ledges = [];
    sim.line = null;
    sim.projectiles = [];
    sim.shots = [];
    sim.returnPass = undefined;
    sim.bossFlashMs = 0;
    sim.cue = null;
    sim.events.push("won");
    return;
  }

  // --- The boss: phases, then rest, wind-up, attack -----------------------------
  if (!chase) {
    duel(sim, dt);
    shiftWeight(sim);
  }

  // --- The boss's shots ---------------------------------------------------------
  for (const p of sim.projectiles) {
    p.px = p.x;
    p.py = p.y;
    if (p.age !== undefined) p.age += dt;
    const age = (p.age ?? 0) / 1000;
    if (p.crew) {
      advanceCrew(sim,p,dt);
      continue;
    }
    if (p.volley) {
      advanceVolley(p,dt);
      continue;
    }
    if (p.windupY!==undefined) {
      advancePitch(sim,p,dt);
      continue;
    }
    if (p.motion && advanceFinale(p,sim,s)) continue;
    if (age < 0) {
      // Each locked target gets one wooden double tap. Avoid a second
      // percussion line on the continuous showers or bank of parcels.
      if (p.warningMs && (p.motion === "stamp" || p.motion === "tide" || p.motion === "blowhole") &&
          p.age! <= -180 && p.age! + dt > -180) sim.events.push("lock");
      continue;
    }
    p.x += p.vx * s;
    p.y += p.vy * (p.warningMs && !p.motion ? Math.min(s,age) : s);
    advanceMachine(p, a.ground, s, age);
    if (p.motion === "skip") {
      p.y = a.ground - 11 - (77 + 22 * (sim.phase - 1)) * Math.abs(Math.sin(age * 4.6 + 0.65));
    } else if (p.motion === "gust") {
      p.y = a.ground - 30 - 18 * Math.cos(age * 6 + (p.base ?? 0));
    } else if (p.motion === "orbit") {
      const angle = age * 5 + (p.base ?? 0) * Math.PI;
      p.x += Math.cos(angle) * 128 * s;
      // Lock the crest to the hunter's lane at release. Measuring
      // height by elapsed time put both gears at knee level on a phone.
      // The horizontal stutter keeps its clock even if the hunter moves.
      const turn = (p.x - (p.center ?? p.px)) * .034 + (p.base ?? 0) * Math.PI;
      p.y = a.ground - 56 - 43 * Math.cos(turn);
    }
    if (p.startY !== undefined && age < .36) {
      const t = age / .36;
      p.y = p.startY + (p.y - p.startY) * t * t * (3 - 2*t);
    }
  }
  sim.projectiles = sim.projectiles.filter((p) => p.x > -(p.w ?? 0)-60 && p.x < a.width + 60 && p.y < a.height + 40 && p.y > -80);
  returnCrew(sim,dt);
  if (terrain && terrain.phase === sim.phase) terrain.intercept(sim);
  // A rising hunter and a falling star can close more than the glove's
  // reach in one tick. Give an open palm priority at actual contact.
  if (meetStar(sim,0)) rebound(h);
  if (h.parryMs>90) {
    // Deflect only shots which actually touch the hunter. Leaving them in
    // place would let the same gear hit on the first frame of recovery.
    sim.projectiles = sim.projectiles.filter(p => {
      if (p.crew || p.w !== undefined || (p.age ?? 0) < 0) return true;
      if (p.motion && !["orbit","skip","gust","stamp","tide"].includes(p.motion)) return true;
      return !overlapsHero(sim,p);
    });
  }
  const untouchable = h.hurtMs > 0 || h.dashMs > 0;
  if (!untouchable) {
    const hit = sim.projectiles.find(p => (p.age ?? 0) >= 0 && overlapsHero(sim, p));
    const contact = sim.runners.find(r => Math.abs(h.x + 11 - r.x) < 21 && Math.abs(h.y + (ARCADE_HERO.height-h.clearance)/2 - r.y + (r.high ? 7 : 0)) < (r.high ? 33 : 37)-h.clearance/2);
    const rival = struckByRival(sim);
    if (contact || hit || rival || (chase && onStripe(sim))) {
      // Test the optional adventure shield only at a real damage contact.
      // A dash, a catch or an interception keeps the satellite in reserve.
      if (!chase && guard?.absorb(sim)) {
        if (hit && hit.w === undefined) sim.projectiles.splice(sim.projectiles.indexOf(hit), 1);
        return;
      }
      // The shot itself is consumed below. Retain its contact point so
      // the player can see what struck them even on the final frame.
      const x = h.x + ARCADE_HERO.width/2;
      const feet = h.y + ARCADE_HERO.height;
      const clip = (v:number, lo:number, hi:number) => Math.min(hi,Math.max(lo,v));
      sim.injury = {
        at:sim.t,
        x:hit?.w ? clip(x,hit.x,hit.x+hit.w) : hit?.x ?? contact?.x ?? x,
        y:hit?.h ? clip(feet-16,hit.y,hit.y+hit.h) : hit?.y ?? contact?.y ??
          (rival ? feet-(sim.crossing?.high ? 56 : 24) : feet-8),
        token:hit && !hit.w && !hit.crew && (!hit.motion || ["stamp","skip","gust","orbit","tide"].includes(hit.motion))
          ? hit.pink ? 9 : routeFor(sim.boss.bounty).frame : undefined,
      };
      if (hit?.crew) sim.injury.crew = flight(routeFor(sim.boss.bounty).frame,hit.age!).frame;
      // Freeze the actual drawing under a high hit. A switch to the
      // hurt drawing here would move a running head out from the flash.
      if (hit && !hit.w && hit.y<h.y) sim.injury.visor = hunterFrame(sim,h.fireCooldown>0);
      if (contact) {
        knockOut(sim,contact,false);
        sim.runners.splice(sim.runners.indexOf(contact), 1);
      }
      if (hit && hit.w === undefined) sim.projectiles.splice(sim.projectiles.indexOf(hit), 1);
      h.guardMs = h.parryMs = h.duckMs = h.previousDuck = h.withdrawMs = 0;
      h.contact = undefined;
      h.recoilMs = RECOIL_MS;
      h.released = undefined;
      h.clearance = h.spinSpeed = h.brakeMs = h.liftDrift = 0;
      const side = hit && sim.injury.visor && Math.abs(hit.vx)<20
        ? x-hit.x : hit?.vx ?? -1;
      h.vx = side>0 ? 100 : -100;
      h.vy = launchVelocity(h.y, 168);
      h.variableJump = false;
      h.hp -= 1;
      sim.stats.hitsTaken++;
      h.queuedDash = 0;
      h.hurtMs = ARCADE_HERO.hurtMs;
      sim.hitStopMs = 70;
      sim.shakeMs = 220;
      sim.events.push("hurt");
      if (h.hp <= 0) {
        sim.over = "lost";
        sim.line = null;
        sim.cue = null;
        sim.events.push("lost");
      }
    }
  }
}

function duel(sim: Sim, dt: number) {
  // Do not teleport a rival onto the vehicle in mid-leap. Shots and cards
  // still land throughout the return. Board as soon as both feet settle.
  if (sim.crossing) return;
  const fraction = sim.bossHp / sim.bossMaxHp;
  const reached = sim.boss.phases.filter((p) => fraction <= p.at).length;
  if (reached > sim.phase) {
    if (sim.phase===1 && reached===2) {
      // Finish a real counter before replacing the actor with the rider.
      // For a signature jump caught in flight, take the short falling
      // recovery. Never continue a volley past the phase boundary.
      sim.projectiles = [];
      sim.cue = null;
      if (sim.staggerMs) return;
      const b = sim.arena.boss;
      if (b.y+b.h < sim.arena.ground-.01) {
        counter(sim);
        sim.attack = { index:0, state:"rest", ms:900, fired:0, nextMs:0 };
        sim.throwMs = 0;
        return;
      }
      sim.boardingMs = boardingMs;
    }
    sim.returnPass = undefined;
    sim.phase = reached;
    if (reached === 3) sim.suspension.v = 185;
    else boardVehicle(sim);
    sim.projectiles = [];
    sim.throwMs = 0;
    sim.attack = { index: 0, state: "rest", ms: 900, fired: 0, nextMs: 0 };
    sim.cue = null;
    sim.line = { text: sim.boss.phases[reached - 1].line, ms: 1800 };
    sim.shakeMs = 300;
    sim.events.push("phase");
  }
  const attacks = sim.boss.phases[sim.phase - 1].attacks;
  const at = sim.attack;
  const attack = attacks[at.index % attacks.length];
  // One audible weight shift per volley. Wait until the elbow draws
  // back or the thrower sets the front foot. Interrupting cancels the cue.
  if (sim.phase < 3 && at.state === "telegraph" &&
      (attack.kind === "aimed" || attack.kind === "wave")) {
    const plant = attack.telegraphMs * (1-plantTime(sim,attack.kind));
    if (at.ms > plant && at.ms - dt <= plant) sim.events.push("plant");
  }
  if (sim.phase < 3 && at.state === "telegraph") {
    const draw = attack.kind === "skip" ? .42 : attack.kind === "stamp" ? .422
      : attack.kind === "gust" ? .408 : attack.kind === "orbit" ? .471
      : attack.kind === "tide" ? .407 : 0;
    const start = attack.telegraphMs * draw;
    if (draw && at.ms > start && at.ms-dt <= start) sim.events.push("gather");
  }
  at.ms -= dt;
  if (at.state === "rest" && at.ms <= 0) {
    at.state = "telegraph";
    at.ms = attack.telegraphMs;
    sim.cue = attack.cue;
    if (sim.phase === 3) sim.events.push("windup");
  } else if (at.state === "telegraph" && at.ms <= 0) {
    at.state = "attack";
    at.fired = 0;
    at.nextMs = 0;
    if (!("count" in attack)) {
      cross(sim, attack.kind === "swoop", speedOf(sim,attack.speed));
    } else if (attack.kind === "spread") {
      spawn(sim, attack, 0);
      at.fired = attack.count;
    }
  } else if (at.state === "attack" && "count" in attack) {
    if (attack.kind !== "spread") {
      at.nextMs -= dt;
      while (at.nextMs <= 0 && at.fired < attack.count) {
        spawn(sim, attack, at.fired);
        at.fired++;
        at.nextMs += attack.intervalMs;
      }
    }
    if (at.fired >= attack.count) {
      at.state = "rest";
      at.ms = sim.boss.restMs;
      at.index++;
      sim.cue = null;
    }
  }
}
