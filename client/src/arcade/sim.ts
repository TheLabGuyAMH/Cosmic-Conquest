import { ARCADE_EASY, ARCADE_HERO, ARCADE_STEP_MS, arcadeBossHp, type ArcadeAttack, type ArcadeBoss, type ArcadeMode, type ArcadeReport } from "@shared/arcade";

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
  const ground = height - 40;
  return { width, height, ground, boss: { x: width - 112, y: 70, w: 92, h: ground - 70 } };
}

type Projectile = {
  x: number; y: number; px: number; py: number;
  vx: number; vy: number;
  // A round shot has a radius; a wave along the ground is a box
  r: number;
  w?: number; h?: number;
  pink: boolean;
};
type Shot = { x: number; y: number; px: number; damage: number; big: boolean };

export interface Sim {
  t: number;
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
  stats: { hitsTaken: number; parries: number; shotsHit: number; specials: number };
  // A short freeze and a shake when the hero is hit
  hitStopMs: number;
  shakeMs: number;
  over: "won" | "lost" | null;
  // Things the screen may want to sound or flash, cleared each step
  events: ("shot" | "hit" | "hurt" | "parry" | "special" | "phase" | "won" | "lost")[];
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
    t: 0,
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
    line: { text: boss.phases[0].line, ms: 1800 },
    projectiles: [],
    shots: [],
    meter: 0,
    hitsTowardCard: 0,
    stats: { hitsTaken: 0, parries: 0, shotsHit: 0, specials: 0 },
    hitStopMs: 0,
    shakeMs: 0,
    over: null,
    events: [],
  };
}

export function reportOf(sim: Sim): ArcadeReport {
  return { defeated: sim.over === "won", ...sim.stats, phase: sim.phase };
}

const speedOf = (sim: Sim, speed: number) => (sim.mode === "easy" ? speed * ARCADE_EASY.bulletSpeed : speed);

// Where the boss's shots come from: its mouth, low on its left side.
const muzzle = (a: Arena) => ({ x: a.boss.x - 6, y: a.ground - 150 });
const heroCentre = (sim: Sim) => ({ x: sim.hero.x + ARCADE_HERO.width / 2, y: sim.hero.y + ARCADE_HERO.height / 2 });

function spawn(sim: Sim, attack: ArcadeAttack, n: number): void {
  const a = sim.arena;
  const speed = speedOf(sim, attack.speed);
  const pink = attack.pink ? (n + 1) % attack.pink === 0 : false;
  const from = muzzle(a);
  const to = heroCentre(sim);
  const toward = Math.atan2(to.y - from.y, to.x - from.x);
  const shot = (x: number, y: number, angle: number, r = 7): Projectile =>
    ({ x, y, px: x, py: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r, pink });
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
  } else {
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
  h.px = h.x;
  h.py = h.y;

  // --- The hero: run, jump, dash ---------------------------------------------
  h.hurtMs = Math.max(0, h.hurtMs - dt);
  h.dashCooldown = Math.max(0, h.dashCooldown - dt);
  const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (move !== 0) h.facing = move > 0 ? 1 : -1;
  if (input.dash && h.dashCooldown <= 0 && h.dashMs <= 0) {
    h.dashMs = ARCADE_HERO.dashMs;
    h.dashCooldown = ARCADE_HERO.dashCooldownMs;
    h.dashDir = move !== 0 ? (move > 0 ? 1 : -1) : h.facing;
  }
  // A jump in the air near a pink shot is a parry: the shot is gone, the hero bounces.
  let parried = false;
  if (input.jump && !h.grounded) {
    const pink = sim.projectiles.find((p) => p.pink && overlapsHero(sim, p, ARCADE_HERO.parryReach));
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
    h.vy = -ARCADE_HERO.jumpVelocity;
    h.grounded = false;
  }
  if (h.dashMs > 0) {
    h.dashMs -= dt;
    h.x += h.dashDir * ARCADE_HERO.dashSpeed * s;
  } else {
    h.x += move * ARCADE_HERO.speed * s;
    h.vy += ARCADE_HERO.gravity * s;
    h.y += h.vy * s;
  }
  h.x = Math.max(4, Math.min(a.boss.x - ARCADE_HERO.width - 6, h.x));
  if (h.y >= a.ground - ARCADE_HERO.height) {
    h.y = a.ground - ARCADE_HERO.height;
    h.vy = 0;
    h.grounded = true;
  }

  // --- The hero's shots: always toward the boss ----------------------------------
  h.fireCooldown = Math.max(0, h.fireCooldown - dt);
  const muzzleY = h.y + ARCADE_HERO.height * 0.4;
  if (input.fire && h.fireCooldown <= 0) {
    sim.shots.push({ x: h.x + ARCADE_HERO.width, y: muzzleY, px: h.x + ARCADE_HERO.width, damage: ARCADE_HERO.shotDamage, big: false });
    h.fireCooldown = 1000 / ARCADE_HERO.fireRate;
    sim.events.push("shot");
  }
  if (input.special && sim.meter >= 1) {
    sim.meter -= 1;
    sim.stats.specials++;
    sim.shots.push({ x: h.x + ARCADE_HERO.width, y: muzzleY, px: h.x + ARCADE_HERO.width, damage: ARCADE_HERO.specialDamage, big: true });
    sim.events.push("special");
  }
  for (const shot of sim.shots) {
    shot.px = shot.x;
    shot.x += (shot.big ? ARCADE_HERO.specialSpeed : ARCADE_HERO.shotSpeed) * s;
  }
  sim.shots = sim.shots.filter((shot) => {
    if (shot.x < a.boss.x + 10) return true;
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
  if (sim.bossHp <= 0) {
    sim.over = "won";
    sim.cue = null;
    sim.events.push("won");
    return;
  }

  // --- The boss: phases, then rest, wind-up, attack -----------------------------
  const fraction = sim.bossHp / sim.bossMaxHp;
  const reached = sim.boss.phases.filter((p) => fraction <= p.at).length;
  if (reached > sim.phase) {
    sim.phase = reached;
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

  // --- The boss's shots ---------------------------------------------------------
  for (const p of sim.projectiles) {
    p.px = p.x;
    p.py = p.y;
    p.x += p.vx * s;
    p.y += p.vy * s;
  }
  sim.projectiles = sim.projectiles.filter((p) => p.x > -60 && p.x < a.width + 60 && p.y < a.height + 40 && p.y > -80);
  const untouchable = h.hurtMs > 0 || h.dashMs > 0;
  if (!untouchable) {
    const hit = sim.projectiles.find((p) => overlapsHero(sim, p));
    if (hit) {
      if (hit.w === undefined) sim.projectiles.splice(sim.projectiles.indexOf(hit), 1);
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
