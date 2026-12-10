import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { arcadeRuns, players } from "../shared/schema.js";
import type { ArcadeBoardEntry, ArcadeMode } from "../shared/arcade.js";
import { db } from "./storage.js";
import { parseOwned } from "./gameStorage.js";

// The arcade's fights. A run is opened with the server's clock and closed once, with the
// score the server worked out.

export async function startArcadeRun(visitorId: string, bountyId: string, mode: ArcadeMode, seed: number): Promise<number> {
  const row = await db.insert(arcadeRuns)
    .values({ visitorId, bountyId, mode, seed, startedAt: Date.now() })
    .returning({ id: arcadeRuns.id })
    .get();
  return row.id;
}

export async function arcadeRunOf(id: number) {
  return (await db.select().from(arcadeRuns).where(eq(arcadeRuns.id, id)).get()) ?? null;
}

// Closes the run with its score. False if it was already closed (a double tap, a retry).
export async function finishArcadeRun(id: number, visitorId: string, score: number, defeated: boolean, summary: string): Promise<boolean> {
  const row = await db.update(arcadeRuns)
    .set({ finishedAt: Date.now(), score, defeated: defeated ? 1 : 0, summary })
    .where(and(eq(arcadeRuns.id, id), eq(arcadeRuns.visitorId, visitorId), isNull(arcadeRuns.finishedAt)))
    .returning({ id: arcadeRuns.id })
    .get();
  return row !== undefined;
}

// This hunter's best score against each boss they have a score for.
export async function arcadeBests(visitorId: string): Promise<Record<string, number>> {
  const rows = await db.select({ bountyId: arcadeRuns.bountyId, best: sql<number>`max(${arcadeRuns.score})` })
    .from(arcadeRuns)
    .where(and(eq(arcadeRuns.visitorId, visitorId), isNotNull(arcadeRuns.score)))
    .groupBy(arcadeRuns.bountyId)
    .all();
  return Object.fromEntries(rows.map((r) => [r.bountyId, r.best]));
}

// The top scores against one boss: each hunter's best, highest first (the earlier score
// first on a tie). Callsigns only.
export async function arcadeBoard(bountyId: string, limit = 50): Promise<ArcadeBoardEntry[]> {
  const best = sql<number>`max(${arcadeRuns.score})`;
  const rows = await db.select({
    callsign: players.callsign,
    owned: players.owned,
    score: best,
    defeated: sql<number>`max(${arcadeRuns.defeated})`,
  })
    .from(arcadeRuns)
    .innerJoin(players, eq(players.visitorId, arcadeRuns.visitorId))
    .where(and(eq(arcadeRuns.bountyId, bountyId), isNotNull(arcadeRuns.score)))
    .groupBy(arcadeRuns.visitorId)
    .orderBy(desc(best), sql`min(${arcadeRuns.finishedAt})`)
    .limit(limit)
    .all();
  return rows.map(({ callsign, owned, score, defeated }) => ({
    callsign,
    score,
    defeated: defeated === 1,
    starred: parseOwned(owned).includes("guild-star"),
  }));
}
