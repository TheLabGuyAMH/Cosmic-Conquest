// The arcade: a run-and-gun boss rush against the case villains, separate from the
// mystery game. Only what both the browser's fight and the server's score check need is
// here. Who each boss is (a case's culprit), and how it fights, is server-only
// (server/arcadeBosses.ts), sent to a hunter only once they have closed that case.

export type ArcadeMode = "easy" | "normal";
export const ARCADE_MODES: readonly ArcadeMode[] = ["normal", "easy"];

// The hero. Every hunter fights with the same numbers, so the board is fair: only the
// suit's colour comes from the Outfitters.
export const ARCADE_HERO = {
  hp: 3,
  width: 22,
  height: 34,
  speed: 170, // px per second
  jumpVelocity: 470,
  gravity: 1400,
  dashSpeed: 430,
  dashMs: 170,
  dashCooldownMs: 450,
  // Blinking and untouchable after a hit
  hurtMs: 1000,
  fireRate: 8, // shots per second
  shotSpeed: 560,
  shotDamage: 1,
  // A special shot costs one card; cards come from parries and from shots that land.
  specialDamage: 10,
  specialSpeed: 470,
  meterMax: 5,
  hitsPerCard: 30,
  // How close a pink shot must be for a jump to parry it
  parryReach: 10,
} as const;

// Easy mode: a weaker boss with slower shots, for half the score.
export const ARCADE_EASY = { bossHp: 0.7, bulletSpeed: 0.85, score: 0.5 } as const;

// The simulation runs at a fixed 60 steps a second whatever the screen's frame rate.
export const ARCADE_STEP_MS = 1000 / 60;

// One of a boss's attacks. Every attack is announced (`cue`, a wind-up of `telegraphMs`)
// before anything flies. `pink`: every nth projectile is pink and can be parried.
export type ArcadeAttack = { cue: string; telegraphMs: number; speed: number; pink?: number } & (
  // A fan of shots from the boss toward the hero
  | { kind: "spread"; count: number; arc: number }
  // Shots one after another, each aimed where the hero is
  | { kind: "aimed"; count: number; intervalMs: number }
  // Drops from the sky over the hero's side of the arena
  | { kind: "rain"; count: number; intervalMs: number }
  // Waves along the ground, to be jumped
  | { kind: "wave"; count: number; intervalMs: number; height: number }
);

// A phase starts when the boss's health falls to `at` (a fraction of full); the first is at 1.
export interface ArcadePhase {
  at: number;
  line: string;
  attacks: ArcadeAttack[];
}

// A boss as the browser gets it, once its case is closed.
export interface ArcadeBoss {
  bounty: string;
  name: string;
  taunt: string;
  // The arena's backdrop: the case's showdown street
  scene: string;
  // Ink for the stand-in shapes until the drawn art arrives
  color: string;
  trim: string;
  hp: number; // on normal
  restMs: number;
  phases: ArcadePhase[];
}

// What the browser reports at the end of a fight. The server measures the time itself
// and works out the score.
export interface ArcadeReport {
  defeated: boolean;
  hitsTaken: number;
  parries: number;
  shotsHit: number;
  specials: number;
  // The phase reached, from 1
  phase: number;
}

export interface ArcadeRunStart {
  id: number;
  seed: number;
}

export interface ArcadeResult {
  score: number;
  best: number;
  newBest: boolean;
  defeated: boolean;
}

// The boss list: every contract's villain, locked until that case is closed.
export interface ArcadeBossSummary {
  bounty: string;
  unlocked: boolean;
  // Only once unlocked: the boss's name, and this hunter's best score if they have one.
  name?: string;
  best?: number;
}

export interface ArcadeBoardEntry {
  callsign: string;
  score: number;
  defeated: boolean;
  starred: boolean;
}

// Easy mode's boss, and how many shots it takes to bring down on either mode.
export function arcadeBossHp(boss: Pick<ArcadeBoss, "hp">, mode: ArcadeMode): number {
  return mode === "easy" ? Math.round(boss.hp * ARCADE_EASY.bossHp) : boss.hp;
}
