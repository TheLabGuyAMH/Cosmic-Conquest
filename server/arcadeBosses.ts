import { BOUNTY_SOLUTIONS } from "./bounties.js";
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
    wrap: BOUNTY_SOLUTIONS["heart-of-luna"].outro,
    call: BOUNTY_SOLUTIONS["heart-of-luna"].showdown.taunt.split('"')[1],
    challenge: "Dash through the bouncing cherries or run underneath at the top of the bounce.",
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
          { kind: "skip", cue: "Cherry bounce!", telegraphMs: 1000, count: 2, intervalMs: 820, speed: 156, pink: 3 },
          { kind: "slide", cue: "Counter slide! Jump!", telegraphMs: 1150, speed: 523 },
          { kind: "spread", cue: "Order up!", telegraphMs: 650, count: 3, arc: 24, speed: 190 },
          { kind: "wave", cue: "Grease fire!", telegraphMs: 750, count: 1, intervalMs: 0, height: 24, speed: 210 },
          { kind: "aimed", cue: "Malt cherries!", telegraphMs: 550, count: 3, intervalMs: 450, speed: 220, pink: 3 },
          { kind: "swoop", cue: "Flying cook! Duck!", telegraphMs: 1150, speed: 523 },
        ],
      },
      {
        at: 0.66,
        line: "You're cutting into my lunch rush!",
        attacks: [
          { kind: "skip", cue: "Cherry bounce!", telegraphMs: 900, count: 3, intervalMs: 770, speed: 168, pink: 3 },
          { kind: "griddle", cue: "Hot wheels!", telegraphMs: 980, count: 2, intervalMs: 980, speed: 212 },
          { kind: "spread", cue: "Order up!", telegraphMs: 600, count: 5, arc: 40, speed: 205, pink: 5 },
          { kind: "rain", cue: "Cherry shower!", telegraphMs: 700, count: 6, intervalMs: 260, speed: 210 },
          { kind: "wave", cue: "Grease fire!", telegraphMs: 650, count: 2, intervalMs: 900, height: 26, speed: 230 },
        ],
      },
      {
        at: 0.33,
        line: "Twenty years! Twenty years I fed this colony!",
        attacks: [
          { kind: "griddle", cue: "Hot wheels!", telegraphMs: 845, count: 3, intervalMs: 980, speed: 237 },
          { kind: "broil", cue: "Hot floor! Take a lift!", telegraphMs: 1050, count: 1, intervalMs: 0, speed: 251 },
          { kind: "skip", cue: "Cherry bounce!", telegraphMs: 800, count: 4, intervalMs: 720, speed: 180, pink: 3 },
          { kind: "aimed", cue: "Malt cherries!", telegraphMs: 500, count: 5, intervalMs: 330, speed: 250, pink: 2 },
          { kind: "rain", cue: "Cherry shower!", telegraphMs: 600, count: 9, intervalMs: 200, speed: 235, pink: 4 },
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
    wrap: BOUNTY_SOLUTIONS["red-sands"].outro,
    call: BOUNTY_SOLUTIONS["red-sands"].showdown.taunt.split('"')[1],
    challenge: "The stamps hang above your last position. Move when they stop.",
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
          { kind: "stamp", cue: "Express mail!", telegraphMs: 1000, count: 2, intervalMs: 660, speed: 280, pink: 3 },
          { kind: "slide", cue: "Special delivery! Jump!", telegraphMs: 1150, speed: 580 },
          { kind: "aimed", cue: "Stamped!", telegraphMs: 600, count: 4, intervalMs: 380, speed: 230, pink: 4 },
          { kind: "rain", cue: "Paperwork!", telegraphMs: 700, count: 6, intervalMs: 280, speed: 200 },
          { kind: "wave", cue: "Freight dolly!", telegraphMs: 750, count: 1, intervalMs: 0, height: 30, speed: 230 },
          { kind: "swoop", cue: "Air mail! Duck!", telegraphMs: 1150, speed: 580 },
        ],
      },
      {
        at: 0.66,
        line: "In triplicate, hunter! In triplicate!",
        attacks: [
          { kind: "stamp", cue: "Express mail!", telegraphMs: 900, count: 3, intervalMs: 610, speed: 292, pink: 3 },
          { kind: "chute", cue: "Mind the gap!", telegraphMs: 980, count: 1, intervalMs: 1280, speed: 315 },
          { kind: "spread", cue: "Rubber stamps!", telegraphMs: 600, count: 5, arc: 44, speed: 215, pink: 5 },
          { kind: "wave", cue: "Freight dolly!", telegraphMs: 650, count: 2, intervalMs: 800, height: 30, speed: 250 },
          { kind: "aimed", cue: "Stamped!", telegraphMs: 550, count: 5, intervalMs: 320, speed: 250, pink: 3 },
        ],
      },
      {
        at: 0.33,
        line: "The system is never wrong!",
        attacks: [
          { kind: "chute", cue: "Mind the gap!", telegraphMs: 845, count: 2, intervalMs: 1280, speed: 353 },
          { kind: "express", cue: "Jump the mail train!", telegraphMs: 1050, count: 2, intervalMs: 1340, speed: 297 },
          { kind: "stamp", cue: "Express mail!", telegraphMs: 800, count: 4, intervalMs: 560, speed: 304, pink: 3 },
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
    wrap: BOUNTY_SOLUTIONS["venus-fog"].outro,
    call: BOUNTY_SOLUTIONS["venus-fog"].showdown.taunt.split('"')[1],
    challenge: "The wind pushes you away. Run against it and dash through the low curls.",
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
          { kind: "gust", cue: "Crosswind!", telegraphMs: 1000, count: 2, intervalMs: 740, speed: 177, pink: 3 },
          { kind: "swoop", cue: "Low flight! Duck!", telegraphMs: 1150, speed: 610 },
          { kind: "aimed", cue: "Flashbulbs!", telegraphMs: 600, count: 4, intervalMs: 360, speed: 240, pink: 4 },
          { kind: "rain", cue: "Fog bank!", telegraphMs: 700, count: 7, intervalMs: 260, speed: 180 },
          { kind: "wave", cue: "Gondola swoop!", telegraphMs: 700, count: 1, intervalMs: 0, height: 28, speed: 250 },
          { kind: "slide", cue: "Runway slide! Jump!", telegraphMs: 1150, speed: 610 },
        ],
      },
      {
        at: 0.66,
        line: "The fog rolls in, sweetheart.",
        attacks: [
          { kind: "gust", cue: "Crosswind!", telegraphMs: 900, count: 3, intervalMs: 690, speed: 189, pink: 3 },
          { kind: "return", cue: "Back it comes!", telegraphMs: 980, count: 1, intervalMs: 1160, speed: 222 },
          { kind: "rain", cue: "Fog bank!", telegraphMs: 600, count: 10, intervalMs: 200, speed: 195, pink: 5 },
          { kind: "spread", cue: "Cape flourish!", telegraphMs: 600, count: 5, arc: 46, speed: 225, pink: 5 },
          { kind: "wave", cue: "Gondola swoop!", telegraphMs: 650, count: 2, intervalMs: 750, height: 30, speed: 265 },
        ],
      },
      {
        at: 0.33,
        line: "Nobody catches the Fog Phantom!",
        attacks: [
          { kind: "return", cue: "Back it comes!", telegraphMs: 845, count: 2, intervalMs: 1160, speed: 249 },
          { kind: "searchlight", cue: "Lose the spotlight!", telegraphMs: 1000, count: 2, intervalMs: 1160, speed: 430 },
          { kind: "gust", cue: "Crosswind!", telegraphMs: 800, count: 4, intervalMs: 640, speed: 201, pink: 3 },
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
    wrap: BOUNTY_SOLUTIONS["saturn-orrery"].outro,
    call: BOUNTY_SOLUTIONS["saturn-orrery"].showdown.taunt.split('"')[1],
    challenge: "Gears wind up around a moving center. Watch the gap between them.",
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
          { kind: "orbit", cue: "Turn back time!", telegraphMs: 1000, count: 2, intervalMs: 900, speed: 147, pink: 3 },
          { kind: "slide", cue: "Slide! Jump the clock!", telegraphMs: 1150, speed: 562 },
          { kind: "spread", cue: "Ring storm!", telegraphMs: 650, count: 5, arc: 50, speed: 205, pink: 5 },
          { kind: "aimed", cue: "Little planets!", telegraphMs: 600, count: 4, intervalMs: 380, speed: 240, pink: 2 },
          { kind: "wave", cue: "Gear wheel!", telegraphMs: 700, count: 1, intervalMs: 0, height: 30, speed: 240 },
          { kind: "swoop", cue: "Time flies! Duck!", telegraphMs: 1150, speed: 562 },
        ],
      },
      {
        at: 0.66,
        line: "Thirty years I tended Aurora's machines!",
        attacks: [
          { kind: "orbit", cue: "Turn back time!", telegraphMs: 900, count: 3, intervalMs: 850, speed: 159, pink: 3 },
          { kind: "pendulum", cue: "Pendulum!", telegraphMs: 980, count: 1, intervalMs: 1620, speed: 136 },
          { kind: "rain", cue: "Meteor shower!", telegraphMs: 600, count: 10, intervalMs: 200, speed: 215, pink: 5 },
          { kind: "spread", cue: "Ring storm!", telegraphMs: 600, count: 7, arc: 70, speed: 220, pink: 7 },
          { kind: "wave", cue: "Gear wheel!", telegraphMs: 600, count: 2, intervalMs: 700, height: 32, speed: 265 },
        ],
      },
      {
        at: 0.33,
        line: "Class dismissed!",
        attacks: [
          { kind: "pendulum", cue: "Pendulum!", telegraphMs: 845, count: 2, intervalMs: 1620, speed: 152 },
          { kind: "rewind", cue: "Rewind! Watch them turn!", telegraphMs: 1050, count: 1, intervalMs: 0, speed: 390 },
          { kind: "orbit", cue: "Turn back time!", telegraphMs: 800, count: 4, intervalMs: 800, speed: 171, pink: 3 },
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
    wrap: BOUNTY_SOLUTIONS["neptune-deep"].outro,
    call: BOUNTY_SOLUTIONS["neptune-deep"].showdown.taunt.split('"')[1],
    challenge: "Pearls bubble up from the deck. Leave the marked spots before they surface.",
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
          { kind: "tide", cue: "High tide!", telegraphMs: 1000, count: 2, intervalMs: 610, speed: 202, pink: 3 },
          { kind: "swoop", cue: "Skim dive! Duck!", telegraphMs: 1150, speed: 640 },
          { kind: "aimed", cue: "Pearl dive!", telegraphMs: 600, count: 3, intervalMs: 420, speed: 280, pink: 3 },
          { kind: "rain", cue: "Bubbles!", telegraphMs: 650, count: 8, intervalMs: 240, speed: 190, pink: 4 },
          { kind: "wave", cue: "Riptide!", telegraphMs: 700, count: 1, intervalMs: 0, height: 32, speed: 250 },
          { kind: "slide", cue: "Undertow! Jump!", telegraphMs: 1150, speed: 640 },
        ],
      },
      {
        at: 0.66,
        line: "Twice nightly, I hold my breath for four minutes!",
        attacks: [
          { kind: "tide", cue: "High tide!", telegraphMs: 900, count: 3, intervalMs: 560, speed: 214, pink: 3 },
          { kind: "blowhole", cue: "Clear the vents!", telegraphMs: 980, count: 2, intervalMs: 850, speed: 395 },
          { kind: "spread", cue: "Pearl spray!", telegraphMs: 600, count: 7, arc: 60, speed: 225, pink: 7 },
          { kind: "wave", cue: "Riptide!", telegraphMs: 600, count: 2, intervalMs: 700, height: 34, speed: 270 },
          { kind: "aimed", cue: "Pearl dive!", telegraphMs: 550, count: 5, intervalMs: 320, speed: 290, pink: 2 },
        ],
      },
      {
        at: 0.33,
        line: "Aurora's fortune belongs to whoever dives deepest!",
        attacks: [
          { kind: "blowhole", cue: "Clear the vents!", telegraphMs: 845, count: 3, intervalMs: 850, speed: 442 },
          { kind: "flood", cue: "Flood! Take a lift!", telegraphMs: 1100, count: 1, intervalMs: 0, speed: 166 },
          { kind: "tide", cue: "High tide!", telegraphMs: 800, count: 4, intervalMs: 510, speed: 226, pink: 3 },
          { kind: "rain", cue: "Bubbles!", telegraphMs: 500, count: 14, intervalMs: 150, speed: 230, pink: 3 },
          { kind: "spread", cue: "Pearl spray!", telegraphMs: 550, count: 9, arc: 90, speed: 235, pink: 9 },
          { kind: "aimed", cue: "Pearl dive!", telegraphMs: 500, count: 6, intervalMs: 280, speed: 300, pink: 3 },
          { kind: "wave", cue: "Riptide!", telegraphMs: 500, count: 3, intervalMs: 580, height: 36, speed: 290 },
        ],
      },
    ],
  },
};

// The boss as the browser may have it (the par time stays here).
export function arcadeBossFor(bountyId: string): ArcadeBoss | undefined {
  const boss = ARCADE_BOSSES[bountyId];
  if (!Object.hasOwn(ARCADE_BOSSES, bountyId)) return undefined;
  const { parMs: _parMs, ...rest } = boss;
  return rest;
}
