import type { ArcadeBoss } from "../shared/arcade.js";

// The arcade's bosses: each contract's culprit, as first played. Server-only, like the
// villains' showdown art: a boss's name and lines say who did it, so a hunter gets a boss
// only after closing its case (`/api/arcade/boss/:bounty`). The par time, beaten for a
// time bonus, is server-only too.
//
// Each boss fights in three phases, at full health, two thirds and one third, and each
// attack is announced before it lands. Later bosses are tougher.
export const ARCADE_BOSSES: Record<string, ArcadeBoss & { parMs: number }> = {
  "heart-of-luna": {
    bounty: "heart-of-luna",
    scene: "./game/showdown-street.webp",
    name: "\"Cookie\" Carmichael",
    taunt: "Cookie slaps his spatula blaster on the counter. \"Kitchen's open, hunter. You want it well done?\"",
    color: "#f2ede0",
    trim: "#c8372d",
    hp: 480,
    restMs: 900,
    parMs: 95_000,
    phases: [
      {
        at: 1,
        line: "Order up, hunter!",
        attacks: [
          { kind: "spread", cue: "Order up!", telegraphMs: 650, count: 3, arc: 24, speed: 190 },
          { kind: "wave", cue: "Grease fire!", telegraphMs: 750, count: 1, intervalMs: 0, height: 24, speed: 210 },
          { kind: "aimed", cue: "Malt cherries!", telegraphMs: 550, count: 3, intervalMs: 450, speed: 220, pink: 3 },
        ],
      },
      {
        at: 0.66,
        line: "You're cutting into my lunch rush!",
        attacks: [
          { kind: "spread", cue: "Order up!", telegraphMs: 600, count: 5, arc: 40, speed: 205, pink: 5 },
          { kind: "rain", cue: "Burger rain!", telegraphMs: 700, count: 6, intervalMs: 260, speed: 210 },
          { kind: "wave", cue: "Grease fire!", telegraphMs: 650, count: 2, intervalMs: 900, height: 26, speed: 230 },
        ],
      },
      {
        at: 0.33,
        line: "Twenty years! Twenty years I fed this colony!",
        attacks: [
          { kind: "aimed", cue: "Malt cherries!", telegraphMs: 500, count: 5, intervalMs: 330, speed: 250, pink: 2 },
          { kind: "rain", cue: "Burger rain!", telegraphMs: 600, count: 9, intervalMs: 200, speed: 235, pink: 4 },
          { kind: "spread", cue: "Order up!", telegraphMs: 550, count: 7, arc: 60, speed: 215, pink: 7 },
          { kind: "wave", cue: "Grease fire!", telegraphMs: 550, count: 3, intervalMs: 700, height: 28, speed: 250 },
        ],
      },
    ],
  },
  "red-sands": {
    bounty: "red-sands",
    scene: "./game/showdown-street-mars.webp",
    name: "Rigby Quill",
    taunt: "Quill cracks his knuckles over his stamp-blaster. \"Your complaint has been received, hunter. And denied.\"",
    color: "#d9c9a3",
    trim: "#7a4a2a",
    hp: 560,
    restMs: 850,
    parMs: 105_000,
    phases: [
      {
        at: 1,
        line: "Everything was properly filed!",
        attacks: [
          { kind: "aimed", cue: "Stamped!", telegraphMs: 600, count: 4, intervalMs: 380, speed: 230, pink: 4 },
          { kind: "rain", cue: "Paperwork!", telegraphMs: 700, count: 6, intervalMs: 280, speed: 200 },
          { kind: "wave", cue: "Freight dolly!", telegraphMs: 750, count: 1, intervalMs: 0, height: 30, speed: 230 },
        ],
      },
      {
        at: 0.66,
        line: "In triplicate, hunter! In triplicate!",
        attacks: [
          { kind: "spread", cue: "Rubber stamps!", telegraphMs: 600, count: 5, arc: 44, speed: 215, pink: 5 },
          { kind: "wave", cue: "Freight dolly!", telegraphMs: 650, count: 2, intervalMs: 800, height: 30, speed: 250 },
          { kind: "aimed", cue: "Stamped!", telegraphMs: 550, count: 5, intervalMs: 320, speed: 250, pink: 3 },
        ],
      },
      {
        at: 0.33,
        line: "The system is never wrong!",
        attacks: [
          { kind: "rain", cue: "Paperwork!", telegraphMs: 550, count: 10, intervalMs: 180, speed: 240, pink: 5 },
          { kind: "spread", cue: "Rubber stamps!", telegraphMs: 550, count: 7, arc: 64, speed: 225, pink: 4 },
          { kind: "wave", cue: "Freight dolly!", telegraphMs: 550, count: 3, intervalMs: 650, height: 32, speed: 270 },
        ],
      },
    ],
  },
  "venus-fog": {
    bounty: "venus-fog",
    scene: "./game/showdown-deck-venus.webp",
    name: "Captain Teddy Vance",
    taunt: "Vance swirls his fog-grey cape. \"Nobody catches the Fog Phantom, hunter. Not even in an arcade.\"",
    color: "#e7e2d4",
    trim: "#3f5a7a",
    hp: 640,
    restMs: 800,
    parMs: 115_000,
    phases: [
      {
        at: 1,
        line: "Smile for the society pages!",
        attacks: [
          { kind: "aimed", cue: "Flashbulbs!", telegraphMs: 600, count: 4, intervalMs: 360, speed: 240, pink: 4 },
          { kind: "rain", cue: "Fog bank!", telegraphMs: 700, count: 7, intervalMs: 260, speed: 180 },
          { kind: "wave", cue: "Gondola swoop!", telegraphMs: 700, count: 1, intervalMs: 0, height: 28, speed: 250 },
        ],
      },
      {
        at: 0.66,
        line: "The fog rolls in, sweetheart.",
        attacks: [
          { kind: "rain", cue: "Fog bank!", telegraphMs: 600, count: 10, intervalMs: 200, speed: 195, pink: 5 },
          { kind: "spread", cue: "Cape flourish!", telegraphMs: 600, count: 5, arc: 46, speed: 225, pink: 5 },
          { kind: "wave", cue: "Gondola swoop!", telegraphMs: 650, count: 2, intervalMs: 750, height: 30, speed: 265 },
        ],
      },
      {
        at: 0.33,
        line: "Nobody catches the Fog Phantom!",
        attacks: [
          { kind: "aimed", cue: "Flashbulbs!", telegraphMs: 500, count: 6, intervalMs: 300, speed: 265, pink: 3 },
          { kind: "spread", cue: "Cape flourish!", telegraphMs: 550, count: 7, arc: 70, speed: 230, pink: 7 },
          { kind: "rain", cue: "Fog bank!", telegraphMs: 550, count: 12, intervalMs: 170, speed: 215, pink: 4 },
          { kind: "wave", cue: "Gondola swoop!", telegraphMs: 550, count: 3, intervalMs: 620, height: 32, speed: 280 },
        ],
      },
    ],
  },
  "saturn-orrery": {
    bounty: "saturn-orrery",
    scene: "./game/showdown-platform-saturn.webp",
    name: "Professor Orson Tuttle",
    taunt: "Tuttle levels his brass spyglass-pistol. \"A lecture, hunter. On orbital mechanics. Take notes.\"",
    color: "#e9dcc0",
    trim: "#8a6a2a",
    hp: 720,
    restMs: 760,
    parMs: 125_000,
    phases: [
      {
        at: 1,
        line: "Observe, hunter. Observe!",
        attacks: [
          { kind: "spread", cue: "Ring storm!", telegraphMs: 650, count: 5, arc: 50, speed: 205, pink: 5 },
          { kind: "aimed", cue: "Little planets!", telegraphMs: 600, count: 4, intervalMs: 380, speed: 240, pink: 2 },
          { kind: "wave", cue: "Gear wheel!", telegraphMs: 700, count: 1, intervalMs: 0, height: 30, speed: 240 },
        ],
      },
      {
        at: 0.66,
        line: "Thirty years I tended Aurora's machines!",
        attacks: [
          { kind: "rain", cue: "Meteor shower!", telegraphMs: 600, count: 10, intervalMs: 200, speed: 215, pink: 5 },
          { kind: "spread", cue: "Ring storm!", telegraphMs: 600, count: 7, arc: 70, speed: 220, pink: 7 },
          { kind: "wave", cue: "Gear wheel!", telegraphMs: 600, count: 2, intervalMs: 700, height: 32, speed: 265 },
        ],
      },
      {
        at: 0.33,
        line: "Class dismissed!",
        attacks: [
          { kind: "aimed", cue: "Little planets!", telegraphMs: 500, count: 7, intervalMs: 280, speed: 270, pink: 3 },
          { kind: "rain", cue: "Meteor shower!", telegraphMs: 550, count: 13, intervalMs: 160, speed: 235, pink: 4 },
          { kind: "spread", cue: "Ring storm!", telegraphMs: 550, count: 9, arc: 84, speed: 230, pink: 9 },
          { kind: "wave", cue: "Gear wheel!", telegraphMs: 500, count: 3, intervalMs: 600, height: 34, speed: 285 },
        ],
      },
    ],
  },
  "neptune-deep": {
    bounty: "neptune-deep",
    scene: "./game/showdown-promenade-neptune.webp",
    name: "Coralie Finn",
    taunt: "Coralie peels off her swim cap and levels a pearl-handled harpoon pistol. \"Hold your breath, darling.\"",
    color: "#cfe6df",
    trim: "#1f7a6a",
    hp: 800,
    restMs: 720,
    parMs: 135_000,
    phases: [
      {
        at: 1,
        line: "The audience is watching, darling.",
        attacks: [
          { kind: "aimed", cue: "Harpoon!", telegraphMs: 600, count: 3, intervalMs: 420, speed: 280, pink: 3 },
          { kind: "rain", cue: "Bubbles!", telegraphMs: 650, count: 8, intervalMs: 240, speed: 190, pink: 4 },
          { kind: "wave", cue: "Riptide!", telegraphMs: 700, count: 1, intervalMs: 0, height: 32, speed: 250 },
        ],
      },
      {
        at: 0.66,
        line: "Twice nightly, I hold my breath for four minutes!",
        attacks: [
          { kind: "spread", cue: "Pearl spray!", telegraphMs: 600, count: 7, arc: 60, speed: 225, pink: 7 },
          { kind: "wave", cue: "Riptide!", telegraphMs: 600, count: 2, intervalMs: 700, height: 34, speed: 270 },
          { kind: "aimed", cue: "Harpoon!", telegraphMs: 550, count: 5, intervalMs: 320, speed: 290, pink: 2 },
        ],
      },
      {
        at: 0.33,
        line: "Aurora's fortune belongs to whoever dives deepest!",
        attacks: [
          { kind: "rain", cue: "Bubbles!", telegraphMs: 500, count: 14, intervalMs: 150, speed: 230, pink: 3 },
          { kind: "spread", cue: "Pearl spray!", telegraphMs: 550, count: 9, arc: 90, speed: 235, pink: 9 },
          { kind: "aimed", cue: "Harpoon!", telegraphMs: 500, count: 6, intervalMs: 280, speed: 300, pink: 3 },
          { kind: "wave", cue: "Riptide!", telegraphMs: 500, count: 3, intervalMs: 580, height: 36, speed: 290 },
        ],
      },
    ],
  },
};

// The boss as the browser may have it (the par time stays here).
export function arcadeBossFor(bountyId: string): ArcadeBoss | undefined {
  const boss = ARCADE_BOSSES[bountyId];
  if (!boss) return undefined;
  const { parMs: _parMs, ...rest } = boss;
  return rest;
}
