import type { Course } from "../client/src/arcade/course";
import type { Sim, ArcadeInput, Projectile } from "../client/src/arcade/sim";

// Leave time for the first cue on each street, then let the local crew take over.
// Stations are percentages along a street. The third number adds an upper lift.
export const courses: Record<number, Course> = {
  0: {
    frame: 0,
    ms: 27800,
    waves: ["g h     gg  h G  gg  h g  ", "g h       Gg h gH  gg hh g "],
    stops: [
      [
        [12, 72],
        [41, 66, 147],
        [58, 72],
        [76, 79],
        [91, 90, 140],
      ],
      [
        [11, 78, 145],
        [44, 72],
        [56, 68],
        [70, 86, 145],
        [84, 67],
        [95, 74],
      ],
    ],
  },
  2: {
    frame: 2,
    ms: 30100,
    waves: ["h g     hh Hg  hh  Ggh h H  h ", "hg h      H hgg h Hgh  hgH  Gh "],
    stops: [
      [
        [11, 72, 139],
        [37, 72],
        [49, 82, 146],
        [63, 78],
        [80, 80, 149],
        [93, 65],
      ],
      [
        [9, 68],
        [18, 84, 143],
        [41, 70],
        [56, 74, 148],
        [69, 75],
        [82, 77],
        [93, 70, 145],
      ],
    ],
  },
  3: {
    frame: 3,
    ms: 32700,
    waves: ["g gh    Gh  gh H gg   Hg  h ggH  ", "gh g      hg Gg  Hg gh G  hg HG g "],
    stops: [
      [
        [10, 72],
        [32, 73, 144],
        [43, 65],
        [59, 68],
        [71, 82, 150],
        [85, 86],
        [94, 77],
      ],
      [
        [8, 68, 138],
        [18, 82],
        [38, 78],
        [48, 74, 148],
        [62, 68],
        [71, 87],
        [83, 76, 142],
        [94, 65],
      ],
    ],
  },
  4: {
    frame: 4,
    ms: 33800,
    waves: ["h g     hg Hhg g Gg h G hh   Ggh  ", "hg h      Gg h Hg hh Hgg hH  gg H "],
    stops: [
      [
        [9, 86, 148],
        [31, 71],
        [42, 86, 143],
        [58, 78],
        [70, 72],
        [83, 71, 140],
        [94, 87],
      ],
      [
        [8, 72],
        [17, 72, 144],
        [37, 74],
        [50, 70, 143],
        [61, 80],
        [71, 85, 147],
        [82, 68],
        [94, 75, 145],
      ],
    ],
  },
};
export const moves = ["skip", "stamp", "gust", "orbit", "tide"] as const;
export const prompts = ["DUCK", "MOVE!", "DASH →", "CARD", "JUMP"];
export const directions = [
  "Hold Down for the cherry",
  "Move when the stamp locks",
  "Dash right in a gust",
  "Play a Card during orbit",
  "Jump when the pearl lights up",
];
export function practiceShot(s: Sim, world: number, seal: number): Projectile {
  const tide = world === 4;
  const x = tide ? s.hero.x + 11 : Math.min(s.arena.width - 12, seal + 175);
  const y = s.arena.ground - (tide ? 2 : 52);
  return {
    motion: moves[world],
    x,
    y,
    px: x,
    py: y,
    vx: tide ? 0 : -128,
    vy: tide ? -240 : 0,
    base: 0,
    center: seal,
    age: tide ? -950 : 0,
    warningMs: tide ? 950 : undefined,
    r: 10,
    pink: false,
  };
}
export function primed(s: Sim, world: number, seal: number) {
  return s.projectiles.some(
    (p) =>
      p.motion === moves[world] &&
      (world === 0
        ? p.x >= seal - 30 && p.x <= seal + 110
        : world === 4
          ? Math.abs(p.x - seal) <= 29 && (p.age ?? 0) < 0
          : p.x >= seal - 30),
  );
}
// Position is sampled at takeoff. A successful dash or jump leaves the pad.
export function activated(s: Sim, world: number, seal: number, origin: number, input: ArcadeInput) {
  if (Math.abs(origin - seal) > 29 || !primed(s, world, seal)) return false;
  switch (world) {
    case 0:
      return !!input.drop && s.hero.grounded;
    case 2:
      return s.events.includes("dash") && s.hero.dashDir > 0;
    case 3:
      return s.act < 2 ? input.special : s.events.includes("special");
    case 4:
      return s.events.includes("jump");
    default:
      return false;
  }
}
