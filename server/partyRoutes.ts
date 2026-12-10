import type { Express, Request, Response } from "express";
import { z } from "zod";
import { PARTY_CODE_PATTERN, PARTY_REQUIRES } from "../shared/party.js";
import { getProfile } from "./gameStorage.js";
import { ownPageOnly, partyJoinLimiter, partyLimiter } from "./middleware.js";
import {
  PartyRefusal,
  askSuspect,
  castVote,
  createParty,
  joinParty,
  leaveParty,
  partiesOf,
  partyMe,
  partyVersion,
  partyView,
  removeSeat,
  searchSpot,
  setReady,
  settleParty,
  startParty,
} from "./partyStorage.js";

// The mole bounty: a party of hunters solves one case in turns, and one of them is the
// mole. Party routes name seats, never visitors, and every hunter in a party gets the
// same answers except `/me`, which tells only the asker their own role.

const searchSchema = z.object({ spot: z.string().min(1).max(40), plant: z.boolean().optional() });
const askSchema = z.object({ suspect: z.string().min(1).max(40), topic: z.string().min(1).max(40) });
const readySchema = z.object({ ready: z.boolean() });
const voteSchema = z.object({ suspect: z.string().min(1).max(40), mole: z.number().int().min(1).max(10).nullable() });
const seatSchema = z.object({ seat: z.number().int().min(1).max(10) });

// A party's code from the path, or a 404 for anything that isn't one.
function codeOf(req: Request, res: Response): string | null {
  const code = String(req.params.code ?? "").toUpperCase();
  if (PARTY_CODE_PATTERN.test(code)) return code;
  res.status(404).json({ error: "No party has that code" });
  return null;
}

// Run an action, then answer with the party as the asker now sees it.
async function act(req: Request, res: Response, run: (code: string) => Promise<void>) {
  const code = codeOf(req, res);
  if (!code) return;
  await settleParty(code);
  try {
    await run(code);
  } catch (err) {
    if (err instanceof PartyRefusal) return res.status(err.status).json({ error: err.message });
    throw err;
  }
  res.json(await partyView(code, req.visitorId!));
}

// Parties are for hunters who have closed their first case.
async function canPlay(req: Request, res: Response): Promise<string | null> {
  const profile = await getProfile(req.visitorId!);
  if (!profile.completedBounties.includes(PARTY_REQUIRES)) {
    res.status(403).json({ error: "Close your first case before you join a party" });
    return null;
  }
  return profile.callsign;
}

export function registerPartyRoutes(app: Express) {
  app.post("/api/party", ownPageOnly(true), partyJoinLimiter, async (req, res) => {
    const name = await canPlay(req, res);
    if (!name) return;
    res.json({ code: await createParty(req.visitorId!, name) });
  });

  // This hunter's parties still going, and whether any is waiting on them.
  app.get("/api/party/mine", async (req, res) => {
    res.json({ parties: await partiesOf(req.visitorId!) });
  });

  app.get("/api/party/:code", async (req, res) => {
    const code = codeOf(req, res);
    if (!code) return;
    await settleParty(code);
    const view = await partyView(code, req.visitorId!);
    if (!view) return res.status(404).json({ error: "No party has that code" });
    res.json(view);
  });

  // A light check, every few seconds while the page is open: the full party is read
  // only when this number changes.
  app.get("/api/party/:code/version", async (req, res) => {
    const code = codeOf(req, res);
    if (!code) return;
    await settleParty(code);
    const version = await partyVersion(code);
    if (version === null) return res.status(404).json({ error: "No party has that code" });
    res.json({ version });
  });

  app.get("/api/party/:code/me", async (req, res) => {
    const code = codeOf(req, res);
    if (!code) return;
    const me = await partyMe(code, req.visitorId!);
    if (!me) return res.status(404).json({ error: "You're not in that party" });
    res.json(me);
  });

  app.post("/api/party/:code/join", ownPageOnly(true), partyJoinLimiter, async (req, res) => {
    const name = await canPlay(req, res);
    if (!name) return;
    await act(req, res, (code) => joinParty(code, req.visitorId!, name));
  });

  app.post("/api/party/:code/leave", ownPageOnly(true), partyLimiter, (req, res) => act(req, res, (code) => leaveParty(code, req.visitorId!)));

  app.post("/api/party/:code/remove", ownPageOnly(true), partyLimiter, async (req, res) => {
    const parsed = seatSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Which seat?" });
    await act(req, res, (code) => removeSeat(code, req.visitorId!, parsed.data.seat));
  });

  app.post("/api/party/:code/start", ownPageOnly(true), partyLimiter, (req, res) => act(req, res, (code) => startParty(code, req.visitorId!)));

  app.post("/api/party/:code/search", ownPageOnly(true), partyLimiter, async (req, res) => {
    const parsed = searchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Search where?" });
    await act(req, res, (code) => searchSpot(code, req.visitorId!, parsed.data.spot, parsed.data.plant === true));
  });

  app.post("/api/party/:code/ask", ownPageOnly(true), partyLimiter, async (req, res) => {
    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Ask whom about what?" });
    await act(req, res, (code) => askSuspect(code, req.visitorId!, parsed.data.suspect, parsed.data.topic));
  });

  app.post("/api/party/:code/ready", ownPageOnly(true), partyLimiter, async (req, res) => {
    const parsed = readySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Ready or not?" });
    await act(req, res, (code) => setReady(code, req.visitorId!, parsed.data.ready));
  });

  app.post("/api/party/:code/vote", ownPageOnly(true), partyLimiter, async (req, res) => {
    const parsed = voteSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Name a suspect" });
    await act(req, res, (code) => castVote(code, req.visitorId!, parsed.data.suspect, parsed.data.mole));
  });
}
