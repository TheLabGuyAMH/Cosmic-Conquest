import { REEL_MS, routeCount, routeFor, ARCADE_EASY, ARCADE_HERO, arcadeBossHp, type ArcadeMode, type ArcadeReport } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";

// The arcade's score rules. Pure: the route measures the run's time and hands it here.
// The browser reports what happened in the fight; the server checks that it could have
// happened in the time the run took, then works out the score itself.

// A run older than this is not scored.
export const ARCADE_RUN_MAX_MS = 30 * 60 * 1000;

// The damage a report adds up to.
export function damageOf(report: ArcadeReport): number {
  return report.shotsHit * ARCADE_HERO.shotDamage + report.specials * ARCADE_HERO.specialDamage;
}

// These are in-game holds, so they count even when a player never pauses.
const duelStart = (id: string) => 2 * routeFor(id).ms + REEL_MS.reduce((sum, ms) => sum + ms, 0);

// The fastest the boss can be brought down: every shot landing, and every card spent.
export function minKillMs(bountyId: string, mode: ArcadeMode, specials: number): number {
  const boss = ARCADE_BOSSES[bountyId];
  if (!boss) return Infinity;
  const left = Math.max(0, arcadeBossHp(boss, mode) - specials * ARCADE_HERO.specialDamage);
  return duelStart(bountyId) + (left / (ARCADE_HERO.fireRate * ARCADE_HERO.shotDamage)) * 1000;
}

// Why a report can't be true, or null if it could be.
export function implausible(bountyId: string, mode: ArcadeMode, durationMs: number, report: ArcadeReport): string | null {
  const boss = ARCADE_BOSSES[bountyId];
  if (!boss) return "No such boss";
  if (durationMs > ARCADE_RUN_MAX_MS) return "That run timed out";
  const hp = arcadeBossHp(boss, mode);
  const route = routeFor(bountyId);
  const elapsed = durationMs + 150; // allow a few frames of clock skew
  let available = 0;
  let pinkCrew = 0;
  let start = 0;
  for (let i = 0; i < route.waves.length; i++) {
    const wave = route.waves[i];
    start += REEL_MS[i];
    if (report.act < i) break;
    for (let n = 0; n < wave.length; n++) {
      const mark = wave[n];
      if (elapsed < start + route.ms * n / (wave.length + 1)) break;
      if (mark !== " ") available++;
      if (mark === "G" || mark === "H") pinkCrew++;
    }
    start += route.ms;
  }
  if (report.cleared > available) return "More crew than have appeared";
  const beforeDuel = report.act < 2 || elapsed < duelStart(bountyId);
  if (beforeDuel && (report.defeated || report.shotsHit || report.specials || report.phase !== 1)) return "Damage before the duel";
  const seconds = beforeDuel ? 0 : (elapsed - duelStart(bountyId)) / 1000;
  if (report.hitsTaken > ARCADE_HERO.hp) return "More hits than a hunter can take";
  if (report.defeated && report.hitsTaken >= ARCADE_HERO.hp) return "A downed hunter can't win";
  if (report.phase > boss.phases.length) return "That boss has no such phase";
  // A shot every eighth of a second at most, with a little room for the clocks.
  if (report.shotsHit > Math.ceil(seconds * ARCADE_HERO.fireRate * 1.05) + 5) return "More shots than the time allows";
  if (report.parries > pinkCrew + Math.ceil(seconds * 2)) return "More parries than the time allows";
  // Cards come only from parries and from shots that land.
  if (report.specials > report.parries + Math.floor(report.shotsHit / ARCADE_HERO.hitsPerCard)) return "More specials than cards earned";
  const damage = damageOf(report);
  if (report.defeated && damage < hp) return "Not enough damage to win";
  if (!report.defeated && damage >= hp + ARCADE_HERO.specialDamage) return "That much damage would have won";
  if (report.defeated && durationMs < minKillMs(bountyId, mode, report.specials) * 0.97) return "Faster than the boss can fall";
  // The phase reached follows from the damage done.
  const reached = boss.phases.filter((p) => damage >= hp * (1 - p.at)).length;
  if (Math.abs(reached - report.phase) > 1) return "That phase doesn't match the damage";
  return null;
}

// The score, from the server's own clock. A win scores far above any loss; a quick win,
// parries and hits not taken add to it. Easy mode scores half.
export function scoreRun(bountyId: string, mode: ArcadeMode, durationMs: number, report: ArcadeReport): number {
  const boss = ARCADE_BOSSES[bountyId];
  if (!boss) return 0;
  const hp = arcadeBossHp(boss, mode);
  const damage = Math.min(hp, damageOf(report));
  const raw = report.defeated
    ? 10_000 + Math.max(0, boss.parMs + 2 * routeFor(bountyId).ms - durationMs) / 10 + report.parries * 300 + (ARCADE_HERO.hp - report.hitsTaken) * 1000
    : 6000 * (damage / hp) + report.parries * 100;
  const score = raw + Math.min(routeCount(bountyId), report.cleared) * 75;
  return Math.round(mode === "easy" ? score * ARCADE_EASY.score : score);
}
