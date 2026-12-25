import path from "node:path";
import type { Express } from "express";
import { randomInt } from "crypto";
import { z } from "zod";
import { BOUNTIES } from "../shared/game.js";
import { ARCADE_MODES, type ArcadeBoss, type ArcadeBossSummary, type ArcadeMode, type ArcadeResult, type ArcadeRunStart } from "../shared/arcade.js";
import { ARCADE_BOSSES, arcadeBossFor } from "./arcadeBosses.js";
import { implausible, scoreRun } from "./arcade.js";
import { arcadeBests, arcadeBoard, arcadeRunOf, finishArcadeRun, startArcadeRun } from "./arcadeStorage.js";
import { getProfile } from "./gameStorage.js";
import { arcadeLimiter } from "./middleware.js";

// The arcade: a chase and duel for each case. A boss opens only to a hunter who
// has closed its case (collected the bounty), because the boss is that case's culprit.
// Scores are the server's: it keeps the clock and checks the browser's report.

const startSchema = z.object({ bounty: z.string().min(1).max(60), mode: z.enum(ARCADE_MODES as [ArcadeMode, ...ArcadeMode[]]) });
const reportSchema = z.object({
  defeated: z.boolean(),
  act: z.number().int().min(0).max(2).default(2),
  cleared: z.number().int().nonnegative().default(0),
  hitsTaken: z.number().int().min(0).max(20),
  parries: z.number().int().min(0).max(10_000),
  shotsHit: z.number().int().min(0).max(100_000),
  specials: z.number().int().min(0).max(1_000),
  phase: z.number().int().min(1).max(10),
});

// The contracts with a boss, in contract order.
const ARCADE_BOUNTIES = BOUNTIES.filter((b) => ARCADE_BOSSES[b.id]).map((b) => b.id);

async function unlocked(visitorId: string, bountyId: string): Promise<boolean> {
  return (await getProfile(visitorId)).completedBounties.includes(bountyId);
}

export function registerArcadeRoutes(app: Express) {
  // Every contract's villain, locked or not. A locked one shows only that it is locked.
  app.get("/api/arcade/bosses", async (req, res) => {
    const { completedBounties } = await getProfile(req.visitorId!);
    const bests = await arcadeBests(req.visitorId!);
    const bosses: ArcadeBossSummary[] = ARCADE_BOUNTIES.map((bounty) =>
      completedBounties.includes(bounty)
        ? { bounty, unlocked: true, name: ARCADE_BOSSES[bounty].name, ...(bests[bounty] !== undefined ? { best: bests[bounty] } : {}) }
        : { bounty, unlocked: false });
    res.json({ bosses });
  });

  // The adventure reveals the culprit. It never starts a ranked run.
  app.get("/api/arcade/mars", async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    if (!(await unlocked(req.visitorId!, "red-sands"))) return res.redirect("/?mars=1#/arcade");
    res.sendFile(path.resolve("dist/mars-story/episode.html"));
  });

  // Only a known episode can select a file. Each document carries one
  // mystery and its own art URLs, never another hunter's locked answers.
  app.get("/api/arcade/story/:bounty", async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const id = req.params.bounty;
    if (!ARCADE_BOUNTIES.includes(id) || id === "red-sands") return res.status(404).end();
    if (!(await unlocked(req.visitorId!, id))) return res.redirect("/?adventure=" + id + "#/arcade");
    res.sendFile(path.resolve("dist/mars-story", id + ".html"));
  });

  // How a boss fights: only for a hunter who has closed its case.
  app.get("/api/arcade/boss/:bounty", async (req, res) => {
    const boss = arcadeBossFor(req.params.bounty);
    if (!boss || !(await unlocked(req.visitorId!, boss.bounty))) return res.status(404).json({ error: "No such boss" });
    res.json(boss satisfies ArcadeBoss);
  });

  // Step into the ring: the server starts the clock and deals the fight's seed.
  app.post("/api/arcade/runs", arcadeLimiter, async (req, res) => {
    const parsed = startSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.message });
    const { bounty, mode } = parsed.data;
    if (!ARCADE_BOSSES[bounty] || !(await unlocked(req.visitorId!, bounty))) {
      return res.status(404).json({ error: "Close that case to face its villain" });
    }
    const seed = randomInt(2 ** 31);
    const id = await startArcadeRun(req.visitorId!, bounty, mode, seed);
    res.json({ id, seed } satisfies ArcadeRunStart);
  });

  // The fight is over: check the report against the server's clock, then score it, once.
  app.post("/api/arcade/runs/:id/finish", arcadeLimiter, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(404).json({ error: "No such fight" });
    const parsed = reportSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.message });
    const run = await arcadeRunOf(id);
    if (!run || run.visitorId !== req.visitorId) return res.status(404).json({ error: "No such fight" });
    if (run.finishedAt !== null) return res.status(409).json({ error: "That fight is already scored" });
    const mode = run.mode as ArcadeMode;
    const durationMs = Date.now() - run.startedAt;
    const report = parsed.data;
    const wrong = implausible(run.bountyId, mode, durationMs, report);
    if (wrong) return res.status(422).json({ error: `That fight doesn't add up: ${wrong.toLowerCase()}.` });
    const before = (await arcadeBests(req.visitorId!))[run.bountyId];
    const score = scoreRun(run.bountyId, mode, durationMs, report);
    if (!(await finishArcadeRun(id, req.visitorId!, score, report.defeated, JSON.stringify({ ...report, durationMs })))) {
      return res.status(409).json({ error: "That fight is already scored" });
    }
    const best = Math.max(score, before ?? 0);
    res.json({ score, best, newBest: before === undefined || score > before, defeated: report.defeated } satisfies ArcadeResult);
  });

  // The top 50 against one boss.
  app.get("/api/arcade/scores/:bounty", async (req, res) => {
    if (!ARCADE_BOSSES[req.params.bounty]) return res.status(404).json({ error: "No such boss" });
    res.json({ scores: await arcadeBoard(req.params.bounty) });
  });
}
