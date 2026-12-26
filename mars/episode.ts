import { counter } from "../client/src/arcade/spill";
import { Receiver, practiceMs, demonstrationMs } from "./receiver";
import { Reversal, Trails, effects } from "./reversal";
import { routeFor } from "../shared/arcade";
import { activated, courses, directions, practiceShot, primed } from "./counters";
import { newSim, step, type ArcadeInput, type Projectile } from "../client/src/arcade/sim";
import type { ArcadeBoss, ArcadeMode } from "../shared/arcade";

export type Edition = "A" | "B" | "C";
export const names = { A: "Living Pulp", B: "Atomic Frontier", C: "Cosmic Outlaws" };
export const variants = {
  A: { hp: 530, hearts: 7, rest: 1060, damage: 64, window: 1500 },
  B: { hp: 540, hearts: 8, rest: 1320, damage: 103, window: 2400 },
  C: { hp: 595, hearts: 6, rest: 690, damage: 77, window: 1350 },
};
export const actions = {
  A: "Stand on the blue seal. When the stamp locks, move away to drench Quill.",
  B: "Stand on the blue seal to lure a stamp. Move away once it locks. The switch will do the rest.",
  C: "Lure a stamp onto the blue seal. Dash as the ring closes to send it back.",
};
export const lanes = ["Left", "Center", "Right"];
export const cargo = [
  ["Cold storage", "62 lb", "Peaches in syrup. The rattle stops when the cans settle."],
  ["Canned Sunshine", "410 lb", "A chrome fin pokes through the boards. The wood is damp."],
  ["Machine parts", "410 lb", "Dry iron wheels. Red dust blows straight through the spokes."],
];
// Each leg leaves an empty section for a live demonstration of the switch.
// The second changes the stamp position and sends diving carriers in pairs.
const express: import("../client/src/arcade/course").Course = {
  frame: 1,
  ms: 31600,
  waves: ["g h g   g G h  gh H g  Gh g hG ", "hg G h    H gG h Hgh  G hg HG g "],
  stops: [
    [
      [12, 78, 141],
      [36, 68],
      [51, 75],
      [69, 66, 147],
      [85, 80],
      [95, 81],
    ],
    [
      [10, 71],
      [19, 72, 142],
      [40, 66, 143],
      [52, 68],
      [64, 70],
      [76, 84, 148],
      [92, 69],
    ],
  ],
};

// All three comparison cuts can also use exactly A's timing,
// layout and rules for the same-shot comparison, including the random seed.
export class Episode {
  readonly sim;
  readonly receiver?: Receiver;
  readonly world: number;
  get ready() {
    return this.world !== 1 && this.open && primed(this.sim, this.world, this.seal);
  }
  readonly rules;
  readonly hearts;
  field?: Reversal;
  private readonly trails?: Trails;
  rain = 0;
  drains = 0;
  dryPhase = 0;
  dashAt = -1000;

  flash = "";
  noteMs = 0;
  lane = 0;
  late = false;
  private practiceHit = false;
  private practiceFired = false;
  assists = 0;
  get legMs() {
    return this.sim.course?.ms ?? 11000;
  }
  get practiceSeal() {
    const s = this.sim;
    return (
      this.adventure &&
      s.act < 2 &&
      this.routed &&
      !this.practiceHit &&
      s.travelMs >= (s.act ? 7300 : 5100) &&
      s.travelMs < (s.act ? 11300 : 9400)
    );
  }
  constructor(
    boss: ArcadeBoss,
    readonly kind: Edition,
    mode: ArcadeMode,
    wide: boolean,
    readonly routed = true,
    readonly seed = 210,
    readonly adventure = false,
    readonly checkpoint: 0 | 1 | 2 = 0,
  ) {
    this.world = routeFor(boss.bounty).frame;
    if (adventure) this.receiver = new Receiver(this.world);
    if (this.world === 3 && adventure && routed) this.trails = new Trails();
    this.rules = adventure
      ? {
          ...variants.B,
          window: effects[this.world].rest,
          hp: [685, 810, 735, 765, 815][this.world],
          hearts: [11, 10, 12, 12, 13][this.world],
        }
      : variants[kind];
    const data = structuredClone(boss);
    data.hp = this.rules.hp;
    data.restMs = this.rules.rest;
    const [street, train, cab] = data.phases;
    const stamp = street.attacks[0];
    if (adventure) {
      // Each rival opens each round with the trick taught in the chase.
      const choose = (phase: typeof street, order: number[]) => order.map((i) => phase.attacks[i]);
      street.attacks = choose(street, this.world === 1 ? [0, 2, 1, 0, 4, 5, 3] : [0, 1, 2, 0, 3, 4, 5]);
      train.attacks = choose(train, [0, 1, 2, 0, 3, 4]);
      cab.attacks = choose(cab, this.world === 1 ? [2, 1, 0, 2, 3, 4, 5] : [2, 1, 0, 2, 3, 4, 5, 6]);
    } else if (kind === "B") {
      street.attacks = [stamp, street.attacks[2], stamp, street.attacks[4]];
      train.attacks = [stamp, train.attacks[1], stamp, train.attacks[2]];
      cab.attacks = [cab.attacks[2], cab.attacks[1], stamp, cab.attacks[0]];
    } else if (kind === "C") {
      street.attacks = [
        stamp,
        street.attacks[1],
        street.attacks[2],
        stamp,
        street.attacks[5],
        street.attacks[3],
      ];
      train.attacks = [train.attacks[0], train.attacks[2], train.attacks[1], train.attacks[3]];
      cab.attacks = [cab.attacks[1], cab.attacks[2], cab.attacks[4], cab.attacks[0], cab.attacks[3]];
    }
    this.sim = newSim(data, mode, seed, wide);
    this.hearts = this.rules.hearts + (mode === "easy" ? 4 : 0);
    this.sim.hero.hp = this.hearts;
    // The playable opening replaces the first title reel.
    this.sim.reel = 0;
    this.sim.meter = 1;
    if (adventure) {
      this.sim.course = courses[this.world] ?? express;
      this.sim.act = checkpoint;
      if (checkpoint) this.sim.reel = practiceMs;
      else this.note("Jump the stripes or ride a lift", 3200);
    }
  }
  get seal() {
    const s = this.sim;
    // The cook leans beyond his cart to serve. Keep the grate upstream
    // of his hand so the first cherry actually crosses it on Easy, too.
    const far = this.world === 0 ? 0.64 : 0.81;
    return (s.arena.width - 130) * [0.18, 0.52, far][this.lane] + 14;
  }
  get open() {
    return this.practiceSeal || (this.sim.act === 2 && this.dryPhase !== this.sim.phase && this.routed);
  }
  note(text: string, ms = 1550) {
    this.flash = text;
    this.noteMs = ms;
  }
  private trip(stamp: Projectile) {
    const s = this.sim;
    if (!this.open || Math.abs(stamp.x - this.seal) > 29 || stamp.y < s.arena.ground - 12) return;
    if (this.kind === "C" && s.t - this.dashAt > (s.mode === "easy" ? 760 : 485)) {
      if (!this.late) this.note("Dash just before impact!");
      this.late = true;
      return;
    }
    this.disarm();
  }
  private disarm() {
    const s = this.sim;
    if (s.act < 2) {
      this.practiceHit = true;
      this.assists++;
      this.rain = 1300;
      s.projectiles = [];
      s.meter = Math.min(5, s.meter + 1);
      s.hero.hp = Math.min(this.hearts, s.hero.hp + 1);
      s.events.push("parry", "board");
      this.note(effects[this.world].title + " ready!  +1 card", 1850);
      return;
    }
    this.dryPhase = s.phase;
    this.drains++;
    this.rain = this.rules.window;
    if (this.adventure) {
      this.field = new Reversal(this.world, s, this.trails);
      // Carry the rival's current momentum into the counter. The same
      // impulse drives the body, aim point, feet and landing sound.
      if (!s.staggerMs) counter(s);
      this.trails?.paths.clear();
      s.projectiles = [];
      s.returnPass = undefined;
      s.attack = { index: s.attack.index + 1, state: "rest", ms: this.rain, nextMs: 0, fired: 0 };
      s.throwMs = 0;
      s.cue = null;
      s.meter = Math.min(5, s.meter + 1);
      s.events.push("parry");
      this.note(this.field.effect.tip, 3900);
      return;
    }
    // A pressure burst disables a phase, never skips one or ends the fight.
    const floor = Math.max(1, Math.ceil(s.bossMaxHp * (s.boss.phases[s.phase]?.at ?? 0)));
    const damage = Math.max(0, Math.min(this.rules.damage, s.bossHp - floor));
    s.bossHp -= damage;
    s.projectiles = [];
    s.returnPass = undefined;
    s.attack = { ...s.attack, index: s.attack.index + 1, state: "rest", ms: this.rain };
    s.throwMs = 0;
    s.cue = null;
    s.meter = Math.min(5, s.meter + 1);
    s.events.push("crash", "parry");
    this.note(
      (this.kind === "C" ? "Return to sender!" : this.kind === "B" ? "Switch tripped!" : "Cloudburst!") +
        "  −" +
        damage,
      this.rain,
    );
  }
  private freight(previous: number) {
    const s = this.sim;
    const at = (ms: number) => previous < ms && s.travelMs >= ms;
    if (this.routed && at(s.act ? 7300 : 5100)) {
      this.lane = s.act;
      this.note(
        this.world === 1
          ? "Stand on blue until the ring appears"
          : "Stand on blue  /  " + directions[this.world],
        2400,
      );
    }
    if (this.practiceSeal && !this.practiceFired && at(s.act ? 9750 : 7600)) {
      const x = s.hero.x + 11;
      this.practiceFired = true;
      if (this.world !== 1) {
        s.projectiles.push(practiceShot(s, this.world, this.seal));
        s.events.push("throw");
        this.note(directions[this.world], 1550);
        return;
      }
      s.projectiles.push({
        motion: "stamp",
        x,
        y: 74,
        px: x,
        py: 74,
        r: 10,
        vx: 0,
        vy: 390,
        warningMs: 760,
        age: -760,
        pink: false,
      });
      s.events.push("throw");
      this.note(
        Math.abs(x - this.seal) <= 29 ? "Move! Let the stamp strike blue" : "Move clear of the stamp",
        1450,
      );
    }
    if (at(13200))
      this.note(s.act ? "Watch the high carriers dive" : "Jump again at a pink star to catch it", 2300);
    if (at(21200))
      this.note(s.act ? "Recover two hearts at the showdown" : "Save your cards for the boss", 2200);
  }
  update(input: ArcadeInput, tuning = false) {
    const s = this.sim;
    const phase = s.phase,
      act = s.act;
    if (s.over) return;
    const old = s.t,
      previous = s.travelMs;
    const origin = s.hero.x + 11;
    const broadcast = s.act === 2 && s.reel > 0;
    step(s, input, this.field, this.receiver);
    const dt = s.t - old;
    const dial = this.receiver;
    if (broadcast && dial && !s.reel) dial.launchedAt = s.t;
    if (broadcast && dial && !dial.locked) {
      const wasAligned = dial.aligned;
      dial.turn(tuning, dt);
      if (dial.locked) s.events.push("lock");
      else if (!wasAligned && dial.aligned) s.events.push("rung");
    }
    if (this.field && !this.field.advance(s, dt, !!input.drop)) this.field = undefined;
    if (this.trails && s.act === 2 && !s.reel && !s.over) this.trails.record(s);
    this.noteMs = Math.max(0, this.noteMs - dt);
    this.rain = Math.max(0, this.rain - dt);
    if (this.adventure && act === s.act && s.act < 2 && !s.over) this.freight(previous);
    if (s.act !== act) {
      this.practiceFired = this.practiceHit = false;
      this.lane = 0;
      s.reel = s.act === 2 ? 3000 : 1900;
      if (this.adventure) {
        s.reel = s.act === 2 ? demonstrationMs : 3350;
        if (s.act === 1) s.hero.hp = Math.min(this.hearts, s.hero.hp + 2);
      }
      if (s.act === 2) {
        s.hero.hp = Math.min(this.hearts, s.hero.hp + (this.kind === "C" ? 1 : 2));
        this.note(
          this.routed
            ? this.world === 1
              ? "Bait a stamp onto the seal"
              : directions[this.world]
            : "Bypass open • fight with your blaster",
          4800,
        );
      }
    }
    if (s.events.includes("dash")) this.dashAt = s.t;
    if (s.phase !== phase) {
      if (this.adventure) this.rain = 0;
      this.lane = s.phase === 2 ? 2 : 1;
      this.late = false;
      if (this.adventure) {
        s.hero.hp = Math.min(this.hearts, s.hero.hp + 2);
        this.note(s.phase === 2 ? "Round 2  /  Resupplied" : "Final round  /  Resupplied", 1450);
      }
    }
    if (!s.over && !s.reel && this.open) {
      if (this.world !== 1) {
        // The clock brake needs a card even if the last one was spent early.
        if (this.world === 3 && this.ready && s.meter === 0 && !s.events.includes("special")) s.meter = 1;
        if (activated(s, this.world, this.seal, origin, input)) this.disarm();
        return;
      }
      for (const p of s.projectiles) {
        if (p.motion === "stamp" && p.py < s.arena.ground - 12 && p.y >= s.arena.ground - 12) {
          this.trip(p);
          break;
        }
      }
    }
  }
  score() {
    const s = this.sim;
    return Math.round(
      (s.stats.cleared * 75 +
        s.stats.parries * 250 +
        this.drains * 650 +
        this.assists * 250 +
        s.hero.hp * 200 +
        (s.over === "won" ? 10000 + Math.max(0, (this.adventure ? 190000 : 120000) - s.t) / 12 : 0)) *
        (s.mode === "easy" ? 0.5 : 1),
    );
  }
}
