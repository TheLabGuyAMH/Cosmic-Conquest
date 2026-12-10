import { randomInt } from "crypto";
import { and, asc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { parties, partyClaims, partyMembers, partyTurns, partyVotes, players } from "../shared/schema.js";
import {
  PARTY_CODE_ALPHABET,
  PARTY_LAPS,
  PARTY_MAX_SEATS,
  PARTY_MIN_SEATS,
  PARTY_PAY,
  PARTY_TURN_MS,
  PARTY_VOTE_MS,
  partyCaseById,
  partySpots,
  type PartyEntry,
  type PartyMe,
  type PartyOutcome,
  type PartyStatus,
  type PartySummary,
  type PartyView,
} from "../shared/party.js";
import { PARTY_DEALS, type PartyDeal } from "./bounties.js";
import { answerFor, canPlantAt, nextSeat, payFor, tally, topicOpen } from "./party.js";
import { db, type Db } from "./storage.js";

// The mole bounty's storage. Every action is one transaction that only lands if the
// party is still as the action found it (its `version`), so two hunters pressing at once
// can never both take the same turn. Turns left too long, and votes never cast, are
// settled whenever anyone next looks at the party.

type PartyRow = typeof parties.$inferSelect;
type MemberRow = typeof partyMembers.$inferSelect;
type TurnRow = typeof partyTurns.$inferSelect;
type VoteRow = typeof partyVotes.$inferSelect;

export class PartyRefusal extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
const refuse = (status: number, message: string): never => {
  throw new PartyRefusal(status, message);
};

const GALA = "gala-purse";
const dealOf = (party: PartyRow): PartyDeal => PARTY_DEALS[party.caseId][party.variant];

function freshCode(): string {
  let code = "P-";
  for (let i = 0; i < 8; i++) code += PARTY_CODE_ALPHABET[randomInt(PARTY_CODE_ALPHABET.length)];
  return code;
}

async function partyByCode(code: string, q: Db = db): Promise<PartyRow | undefined> {
  return q.select().from(parties).where(eq(parties.code, code)).get();
}

async function membersOf(partyId: number, q: Db = db): Promise<MemberRow[]> {
  return q.select().from(partyMembers).where(eq(partyMembers.partyId, partyId)).orderBy(asc(partyMembers.seat)).all();
}

async function turnsOf(partyId: number, q: Db = db): Promise<TurnRow[]> {
  return q.select().from(partyTurns).where(eq(partyTurns.partyId, partyId)).orderBy(asc(partyTurns.n)).all();
}

async function votesOf(partyId: number, q: Db = db): Promise<VoteRow[]> {
  return q.select().from(partyVotes).where(eq(partyVotes.partyId, partyId)).all();
}

// Write the party's next state, but only if nobody changed it since it was read.
async function commit(q: Db, party: PartyRow, changes: Partial<PartyRow>): Promise<void> {
  const done = await q.update(parties)
    .set({ ...changes, version: party.version + 1 })
    .where(and(eq(parties.id, party.id), eq(parties.version, party.version)))
    .returning({ id: parties.id })
    .get();
  if (!done) refuse(409, "Someone else moved first. Have another look and try again.");
}

// --- Making and joining a party --------------------------------------------------------

export async function createParty(visitorId: string, name: string): Promise<string> {
  let failure: unknown = new Error("Could not make a party");
  for (let tries = 0; tries < 4; tries++) {
    const code = freshCode();
    try {
      await db.transaction(async (tx) => {
        const now = Date.now();
        const party = await tx.insert(parties).values({ code, caseId: GALA, createdAt: now }).returning().get();
        await tx.insert(partyMembers).values({ partyId: party.id, seat: 1, visitorId, name, joinedAt: now }).run();
      });
      return code;
    } catch (err) {
      failure = err; // a code that's already taken: draw again
    }
  }
  throw failure;
}

export async function partyExists(code: string): Promise<boolean> {
  return !!(await partyByCode(code));
}

export function joinParty(code: string, visitorId: string, name: string): Promise<void> {
  return db.transaction(async (tx) => {
    const party = (await partyByCode(code, tx)) ?? refuse(404, "No party has that code");
    const members = await membersOf(party.id, tx);
    if (members.some((m) => m.visitorId === visitorId)) return;
    if (party.status !== "lobby") refuse(409, "That party has already started");
    if (members.length >= PARTY_MAX_SEATS) refuse(409, "That party is full");
    const seat = Math.max(...members.map((m) => m.seat)) + 1;
    await tx.insert(partyMembers).values({ partyId: party.id, seat, visitorId, name, joinedAt: Date.now() }).run();
    await commit(tx, party, {});
  });
}

export function leaveParty(code: string, visitorId: string): Promise<void> {
  return db.transaction(async (tx) => {
    const party = (await partyByCode(code, tx)) ?? refuse(404, "No party has that code");
    const me = (await membersOf(party.id, tx)).find((m) => m.visitorId === visitorId) ?? refuse(404, "You're not in that party");
    if (party.status !== "lobby") refuse(409, "The round has started. See it through");
    if (me.seat === 1) refuse(409, "The host can't leave. Start the round, or let the invite go");
    await tx.delete(partyMembers).where(eq(partyMembers.id, me.id)).run();
    await commit(tx, party, {});
  });
}

export function removeSeat(code: string, visitorId: string, seat: number): Promise<void> {
  return db.transaction(async (tx) => {
    const party = (await partyByCode(code, tx)) ?? refuse(404, "No party has that code");
    const members = await membersOf(party.id, tx);
    if (members.find((m) => m.visitorId === visitorId)?.seat !== 1) refuse(403, "Only the host can do that");
    if (party.status !== "lobby") refuse(409, "The round has started");
    const target = members.find((m) => m.seat === seat && seat !== 1) ?? refuse(404, "Nobody is in that seat");
    await tx.delete(partyMembers).where(eq(partyMembers.id, target.id)).run();
    await commit(tx, party, {});
  });
}

// The host starts the round: the server deals a version of the case and picks the mole.
export function startParty(code: string, visitorId: string): Promise<void> {
  return db.transaction(async (tx) => {
    const party = (await partyByCode(code, tx)) ?? refuse(404, "No party has that code");
    const members = await membersOf(party.id, tx);
    if (members.find((m) => m.visitorId === visitorId)?.seat !== 1) refuse(403, "Only the host can do that");
    if (party.status !== "lobby") refuse(409, "The round has already started");
    if (members.length < PARTY_MIN_SEATS) refuse(409, `A round needs at least ${PARTY_MIN_SEATS} hunters`);
    const seats = members.map((m) => m.seat);
    await commit(tx, party, {
      status: "playing",
      variant: randomInt(PARTY_DEALS[party.caseId].length),
      moleSeat: seats[randomInt(seats.length)],
      turnSeat: Math.min(...seats),
      turnStartedAt: Date.now(),
    });
  });
}

// --- Turns ---------------------------------------------------------------------------

// Load the party for a turn: it must be playing and this hunter's turn.
async function forTurn(tx: Db, code: string, visitorId: string) {
  const party = (await partyByCode(code, tx)) ?? refuse(404, "No party has that code");
  const members = await membersOf(party.id, tx);
  const me = members.find((m) => m.visitorId === visitorId) ?? refuse(404, "You're not in that party");
  if (party.status !== "playing") refuse(409, "This round isn't taking turns");
  if (party.turnSeat !== me.seat) refuse(409, "It isn't your turn");
  return { party, members, me, turns: await turnsOf(party.id, tx) };
}

// After a turn: the next hunter's go, or the vote once every turn is taken.
function afterTurn(party: PartyRow, members: MemberRow[], now: number): Partial<PartyRow> {
  const taken = party.turnsTaken + 1;
  if (taken >= PARTY_LAPS * members.length) {
    return { turnsTaken: taken, status: "voting", turnSeat: null, turnStartedAt: null, voteEndsAt: now + PARTY_VOTE_MS };
  }
  return { turnsTaken: taken, turnSeat: nextSeat(members.map((m) => m.seat), party.turnSeat!), turnStartedAt: now };
}

const searchedSpots = (turns: TurnRow[]) => turns.filter((t) => t.kind === "search").map((t) => t.target!);
const realFinds = (turns: TurnRow[]) => turns.filter((t) => t.kind === "search" && t.fake === 0).map((t) => t.target!);

// Search a spot. The mole may plant the false clue instead: it is recorded and shown
// exactly as a real find would be.
export function searchSpot(code: string, visitorId: string, spot: string, plant: boolean): Promise<void> {
  return db.transaction(async (tx) => {
    const { party, members, me, turns } = await forTurn(tx, code, visitorId);
    const c = partyCaseById(party.caseId)!;
    if (!partySpots(c).some((s) => s.id === spot)) refuse(404, "Nothing to search there");
    const searched = searchedSpots(turns);
    if (searched.includes(spot)) refuse(409, "Someone has already searched there");
    const deal = dealOf(party);
    if (plant) {
      if (party.moleSeat !== me.seat) refuse(403, "Only the mole can plant a clue");
      if (party.planted) refuse(409, "You've already planted your clue");
      if (!canPlantAt(deal, spot, searched)) refuse(409, "That spot can't hide a plant. Try another");
    }
    const now = Date.now();
    await tx.insert(partyTurns).values({
      partyId: party.id, n: party.turnsTaken + 1, seat: me.seat, kind: "search", target: spot,
      text: plant ? deal.fake.text : deal.clues[spot], fake: plant ? 1 : 0, createdAt: now,
    }).run();
    await commit(tx, party, { ...afterTurn(party, members, now), ...(plant ? { planted: 1 } : {}) });
  });
}

export function askSuspect(code: string, visitorId: string, suspect: string, topic: string): Promise<void> {
  return db.transaction(async (tx) => {
    const { party, members, me, turns } = await forTurn(tx, code, visitorId);
    const c = partyCaseById(party.caseId)!;
    if (!topicOpen(c, suspect, topic, searchedSpots(turns))) refuse(404, "They won't talk about that yet");
    const answer = answerFor(dealOf(party), suspect, topic, realFinds(turns)) ?? refuse(404, "They won't talk about that yet");
    const now = Date.now();
    await tx.insert(partyTurns).values({
      partyId: party.id, n: party.turnsTaken + 1, seat: me.seat, kind: "ask", target: suspect, topic,
      text: answer.text, cracked: answer.cracked ? 1 : 0, createdAt: now,
    }).run();
    await commit(tx, party, afterTurn(party, members, now));
  });
}

// Ask to vote now. Once every hunter asks, the vote opens early.
export function setReady(code: string, visitorId: string, ready: boolean): Promise<void> {
  return db.transaction(async (tx) => {
    const party = (await partyByCode(code, tx)) ?? refuse(404, "No party has that code");
    const members = await membersOf(party.id, tx);
    const me = members.find((m) => m.visitorId === visitorId) ?? refuse(404, "You're not in that party");
    if (party.status !== "playing") refuse(409, "This round isn't taking turns");
    await tx.update(partyMembers).set({ ready: ready ? 1 : 0 }).where(eq(partyMembers.id, me.id)).run();
    const allReady = members.every((m) => (m.id === me.id ? ready : m.ready === 1));
    await commit(tx, party, allReady ? { status: "voting", turnSeat: null, turnStartedAt: null, voteEndsAt: Date.now() + PARTY_VOTE_MS } : {});
  });
}

export function castVote(code: string, visitorId: string, suspect: string, mole: number | null): Promise<void> {
  return db.transaction(async (tx) => {
    const party = (await partyByCode(code, tx)) ?? refuse(404, "No party has that code");
    const members = await membersOf(party.id, tx);
    const me = members.find((m) => m.visitorId === visitorId) ?? refuse(404, "You're not in that party");
    if (party.status !== "voting") refuse(409, "The vote isn't open");
    const c = partyCaseById(party.caseId)!;
    if (!c.suspects.some((s) => s.id === suspect)) refuse(404, "No such suspect");
    if (mole !== null && (mole === me.seat || !members.some((m) => m.seat === mole))) refuse(404, "No such hunter");
    const votes = await votesOf(party.id, tx);
    if (votes.some((v) => v.seat === me.seat)) refuse(409, "You've already voted");
    const now = Date.now();
    await tx.insert(partyVotes).values({ partyId: party.id, seat: me.seat, suspect, mole, createdAt: now }).run();
    if (votes.length + 1 >= members.length) {
      await finishRound(tx, party, members, [...votes, { seat: me.seat, suspect, mole } as VoteRow], now);
    } else {
      await commit(tx, party, {});
    }
  });
}

// --- Settling: timeouts, the count and the pay ------------------------------------------

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

async function finishRound(tx: Db, party: PartyRow, members: MemberRow[], votes: Pick<VoteRow, "seat" | "suspect" | "mole">[], now: number) {
  const deal = dealOf(party);
  const moleSeat = party.moleSeat!;
  const result = tally(deal.culprit, moleSeat, votes);
  const owed = payFor(members.map((m) => m.seat), moleSeat, result.honestWin, result.unmasked);
  const day = dayOf(now);
  const pay: PartyOutcome["pay"] = [];
  for (const m of members) {
    const paidToday = (await tx.select({ n: sql<number>`count(*)` })
      .from(partyClaims)
      .where(and(eq(partyClaims.visitorId, m.visitorId), eq(partyClaims.day, day), gt(partyClaims.amount, 0)))
      .get())?.n ?? 0;
    const capped = paidToday >= PARTY_PAY.roundsPerDay;
    const amount = capped ? 0 : owed.get(m.seat) ?? 0;
    await tx.insert(partyClaims).values({ partyId: party.id, visitorId: m.visitorId, amount, day, createdAt: now }).run();
    if (amount > 0) await tx.update(players).set({ credits: sql`${players.credits} + ${amount}` }).where(eq(players.visitorId, m.visitorId)).run();
    pay.push({ seat: m.seat, amount, capped });
  }
  const planted = (await turnsOf(party.id, tx)).find((t) => t.fake === 1);
  const outcome: PartyOutcome = {
    culprit: deal.culprit,
    votes: members.map((m) => {
      const v = votes.find((x) => x.seat === m.seat);
      return { seat: m.seat, suspect: v?.suspect ?? null, mole: v?.mole ?? null };
    }),
    named: result.named,
    honestWin: result.honestWin,
    moleSeat,
    unmasked: result.unmasked,
    plantedEntry: planted?.n ?? null,
    outro: deal.outro,
    pay,
  };
  await commit(tx, party, { status: "done", voteEndsAt: null, result: JSON.stringify(outcome) });
}

// Pass turns left too long and close a vote that has run out of time. Called before any
// look at the party, so nobody waits on a hunter who walked away.
export async function settleParty(code: string, now = Date.now()): Promise<void> {
  const party = await partyByCode(code);
  if (!party) return;
  const due =
    (party.status === "playing" && party.turnStartedAt !== null && now - party.turnStartedAt >= PARTY_TURN_MS) ||
    (party.status === "voting" && party.voteEndsAt !== null && now >= party.voteEndsAt);
  if (!due) return;
  try {
    await db.transaction(async (tx) => {
      const fresh = (await partyByCode(code, tx))!;
      const members = await membersOf(fresh.id, tx);
      if (fresh.status === "playing") {
        let state = { ...fresh };
        const changes: Partial<PartyRow> = {};
        while (state.status === "playing" && now - state.turnStartedAt! >= PARTY_TURN_MS) {
          await tx.insert(partyTurns).values({ partyId: fresh.id, n: state.turnsTaken + 1, seat: state.turnSeat!, kind: "pass", createdAt: now }).run();
          const next = afterTurn(state, members, state.turnStartedAt! + PARTY_TURN_MS);
          Object.assign(changes, next);
          state = { ...state, ...next };
        }
        if (changes.status === "voting") changes.voteEndsAt = now + PARTY_VOTE_MS;
        await commit(tx, fresh, changes);
      } else if (fresh.status === "voting" && now >= fresh.voteEndsAt!) {
        await finishRound(tx, fresh, members, await votesOf(fresh.id, tx), now);
      }
    });
  } catch (err) {
    if (!(err instanceof PartyRefusal)) throw err; // someone else settled it first
  }
}

// --- What hunters see -------------------------------------------------------------------

export async function partyVersion(code: string): Promise<number | null> {
  return (await db.select({ version: parties.version }).from(parties).where(eq(parties.code, code)).get())?.version ?? null;
}

// The party as one hunter sees it: the same for the mole as for everyone else. Someone
// who isn't in the party sees who is, and nothing of the case.
export async function partyView(code: string, visitorId: string): Promise<PartyView | null> {
  const party = await partyByCode(code);
  if (!party) return null;
  const members = await membersOf(party.id);
  const you = members.find((m) => m.visitorId === visitorId)?.seat ?? null;
  const votes = party.status === "voting" ? await votesOf(party.id) : [];
  const turns = you !== null ? await turnsOf(party.id) : [];
  const notebook: PartyEntry[] = turns.map((t) =>
    t.kind === "search"
      ? { n: t.n, seat: t.seat, kind: "search", spot: t.target!, text: t.text! }
      : t.kind === "ask"
        ? { n: t.n, seat: t.seat, kind: "ask", suspect: t.target!, topic: t.topic!, text: t.text!, cracked: t.cracked === 1 }
        : { n: t.n, seat: t.seat, kind: "pass" });
  return {
    code: party.code,
    caseId: party.caseId,
    status: party.status as PartyStatus,
    version: party.version,
    seats: members.map((m) => ({ seat: m.seat, name: m.name, host: m.seat === 1, ready: m.ready === 1, voted: votes.some((v) => v.seat === m.seat) })),
    you,
    turnSeat: party.turnSeat,
    turnEndsAt: party.turnStartedAt !== null ? party.turnStartedAt + PARTY_TURN_MS : null,
    turnsTaken: party.turnsTaken,
    turnsTotal: PARTY_LAPS * members.length,
    voteEndsAt: party.voteEndsAt,
    notebook,
    outcome: you !== null && party.result ? (JSON.parse(party.result) as PartyOutcome) : null,
  };
}

// This hunter's own seat and role. Only ever sent to the hunter it belongs to.
export async function partyMe(code: string, visitorId: string): Promise<PartyMe | null> {
  const party = await partyByCode(code);
  if (!party) return null;
  const me = (await membersOf(party.id)).find((m) => m.visitorId === visitorId);
  if (!me) return null;
  const mole = party.moleSeat === me.seat && party.status !== "lobby";
  return {
    seat: me.seat,
    mole,
    canPlant: mole && party.status === "playing" && party.planted === 0,
    culprit: mole ? dealOf(party).culprit : null,
  };
}

// The parties this hunter is in that are still going, for the start menu's "your turn".
export async function partiesOf(visitorId: string): Promise<PartySummary[]> {
  const mine = await db.select({ partyId: partyMembers.partyId, seat: partyMembers.seat })
    .from(partyMembers)
    .where(eq(partyMembers.visitorId, visitorId))
    .all();
  if (mine.length === 0) return [];
  const rows = await db.select().from(parties)
    .where(and(inArray(parties.id, mine.map((m) => m.partyId)), ne(parties.status, "done")))
    .all();
  const out: PartySummary[] = [];
  for (const p of rows) {
    const seats = (await membersOf(p.id)).length;
    const seat = mine.find((m) => m.partyId === p.id)!.seat;
    const voted = p.status === "voting" ? (await votesOf(p.id)).some((v) => v.seat === seat) : false;
    out.push({ code: p.code, status: p.status as PartyStatus, yourTurn: (p.status === "playing" && p.turnSeat === seat) || (p.status === "voting" && !voted), seats });
  }
  return out;
}
