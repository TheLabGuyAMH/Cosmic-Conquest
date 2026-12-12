import { advanceRoute, shootCrew, type Runner } from "./pursuit";
import { REEL_MS, ARCADE_EASY, ARCADE_HERO, ARCADE_STEP_MS, arcadeBossHp, type ArcadeAttack, type ArcadeBoss, type ArcadeMode, type ArcadeReport } from "@shared/arcade";

// The fight itself, with no drawing and no browser: one fixed step at a time, so the same
// inputs always play out the same way and the screen's frame rate never changes the
// speed. The Phaser scene draws whatever this says.

export interface ArcadeInput {
  left: boolean;
  right: boolean;
  fire: boolean;
  // Presses since the last step (a tap between frames still counts)
  jump: boolean;
  dash: boolean;
  special: boolean;
}

export interface Arena {
  width: number;
  height: number;
  ground: number;
  // The boss stands in this box, at the right
  boss: { x: number; y: number; w: number; h: number };
}

export function arenaFor(wide: boolean): Arena {
  const width = wide ? 640 : 360;
  const height = wide ? 360 : 420;
  const ground = height - (wide ? 55 : 76);
  return { width, height, ground, boss: { x: width - (wide ? 158 : 125), y: ground - 94, w: 82, h: 94 } };
}

type Projectile = {
  x: number; y: number; px: number; py: number;
  vx: number; vy: number;
  // A round shot has a radius; a wave along the ground is a box
  r: number;
  w?: number; h?: number;
  pink: boolean;
  motion?: ArcadeAttack["kind"];
  age?: number;
  base?: number;
};
type Shot = { x: number; y: number; px: number; vy: number; damage: number; big: boolean };

export interface Sim {
  t: number;
  // Two pursuit locations, then the human duel. Reels freeze the action clock.
  act: number;
  travelMs: number;
  beat: number;
  reel: number;
  runners: Runner[];
  ledges: { x: number; y: number; w: number }[];
  bursts: { x: number; y: number; ms: number }[];
  throwMs: number;
  staggerMs: number;
  arena: Arena;
  mode: ArcadeMode;
  boss: ArcadeBoss;
  rng: () => number;
  hero: {
    x: number; y: number; px: number; py: number;
    vy: number;
    grounded: boolean;
    facing: 1 | -1;
    dashMs: number; dashCooldown: number; dashDir: 1 | -1;
    hurtMs: number;
    fireCooldown: number;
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
  shakeMs: number;
  over: "won" | "lost" | null;
  // Things the screen may want to sound or flash, cleared each step
  events: ("pop" | "throw" | "jump" | "dash" | "scene" | "duel" | "shot" | "hit" | "hurt" | "parry" | "special" | "phase" | "won" | "lost")[];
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
    t: 0, act: 0, travelMs: 0, beat: 0, reel: REEL_MS[0], runners: [], ledges: [], bursts: [], throwMs: 0, staggerMs: 0,
    arena,
    mode,
    boss,
    rng: seeded(seed),
    hero: { x, y, px: x, py: y, vy: 0, grounded: true, facing: 1, dashMs: 0, dashCooldown: 0, dashDir: 1, hurtMs: 0, fireCooldown: 0, hp: ARCADE_HERO.hp },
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

// Where the boss's shots come from: the outstretched hand.
const muzzle = (a: Arena) => ({ x: a.boss.x, y: a.boss.y + (a.width > 400 ? 1 : 25) });
const heroCentre = (sim: Sim) => ({ x: sim.hero.x + ARCADE_HERO.width / 2, y: sim.hero.y + ARCADE_HERO.height / 2 });

function spawn(sim: Sim, attack: ArcadeAttack, n: number): void {
  const a = sim.arena;
  const speed = speedOf(sim, attack.speed);
  const pink = attack.pink ? (n + 1) % attack.pink === 0 : false;
  const from = muzzle(a);
  sim.throwMs = 380;
  sim.events.push("throw");
  const to = heroCentre(sim);
  const toward = Math.atan2(to.y - from.y, to.x - from.x);
  const shot = (x: number, y: number, angle: number, r = 7): Projectile =>
    ({ x, y, px: x, py: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r, pink });
  // The signature throw carries a slow fan. Its upper lane is aimed just
  // above the hunter, leaving a path low while the faster throw crosses.
  // A card interrupt during the wind-up stops both parts. Easy keeps them separate.
  if (n === 0 && sim.mode === "normal" &&
      ["skip", "stamp", "gust", "orbit", "tide"].includes(attack.kind)) {
    const distance = from.x - to.x;
    const count = sim.phase + 2;
    const v = a.width > 400 ? 132 : 106;
    for (let i = 0; i < count; i++) {
      const lane = a.ground - 64 - i * 43;
      const angle = Math.atan2(lane - from.y, -Math.max(145, distance));
      sim.projectiles.push({ ...shot(from.x, from.y, angle), vx: v * Math.cos(angle),
        vy: v * Math.sin(angle), pink: i === 0 });
    }
  }
  if (attack.kind === "spread") {
    const arc = (attack.arc * Math.PI) / 180;
    for (let i = 0; i < attack.count; i++) {
      const angle = attack.count === 1 ? toward : toward - arc / 2 + (arc * i) / (attack.count - 1);
      const p = shot(from.x, from.y, angle);
      p.pink = attack.pink ? (i + 1) % attack.pink === 0 : false;
      sim.projectiles.push(p);
    }
  } else if (attack.kind === "aimed") {
    sim.projectiles.push(shot(from.x, from.y, toward));
  } else if (attack.kind === "rain") {
    const x = 16 + sim.rng() * (a.boss.x - 40);
    sim.projectiles.push({ ...shot(x, -10, Math.PI / 2, 8), vx: 0, vy: speed });
  } else if (attack.kind === "stamp" || attack.kind === "tide") {
    // Lock the column at release. The warning hangs at its edge for half a second.
    const rising = attack.kind === "tide";
    const p = shot(to.x, rising ? a.ground - 2 : 74, rising ? -Math.PI/2 : Math.PI/2, 10);
    sim.projectiles.push({ ...p, motion: attack.kind, age: -560 });
  } else if (attack.kind === "orbit" || attack.kind === "skip" || attack.kind === "gust") {
    const p = shot(from.x, from.y, Math.PI, 10);
    sim.projectiles.push({ ...p, motion: attack.kind, age: 0, base: n });
  } else if (attack.kind === "wave") {
    const h = attack.height;
    sim.projectiles.push({ x: a.boss.x - 10, y: a.ground - h, px: a.boss.x - 10, py: a.ground - h, vx: -speed, vy: 0, r: 0, w: 18, h, pink });
  }
}

function overlapsHero(sim: Sim, p: Projectile, reach = 0): boolean {
  const h = sim.hero;
  // The hero's box is a little smaller than drawn, so a near miss looks like a miss
  const hx = h.x + 3, hy = h.y + 3, hw = ARCADE_HERO.width - 6, hh = ARCADE_HERO.height - 4;
  if (p.w !== undefined && p.h !== undefined) {
    return p.x - reach < hx + hw && p.x + p.w + reach > hx && p.y - reach < hy + hh && p.y + p.h + reach > hy;
  }
  const cx = Math.max(hx, Math.min(p.x, hx + hw));
  const cy = Math.max(hy, Math.min(p.y, hy + hh));
  return (p.x - cx) ** 2 + (p.y - cy) ** 2 < (p.r + reach) ** 2;
}

function addCard(sim: Sim) {
  sim.meter = Math.min(ARCADE_HERO.meterMax, sim.meter + 1);
}

// One fixed step of the fight. Presses in `input` are used and should be cleared after.
export function step(sim: Sim, input: ArcadeInput): void {
  sim.events = [];
  if (sim.over) return;
  const dt = ARCADE_STEP_MS;
  const s = dt / 1000;
  sim.t += dt;
  if (sim.reel > 0) {
    sim.reel = Math.max(0, sim.reel - dt);
    if (!sim.reel && sim.act === 2) sim.line = { text: sim.boss.phases[0].line, ms: 1700 };
    return;
  }
  if (sim.hitStopMs > 0) {
    sim.hitStopMs -= dt;
    return;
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
  sim.bursts = sim.bursts.filter(b => (b.ms -= dt) > 0);
  const chase = sim.act < 2;
  if (chase) {
    advanceRoute(sim, dt);
    if (sim.reel) return;
  } else {
    // Close the distance as the bout heats up. Telegraphs plant the opponent's feet.
    const b = a.boss;
    const stride = (1 + Math.sin(sim.t / 550)) / 2;
    if (sim.attack.state === "rest") {
      const wide = a.width > 400;
      const target = a.width - (wide ? 158 : 125) - (wide ? 78 : 32) * stride;
      b.x += Math.max(-2.1, Math.min(2.1, target - b.x));
    }
    // On the second bell, board the machine. On the third it surges between
    // high and low lines, with the same physical hand and aim point as before.
    const lift = sim.phase === 1 ? 0 : sim.phase === 2 ? 84 : 64 + 23 * (1 + Math.sin(sim.t / 440));
    const targetY = a.ground - b.h - lift - (sim.attack.state === "telegraph" ? 6 : 0);
    b.y += Math.max(-4, Math.min(4, targetY - b.y));
    if (sim.phase > 1) {
      const span = a.width - 216;
      sim.ledges = [{ x: 18 + span * (.43 + .37 * Math.sin(sim.t / 970)), y: a.ground-73, w: 72 }];
      if (sim.phase === 3) sim.ledges.push({ x: 9 + span * (.46 - .43 * Math.sin(sim.t / 970)), y: a.ground - 146, w: 74 });
    }
  }
  h.px = h.x;
  h.py = h.y;

  // --- The hero: run, jump, dash ---------------------------------------------
  h.hurtMs = Math.max(0, h.hurtMs - dt);
  h.dashCooldown = Math.max(0, h.dashCooldown - dt);
  const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (move !== 0) h.facing = move > 0 ? 1 : -1;
  if (input.dash && h.dashCooldown <= 0 && h.dashMs <= 0) {
    sim.events.push("dash");
    h.dashMs = ARCADE_HERO.dashMs;
    h.dashCooldown = ARCADE_HERO.dashCooldownMs;
    h.dashDir = move !== 0 ? (move > 0 ? 1 : -1) : h.facing;
  }
  // A jump in the air near a pink shot is a parry: the shot is gone, the hero bounces.
  let parried = false;
  if (input.jump && !h.grounded) {
    const pink = sim.projectiles.find((p) => p.pink && (p.age ?? 0) >= 0 && overlapsHero(sim, p, ARCADE_HERO.parryReach));
    if (pink) {
      sim.projectiles.splice(sim.projectiles.indexOf(pink), 1);
      h.vy = -ARCADE_HERO.jumpVelocity * 0.85;
      sim.stats.parries++;
      addCard(sim);
      sim.events.push("parry");
      parried = true;
    }
  }
  if (input.jump && h.grounded && !parried) {
    sim.events.push("jump");
    h.vy = -ARCADE_HERO.jumpVelocity;
    h.grounded = false;
  }
  if (h.dashMs > 0) {
    h.dashMs -= dt;
    h.x += h.dashDir * ARCADE_HERO.dashSpeed * s;
  } else {
    const wind = sim.projectiles.some(p => p.motion === "gust") ? 48 : 0;
    h.x += (move * ARCADE_HERO.speed - wind) * s;
    h.vy += ARCADE_HERO.gravity * s;
    h.y += h.vy * s;
  }
  h.x = Math.max(22, Math.min((chase ? a.width * 0.76 : a.boss.x - 26) - ARCADE_HERO.width, h.x));
  const lift = sim.ledges.find(l => h.x + 18 > l.x && h.x + 4 < l.x + l.w &&
    h.py + ARCADE_HERO.height <= l.y && h.y + ARCADE_HERO.height >= l.y);
  const floor = lift?.y ?? a.ground;
  h.grounded = h.y >= floor - ARCADE_HERO.height;
  if (h.grounded) {
    h.y = floor - ARCADE_HERO.height;
    h.vy = 0;
  }

  // --- The hero's shots: straight on the route, angled up in a duel ----------------------------------
  h.fireCooldown = Math.max(0, h.fireCooldown - dt);
  // Shots leave the raised hand, then settle into the low lane on a run.
  const muzzleY = h.y - (h.grounded ? (chase ? 10 : 15) : 3);
  const slope = chase ? 0 : (a.boss.y + 28 - muzzleY) / Math.max(35, a.boss.x + 24 - h.x - ARCADE_HERO.width);
  if (input.fire && h.fireCooldown <= 0) {
    sim.shots.push({ x: h.x + ARCADE_HERO.width, y: muzzleY, px: h.x + ARCADE_HERO.width, vy: slope * ARCADE_HERO.shotSpeed, damage: ARCADE_HERO.shotDamage, big: false });
    h.fireCooldown = 1000 / ARCADE_HERO.fireRate;
    sim.events.push("shot");
  }
  if (!chase && input.special && sim.meter >= 1) {
    sim.meter -= 1;
    sim.stats.specials++;
    sim.shots.push({ x: h.x + ARCADE_HERO.width, y: muzzleY, px: h.x + ARCADE_HERO.width, vy: slope * ARCADE_HERO.specialSpeed, damage: ARCADE_HERO.specialDamage, big: true });
    sim.events.push("special");
  }
  for (const shot of sim.shots) {
    shot.px = shot.x;
    shot.y += shot.vy * s;
    if (chase && shot.y > a.ground - 45) shot.y = Math.min(a.ground - 25, shot.y + 2);
    shot.x += (shot.big ? ARCADE_HERO.specialSpeed : ARCADE_HERO.shotSpeed) * s;
  }
  sim.shots = sim.shots.filter((shot) => {
    if (chase) return shot.x < a.width + 8 && !shootCrew(sim, shot.x, shot.y);
    if (shot.x < a.boss.x + 20) {
      // Follow the moving target without changing the shot's horizontal speed.
      shot.vy = (a.boss.y + 28 - shot.y) * (shot.big ? ARCADE_HERO.specialSpeed : ARCADE_HERO.shotSpeed) /
        Math.max(10, a.boss.x + 20 - shot.x);
      return true;
    }
    if (shot.big && sim.attack.state === "telegraph") {
      sim.staggerMs = 650;
      sim.attack = { index: sim.attack.index + 1, state: "rest", ms: 1100, fired: 0, nextMs: 0 };
      sim.cue = null;
      sim.events.push("parry");
    }
    sim.bossHp = Math.max(0, sim.bossHp - shot.damage);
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
    sim.cue = null;
    sim.events.push("won");
    return;
  }

  // --- The boss: phases, then rest, wind-up, attack -----------------------------
  if (!chase) duel(sim, dt);

  // --- The boss's shots ---------------------------------------------------------
  for (const p of sim.projectiles) {
    p.px = p.x;
    p.py = p.y;
    if (p.age !== undefined) p.age += dt;
    const age = (p.age ?? 0) / 1000;
    if (age < 0) continue;
    p.x += p.vx * s;
    p.y += p.vy * s;
    if (p.motion === "skip") {
      p.y = a.ground - 11 - (77 + 22 * (sim.phase - 1)) * Math.abs(Math.sin(age * 4.6 + 0.65));
    } else if (p.motion === "gust") {
      p.y = a.ground - 30 - 18 * Math.cos(age * 6 + (p.base ?? 0));
    } else if (p.motion === "orbit") {
      const angle = age * 5 + (p.base ?? 0) * Math.PI;
      p.x += Math.cos(angle) * 128 * s;
      p.y = a.ground - 56 + 43 * Math.sin(angle);
    }
  }
  sim.projectiles = sim.projectiles.filter((p) => p.x > -60 && p.x < a.width + 60 && p.y < a.height + 40 && p.y > -80);
  const untouchable = h.hurtMs > 0 || h.dashMs > 0;
  if (!untouchable) {
    const hit = sim.projectiles.find(p => (p.age ?? 0) >= 0 && overlapsHero(sim, p));
    const contact = sim.runners.find(r => Math.abs(h.x + 11 - r.x) < 21 && Math.abs(h.y + 17 - r.y) < 28);
    if (contact || hit) {
      if (contact) sim.runners.splice(sim.runners.indexOf(contact), 1);
      if (hit && hit.w === undefined) sim.projectiles.splice(sim.projectiles.indexOf(hit), 1);
      h.hp -= 1;
      sim.stats.hitsTaken++;
      h.hurtMs = ARCADE_HERO.hurtMs;
      sim.hitStopMs = 70;
      sim.shakeMs = 220;
      sim.events.push("hurt");
      if (h.hp <= 0) {
        sim.over = "lost";
        sim.cue = null;
        sim.events.push("lost");
      }
    }
  }
}

function duel(sim: Sim, dt: number) {
  const fraction = sim.bossHp / sim.bossMaxHp;
  const reached = sim.boss.phases.filter((p) => fraction <= p.at).length;
  if (reached > sim.phase) {
    sim.phase = reached;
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
  at.ms -= dt;
  if (at.state === "rest" && at.ms <= 0) {
    at.state = "telegraph";
    at.ms = attack.telegraphMs;
    sim.cue = attack.cue;
  } else if (at.state === "telegraph" && at.ms <= 0) {
    at.state = "attack";
    at.fired = 0;
    at.nextMs = 0;
    if (attack.kind === "spread") {
      spawn(sim, attack, 0);
      at.fired = attack.count;
    }
  } else if (at.state === "attack") {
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
