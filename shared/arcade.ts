// The arcade: a run-and-gun tour against the case villains, separate from the
// mystery game. Only what both the browser's fight and the server's score check need is
// here. Who each boss is (a case's culprit), and how it fights, is server-only
// (server/arcadeBosses.ts), sent to a hunter only once they have closed that case.

export type ArcadeMode = "easy" | "normal";
export const ARCADE_MODES: readonly ArcadeMode[] = ["normal", "easy"];

// Route times exclude the short illustrated interludes. One pass through both
// locations precedes the duel. Route hits never count as damage to the boss.
export const ROUTES = {
  "heart-of-luna": { title: "Midnight Malt", crew: "Skate Shakes", flyers: "Banana Splits", frame: 0, ms: 10000,
    beats: ["The Expo gates flew open. Out rolled the first wave of runaway malts.", "The trail of spilled malt led straight to the diner. The grill was still hot."],
    waves: ["g gg gG hg gg", "gg H ggh ggGg"] },
  "red-sands": { title: "Return to Sender", crew: "Parcel Punks", flyers: "Air Mail", frame: 1, ms: 11000,
    beats: ["The first parcel arrived in Ares Valley on foot. Then came the rest.", "The hunter held one box to his ear. Every parcel on the platform ticked in time."],
    waves: ["g gH ggg gghg", "gg gG hhgg Ggh"] },
  "venus-fog": { title: "Room Disservice", crew: "Hell's Bells", flyers: "Porters", frame: 2, ms: 11500,
    beats: ["The lounge was empty when the bell rang. Who’d called for service?", "A single orchid opened. Out flew the entire bell staff."],
    waves: ["h ghg hG hghg", "hhg gH ghg Hgh"] },
  "saturn-orrery": { title: "The 12:01 to Titan", crew: "Tick Hoppers", flyers: "Cuckoos", frame: 3, ms: 12000,
    beats: ["At one minute past midnight, the clock grew legs and made a break for it.", "The hunter followed the ticking to the dining car. So much for the good china."],
    waves: ["gH hgg Ggg hgg", "hgg Hggg hG ghg"] },
  "neptune-deep": { title: "Deep Trouble", crew: "Puff Patrol", flyers: "Ray Riders", frame: 4, ms: 13000,
    beats: ["The dockmaster promised a quiet launch. Then the water sprouted fins.", "One little tap on the promenade glass, and the ocean began to drip in."],
    waves: ["hgg Gh ghH hggg", "hGg hhG ggg Hghg"] },
} as const;

export const REEL_MS = [4750, 5200, 5200] as const;
export const routeFor = (id: string) => ROUTES[id as keyof typeof ROUTES];
export const routeCount = (id: string) => routeFor(id).waves.join("").replaceAll(" ", "").length;

// The hero. Every hunter fights with the same numbers, so the board is fair: only the
// suit's colour comes from the Outfitters.
export const ARCADE_HERO = {
  hp: 3,
  width: 22,
  height: 46,
  speed: 202, // px per second
  jumpVelocity: 605,
  gravity: 1580,
  dashSpeed: 475,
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
  // The unmounted rival crosses in person. Speed is for the wide stage.
  | { kind: "slide" | "swoop" }
  // The cockpit changes the arena for a few seconds in the final round.
  | { kind: "broil" | "express" | "searchlight" | "rewind" | "flood"; count: number; intervalMs: number }
  // The second and third rounds borrow the machinery of that case.
  | { kind: "griddle" | "chute" | "return" | "pendulum" | "blowhole"; count: number; intervalMs: number }
  // The five signature moves use different motion after release.
  | { kind: "skip" | "stamp" | "gust" | "orbit" | "tide"; count: number; intervalMs: number }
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
  challenge: string;
  call: string;
  wrap: string;
  // Ink on the stage and its marquee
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
  cleared: number;
  act: number;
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
