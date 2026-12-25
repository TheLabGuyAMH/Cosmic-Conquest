import { test, before, beforeEach, afterEach, after, mock, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "fs";
import { rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import express from "express";
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import { BOUNTIES, bountyById, cluesNeeded } from "../shared/game.js";
import type { StandoffState } from "./standoff.js";

const dbDir = mkdtempSync(path.join(tmpdir(), "cosmic-conquest-test-"));
process.env.DATABASE_PATH = path.join(dbDir, "test.db");
process.env.AUDIO_DIR = path.join(dbDir, "voice");
for (const f of ["arcade/heart-of-luna/call.mp3", "arcade/heart-of-luna/wrap.mp3", "host/intro-tune/line.mp3", "briefing/red-sands/line.mp3", "testimony/saturn-orrery/tuttle--night.mp3", "clue/red-sands/telegram.mp3", "taunt/red-sands/line.mp3", "taunt/heart-of-luna/line.mp3", "outro/heart-of-luna/line.mp3", "aurora/broadcast/line.mp3", "aurelia/tower/lilies.mp3", "testimony/saturn-orrery/ashgrove--money.mp3", "breakthrough/saturn-orrery/breakthrough-1.mp3", "clue/venus-fog/case.mp3", "clue/venus-fog/bandstand.mp3"]) {
  mkdirSync(path.dirname(path.join(dbDir, "voice", f)), { recursive: true });
  writeFileSync(path.join(dbDir, "voice", f), "fake mp3");
}
process.env.SHOWDOWN_MIN_MS = "800"; // shorter than the real 1.5 s, long enough to test reliably

let server: Server;
let base: string;
let resetLimits: () => void;

before(async () => {
  // Import after DATABASE_PATH is set so storage opens the temp database.
  const { registerRoutes } = await import("./routes.js");
  const app = express();
  app.use(express.json());
  server = createServer(app);
  registerRoutes(app);
  // The suite plays many more bounties than one visitor would in 15 minutes.
  const { gameLimiter, clueLimiter, apiLimiter, codeLimiter, arcadeLimiter, partyLimiter, partyJoinLimiter } = await import("./middleware.js");
  resetLimits = () => {
    for (const limiter of [gameLimiter, clueLimiter, apiLimiter, codeLimiter, arcadeLimiter, partyLimiter, partyJoinLimiter]) limiter.resetKey("127.0.0.1");
  };
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

beforeEach(() => resetLimits?.());

after(async () => {
  server.close();
  // Windows will not delete a database file that is still open.
  (await import("./storage.js")).closeDb();
  await rm(dbDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

// Advance only the duel's dates. The server stores new Date() and checks Date.now(),
// so both must agree. HTTP, SQLite and the database retry test keep their real timers.
// All cases share the database. A later duel must sort after earlier wins in the Guild Wire.
let lastDuelTime = 0;
let duelClock: TestContext["mock"]["timers"] | undefined;
function advanceDuel(ms: number) {
  if (!duelClock) {
    duelClock = mock.timers;
    duelClock.enable({ apis: ["Date"], now: Math.max(Date.now(), lastDuelTime + 1) });
  }
  duelClock.tick(ms);
}

afterEach(() => {
  if (!duelClock) return;
  lastDuelTime = Date.now();
  duelClock.reset();
  duelClock = undefined;
});

function post(url: string, body: unknown, cookie?: string) {
  // replayDuelOpen compares the new showdown time strictly against the original claim.
  if (url.endsWith("/replay")) duelClock?.tick(1);
  return fetch(base + url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const visitorOf = (cookie: string) => cookie.split("=")[1];

// Contracts open in order: mark every earlier contract as collected (no reward, so
// credit checks stay about the bounty under test).
async function unlock(bountyId: string, cookie: string) {
  const { bountyById } = await import("../shared/game.js");
  const { claimBounty } = await import("./gameStorage.js");
  for (const id of bountyById(bountyId)?.requires ?? []) {
    await unlock(id, cookie);
    await claimBounty(visitorOf(cookie), id, 0);
  }
}

// Play a bounty the honest way: search every spot, decode coded clues, name the suspect.
async function investigate(bountyId: string, cookie: string) {
  await unlock(bountyId, cookie);
  const { CLUES, secretFor } = await import("./bounties.js");
  const { caseRun } = await import("./gameStorage.js");
  // This run's codes: a replay can change a lock's combination or a chart's square.
  const run = await caseRun(visitorOf(cookie), bountyId);
  const clues = Object.keys(CLUES[bountyId]).map((clueId) => [clueId, secretFor(bountyId, clueId, run)!] as const);
  for (const [clueId] of clues) await post(`/api/bounties/${bountyId}/clues/${clueId}/search`, {}, cookie);
  // Puzzles last, once everything they depend on is found
  for (const [clueId, clue] of clues) {
    const url = `/api/bounties/${bountyId}/clues/${clueId}`;
    const res = clue.key !== undefined ? await post(`${url}/decode`, { key: clue.key }, cookie)
      : clue.code !== undefined ? await post(`${url}/unlock`, { code: clue.code }, cookie)
      : null;
    if (res) assert.equal((await res.json()).correct, true, `${bountyId}/${clueId}`);
  }
  // Catch every lie with the first clue that exposes it (this run's testimony: a replay can change it)
  const { testimonyFor } = await import("./bounties.js");
  for (const [suspect, topics] of Object.entries(testimonyFor(bountyId, run) ?? {})) {
    for (const [topic, said] of Object.entries(topics)) {
      if (!said.breakthrough) continue;
      const res = await post(`/api/bounties/${bountyId}/suspects/${suspect}/ask/${topic}/present`, { clue: said.caughtBy![0] }, cookie);
      const body = await res.json();
      assert.equal(body.correct, true, `${bountyId}/${suspect}/${topic} ${res.status} ${JSON.stringify(body)}`);
    }
  }
}

// The first piece of evidence that proves the case (server-only answer key).
async function proofFor(bountyId: string): Promise<string> {
  const { BOUNTY_SOLUTIONS } = await import("./bounties.js");
  return BOUNTY_SOLUTIONS[bountyId].proof[0];
}

// A full accusation body: one proof, or one from each group on two-question cases.
// `proof` (if given) is kept, and the second answer comes from the other group.
async function evidenceFor(bountyId: string, proof?: string): Promise<{ proof: string; proof2?: string }> {
  const { BOUNTY_SOLUTIONS } = await import("./bounties.js");
  const sol = BOUNTY_SOLUTIONS[bountyId];
  if (!sol.proofGroups) return { proof: proof ?? sol.proof[0] };
  const [a, b] = sol.proofGroups;
  if (proof === undefined) return { proof: a[0], proof2: b[0] };
  return { proof, proof2: a.includes(proof) ? b[0] : a[0] };
}

async function solve(bountyId: string, suspect: string, cookie: string) {
  await investigate(bountyId, cookie);
  await post(`/api/bounties/${bountyId}/accuse`, { suspect, ...(await evidenceFor(bountyId)) }, cookie);
  await winDuel(bountyId, cookie);
  return post(`/api/bounties/${bountyId}/claim`, { suspect }, cookie);
}

// A line of dialogue as it appears inside JSON (and in a .ts source file): quotes escaped.
const quoted = (text: string) => JSON.stringify(text).slice(1, -1);

const progressOf = async (bountyId: string, cookie: string) =>
  (await fetch(`${base}/api/bounties/${bountyId}/progress`, { headers: { Cookie: cookie } })).json();

// Where this run has a Standoff, play it out (the first card in hand each turn, by its place,
// since a card face down in the fog has no name) so the
// draw can open. Returns how it ended, or undefined where there was none.
async function finishStandoff(bountyId: string, cookie: string): Promise<string | undefined> {
  for (let plays = 0; plays < 12; plays++) {
    const { standoff } = await progressOf(bountyId, cookie);
    if (!standoff || standoff.outcome) return standoff?.outcome;
    const res = await post(`/api/bounties/${bountyId}/standoff/play`, { slot: 0, turn: standoff.turn }, cookie);
    assert.equal(res.status, 200, `${bountyId} standoff play`);
  }
  assert.fail(`${bountyId} standoff never ended`);
}

// The server pays only after it has recorded a shot inside the draw window.
async function winDuel(bountyId: string, cookie: string) {
  await finishStandoff(bountyId, cookie);
  let draw = await post(`/api/bounties/${bountyId}/draw`, {}, cookie);
  if (draw.status === 409) {
    advanceDuel(850);
    draw = await post(`/api/bounties/${bountyId}/draw`, {}, cookie);
  }
  assert.equal(draw.status, 200, `${bountyId} draw`);
  advanceDuel(130); // a human hand; faster than 100 ms counts as a miss
  const shot = await post(`/api/bounties/${bountyId}/shot`, {}, cookie);
  assert.equal(shot.status, 200, `${bountyId} shot`);
  assert.equal((await shot.json()).won, true);
}

function cookieOf(res: Response): string {
  const raw = res.headers.get("set-cookie");
  assert.ok(raw, "expected a visitor cookie");
  return raw.split(";")[0];
}

test("server sets createdAt and ignores client-supplied value", async () => {
  const res = await post("/api/postcards", {
    visitorName: "Tester",
    destination: "Mars",
    message: "Hello",
    createdAt: "1970-01-01T00:00:00.000Z",
  });
  assert.equal(res.status, 201);
  const card = await res.json();
  assert.notEqual(card.createdAt, "1970-01-01T00:00:00.000Z");
  assert.ok(Date.now() - Date.parse(card.createdAt) < 60_000);
});

test("visitor log never exposes visitor IDs (they are vote cookies)", async () => {
  const res = await post("/api/visitors", {
    visitorId: "spoofed",
    visitorName: "Explorer #1234",
    world: "Astro Diner",
    action: "arrived at",
  });
  assert.equal(res.status, 201);
  assert.equal("visitorId" in (await res.json()), false);

  const list = await (await fetch(base + "/api/visitors")).json();
  assert.ok(list.length > 0);
  for (const row of list) assert.equal("visitorId" in row, false);
});

test("one vote per visitor cookie; body visitorId is ignored", async () => {
  const created = await post("/api/predictions", { visitorName: "T", prediction: "Jetpacks" });
  const { id } = await created.json();

  const first = await post(`/api/predictions/${id}/vote`, {});
  assert.equal(first.status, 200);
  assert.equal((await first.json()).votes, 1);
  const cookie = cookieOf(first);

  const again = await post(`/api/predictions/${id}/vote`, { visitorId: "someone-else" }, cookie);
  assert.equal(again.status, 409);

  const other = await post(`/api/predictions/${id}/vote`, {});
  assert.equal(other.status, 200);
  assert.equal((await other.json()).votes, 2);
});

test("voting on a missing item is 404; malformed id is 400", async () => {
  assert.equal((await post("/api/menu-items/999999/vote", {})).status, 404);
  assert.equal((await post("/api/menu-items/12abc/vote", {})).status, 400);
});

test("rejects over-length input", async () => {
  const res = await post("/api/menu-items", {
    visitorName: "T",
    dishName: "x".repeat(101),
    description: "d",
  });
  assert.equal(res.status, 400);
});

test("a malformed visitor cookie is replaced, not a 500", async () => {
  const res = await fetch(base + "/api/postcards", { headers: { Cookie: "rf_vid=%E0%A4%A" } });
  assert.equal(res.status, 200);
  assert.match(cookieOf(res), /^rf_vid=[0-9a-f-]{36}$/);
});

function send(method: string, url: string, body: unknown, cookie?: string) {
  return fetch(base + url, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });
}

test("game: full bounty loop — accuse, claim once, buy, equip, leaderboard", async () => {
  // A new visitor gets a default profile without creating anything
  const start = await fetch(base + "/api/player");
  const cookie = cookieOf(start);
  const fresh = await start.json();
  assert.equal(fresh.credits, 0);
  assert.equal(fresh.suit, "silver");
  assert.equal("visitorId" in fresh, false);

  // Can't accuse before finding clues, or collect before accusing
  assert.equal((await post("/api/bounties/heart-of-luna/accuse", { suspect: "cookie", proof: "dome" }, cookie)).status, 409);
  assert.equal((await post("/api/bounties/heart-of-luna/claim", { suspect: "cookie" }, cookie)).status, 409);
  await investigate("heart-of-luna", cookie);

  // Wrong and right accusations
  const wrong = await post("/api/bounties/heart-of-luna/accuse", { suspect: "vela", proof: "dome" }, cookie);
  assert.deepEqual(await wrong.json(), { correct: false });
  const right = await (await post("/api/bounties/heart-of-luna/accuse", { suspect: "cookie", proof: "dome" }, cookie)).json();
  assert.equal(right.correct, true);
  assert.match(right.showdown.opponent, /Cookie/); // revealed only after a correct accusation

  // Claims: wrong suspect refused, right one paid exactly once
  assert.equal((await post("/api/bounties/heart-of-luna/claim", { suspect: "gearhart" }, cookie)).status, 422);
  // Too soon after naming him: the showdown can't be over yet
  assert.equal((await post("/api/bounties/heart-of-luna/claim", { suspect: "cookie" }, cookie)).status, 409);
  advanceDuel(850);
  const waited = await post("/api/bounties/heart-of-luna/claim", { suspect: "cookie" }, cookie);
  assert.equal(waited.status, 409);
  assert.match((await waited.json()).error, /Win the showdown first/);
  await winDuel("heart-of-luna", cookie);
  const paid = await post("/api/bounties/heart-of-luna/claim", { suspect: "cookie" }, cookie);
  assert.equal(paid.status, 200);
  const afterClaim = await paid.json();
  assert.equal(afterClaim.credits, 500);
  assert.deepEqual(afterClaim.completedBounties, ["heart-of-luna"]);
  assert.equal((await post("/api/bounties/heart-of-luna/claim", { suspect: "cookie" }, cookie)).status, 409);

  // Unavailable / unknown bounties
  assert.equal((await post("/api/bounties/nope/claim", { suspect: "x" }, cookie)).status, 404);
  assert.equal((await post("/api/bounties/nope/accuse", { suspect: "x", proof: "y" }, cookie)).status, 404);

  // The name shown before the first action is the one that got saved
  assert.equal(afterClaim.callsign, fresh.callsign);
  assert.match(fresh.callsign, /^Hunter #\d{4}$/);

  // Empty updates are rejected (and don't create anything)
  assert.equal((await send("PATCH", "/api/player", {}, cookie)).status, 400);

  // Can't wear a suit you don't own
  assert.equal((await send("PATCH", "/api/player", { suit: "gold" }, cookie)).status, 403);

  // Shop: buy, can't double-buy; unknown items can't be bought
  const gun = await post("/api/shop/raygun/buy", {}, cookie);
  assert.equal(gun.status, 200);
  assert.equal((await gun.json()).credits, 200);
  assert.equal((await post("/api/shop/raygun/buy", {}, cookie)).status, 409);
  assert.equal((await post("/api/shop/moon-boots/buy", {}, cookie)).status, 404);

  // Suits: buying one puts it on; can't afford the gold one after that
  const red = await (await post("/api/shop/suit-red/buy", {}, cookie)).json();
  assert.equal(red.credits, 50);
  assert.equal(red.suit, "red");
  assert.equal((await post("/api/shop/suit-gold/buy", {}, cookie)).status, 402);

  // Switch between owned suits
  assert.equal((await (await send("PATCH", "/api/player", { suit: "silver" }, cookie)).json()).suit, "silver");
  assert.equal((await (await send("PATCH", "/api/player", { suit: "red" }, cookie)).json()).suit, "red");

  // Can't afford anything with no credits
  const broke = cookieOf(await fetch(base + "/api/player"));
  assert.equal((await post("/api/shop/raygun/buy", {}, broke)).status, 402);

  // Callsign + the free suit
  const renamed = await send("PATCH", "/api/player", { callsign: "  Spike  ", suit: "silver" }, cookie);
  const renamedProfile = await renamed.json();
  assert.equal(renamedProfile.callsign, "Spike");
  assert.equal(renamedProfile.suit, "silver");
  assert.equal((await send("PATCH", "/api/player", { callsign: "x".repeat(25) }, cookie)).status, 400);

  // Leaderboard shows the hunter, never their visitor id
  const board = await (await fetch(base + "/api/leaderboard")).json();
  const entry = board.find((e: { callsign: string }) => e.callsign === "Spike");
  // (one wrong accusation before collecting: no Clean Case)
  assert.deepEqual(entry, { callsign: "Spike", earned: 500, bounties: 1, cleanCount: 0, starred: false });
});

test("game: a buying spree never spends more than the balance", async () => {
  const start = await fetch(base + "/api/player");
  const cookie = cookieOf(start);
  await solve("heart-of-luna", "cookie", cookie); // 500 credits
  const results = await Promise.all([1, 2, 3].map(() => post("/api/shop/raygun/buy", {}, cookie)));
  const profile = await (await fetch(base + "/api/player", { headers: { Cookie: cookie } })).json();
  assert.equal(results.filter((r) => r.status === 200).length, 1); // bought once
  assert.equal(profile.credits, 200);
  assert.deepEqual(profile.owned, ["raygun"]);
});

test("game: the culprit is not in the shared (browser) bounty data", async () => {
  const { BOUNTIES } = await import("../shared/game.js");
  const shipped = JSON.stringify(BOUNTIES);
  assert.equal(/spatula blaster|lock-up|never take me alive|stamp-blaster|properly filed|Nobody catches|Venus lock-up|understand them|Titan lock-up|dives deepest|harpoon|coralie-showdown/.test(shipped), false);
});

test("game: star map counts hunters per fragment, once each", async () => {
  const lunar = (m: { fragments: { id: string; hunters: number }[] }) =>
    m.fragments.find((f) => f.id === "lunar-quadrant")!.hunters;
  const before = await (await fetch(base + "/api/star-map")).json();
  assert.equal(before.total, 12);

  const cookie = cookieOf(await fetch(base + "/api/player"));
  await solve("heart-of-luna", "cookie", cookie);
  await post("/api/bounties/heart-of-luna/claim", { suspect: "cookie" }, cookie); // 409, not counted twice

  const after = await (await fetch(base + "/api/star-map")).json();
  assert.equal(lunar(after), lunar(before) + 1);
  assert.equal(after.searchers, before.searchers + 1);
  assert.deepEqual(Object.keys(after).sort(), ["fragments", "searchers", "total"]);
});

test("game: star map fragments have unique ids and numbers within the map", async () => {
  const { MAP_FRAGMENTS, STAR_MAP_SIZE } = await import("../shared/game.js");
  const numbers = MAP_FRAGMENTS.map((f) => f.number);
  assert.equal(new Set(numbers).size, numbers.length);
  assert.equal(new Set(MAP_FRAGMENTS.map((f) => f.id)).size, MAP_FRAGMENTS.length);
  for (const n of numbers) assert.ok(Number.isInteger(n) && n >= 1 && n <= STAR_MAP_SIZE);
});

test("game: Mars bounty pays 800 to the right suspect and turns up fragment II", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  await investigate("red-sands", cookie);
  assert.deepEqual(await (await post("/api/bounties/red-sands/accuse", { suspect: "venn", proof: "crates" }, cookie)).json(), { correct: false });
  // (clues first, then the accusations)
  const right = await (await post("/api/bounties/red-sands/accuse", { suspect: "quill", proof: "telegram" }, cookie)).json();
  assert.equal(right.showdown.scene, "./game/showdown-street-mars.webp");
  const resumed = await (await fetch(base + "/api/bounties/red-sands/progress", { headers: { Cookie: cookie } })).json();
  assert.equal(resumed.accused.suspect, "quill"); // lets a refresh go back to the duel
  await winDuel("red-sands", cookie);
  const paid = await (await post("/api/bounties/red-sands/claim", { suspect: "quill" }, cookie)).json();
  assert.equal(paid.credits, 800);
  const map = await (await fetch(base + "/api/star-map")).json();
  assert.ok(map.fragments.find((f: { id: string; hunters: number }) => f.id === "martian-quadrant").hunters >= 1);
});

test("game: clues come from the server; the ring comes from searching; the telegram needs the right key", async () => {
  const { shiftLetters } = await import("../shared/game.js");
  const start = await fetch(base + "/api/player");
  const cookie = cookieOf(start);
  assert.deepEqual((await start.json()).items, []);
  await unlock("red-sands", cookie);
  const decode = (key: number) => post("/api/bounties/red-sands/clues/telegram/decode", { key }, cookie);

  // No ring yet: can't decode, and searching the telegram only shows the code
  assert.equal((await decode(2)).status, 403);
  const coded = await (await post("/api/bounties/red-sands/clues/telegram/search", {}, cookie)).json();
  assert.ok(coded.coded && coded.text === undefined);
  assert.match(shiftLetters(coded.coded, -2), /CANNED SUNSHINE/);

  // Searching Sprinkles hands over the ring (once)
  const sprinkles = await (await post("/api/bounties/red-sands/clues/sprinkles/search", {}, cookie)).json();
  assert.match(sprinkles.text, /decoder ring/);
  await post("/api/bounties/red-sands/clues/sprinkles/search", {}, cookie);
  assert.deepEqual((await (await fetch(base + "/api/player", { headers: { Cookie: cookie } })).json()).items, ["decoder-ring"]);

  // Wrong key, then the right one
  assert.deepEqual(await (await decode(3)).json(), { correct: false });
  const right = await (await decode(2)).json();
  assert.equal(right.correct, true);
  assert.match(right.text, /CANNED SUNSHINE/);

  // Progress survives a refresh
  const progress = await (await fetch(base + "/api/bounties/red-sands/progress", { headers: { Cookie: cookie } })).json();
  assert.deepEqual(Object.keys(progress.found).sort(), ["sprinkles", "telegram"]);
  assert.equal(progress.accused, undefined);

  // Unknown spots and bounties
  assert.equal((await post("/api/bounties/red-sands/clues/nope/search", {}, cookie)).status, 404);
  assert.equal((await post("/api/bounties/nope/clues/pad/search", {}, cookie)).status, 404);
});

test("game: no clue text or puzzle answer ships to the browser", async () => {
  const { BOUNTIES } = await import("../shared/game.js");
  const { CLUES } = await import("./bounties.js");
  const shipped = JSON.stringify(BOUNTIES);
  for (const clues of Object.values(CLUES)) {
    for (const { text } of Object.values(clues)) assert.equal(shipped.includes(text), false, text.slice(0, 40));
  }
  const { TESTIMONY } = await import("./bounties.js");
  for (const suspects of Object.values(TESTIMONY)) {
    for (const topics of Object.values(suspects)) {
      for (const said of Object.values(topics)) {
        assert.equal(shipped.includes(said.text), false, said.text.slice(0, 40));
        if (said.breakthrough) assert.equal(shipped.includes(said.breakthrough.text), false);
      }
    }
  }
  assert.equal(/caughtBy/.test(shipped), false);
  assert.equal(/"key"|"code"|"needs"/.test(shipped), false);
  const { shiftLetters } = await import("../shared/game.js");
  const tele = CLUES["red-sands"].telegram;
  assert.equal(shipped.includes(shiftLetters(tele.text, tele.key!).slice(0, 20)), false, "coded text ships");
});

test("game: every hotspot has server clue text, and coded clues have a key", async () => {
  const { BOUNTIES, onChart } = await import("../shared/game.js");
  const { CLUES, TESTIMONY } = await import("./bounties.js");
  for (const b of BOUNTIES.filter((b) => b.interviews)) {
    const clueIds = b.locations!.flatMap((l) => l.clues.map((c) => c.id));
    const said = TESTIMONY[b.id] ?? {};
    const shared = b.interviews!.flatMap((i) => i.topics.map((t) => `${i.suspect}/${t.id}`)).sort();
    const server = Object.entries(said).flatMap(([s, ts]) => Object.keys(ts).map((t) => `${s}/${t}`)).sort();
    assert.deepEqual(shared, server, `${b.id} topics`);
    for (const i of b.interviews!) for (const t of i.topics) if (t.after) assert.ok(clueIds.includes(t.after), `${b.id} after ${t.after}`);
    const lies = Object.values(said).flatMap((ts) => Object.values(ts)).filter((x) => x.breakthrough);
    assert.deepEqual(lies.map((l) => l.breakthrough!.id).sort(), [...(b.breakthroughs ?? [])].sort(), `${b.id} breakthroughs`);
    for (const id of b.breakthroughs ?? []) assert.ok(!clueIds.includes(id), `${b.id}: ${id} clashes with a clue id`);
    for (const l of lies) {
      for (const c of l.caughtBy!) assert.ok(clueIds.includes(c), `${b.id} caughtBy ${c}`);
    }
  }
  for (const b of BOUNTIES.filter((b) => b.locations)) {
    const shared = b.locations!.flatMap((l) => l.clues);
    assert.deepEqual(shared.map((c) => c.id).sort(), Object.keys(CLUES[b.id] ?? {}).sort(), b.id);
    for (const c of shared) {
      assert.equal(Boolean(c.cipher), CLUES[b.id][c.id].key !== undefined, `${b.id}/${c.id} cipher`);
      assert.equal(Boolean(c.lock || c.chart), CLUES[b.id][c.id].code !== undefined, `${b.id}/${c.id} lock or chart`);
      if (c.lock) assert.equal(c.lock.dials, CLUES[b.id][c.id].code!.length, `${b.id}/${c.id} dials`);
      if (c.chart) {
        assert.ok(onChart(c.chart, CLUES[b.id][c.id].code!), `${b.id}/${c.id} square`);
        for (const cell of [...c.chart.deep, ...c.chart.lit, ...c.chart.marks.map((m) => m.cell)]) {
          assert.ok(onChart(c.chart, cell), `${b.id}/${c.id} ${cell}`);
        }
      }
      for (const need of CLUES[b.id][c.id].needs ?? []) assert.ok(CLUES[b.id][need], `${b.id}/${c.id} needs ${need}`);
    }
  }
});

test("game: hunter rank and the telegram cipher", async () => {
  const { hunterRank, rankLine, chartLine, duelPress, shiftLetters, bountyById } = await import("../shared/game.js");
  assert.equal(hunterRank(0).title, "Greenhorn");
  assert.deepEqual(hunterRank(1), { title: "Deputy", next: { title: "Marshal", needed: 1 } });
  assert.equal(hunterRank(99).next, undefined);
  assert.equal(rankLine(0, 5), "1 more bounty to Deputy");
  assert.equal(rankLine(4, 5), "1 contract left on this chart.");
  assert.match(rankLine(5, 5)!, /Act I charted/);
  assert.equal(chartLine(0, 5), "0 of 5 on this chart.");
  assert.equal(chartLine(4, 5), "4 of 5 on this chart.");
  assert.equal(chartLine(5, 5), "Act I charted. 5 of 5 on this chart.");
  assert.equal(chartLine(9, 5), "Act I charted. 5 of 5 on this chart.");
  const pardoned = duelPress("waiting", true, 0, 500);
  assert.equal(pardoned.state, "steady");
  assert.equal(pardoned.pardon, false);
  assert.equal(duelPress("steady", false, 0, 500).state, "early");
  assert.equal(duelPress("waiting", false, 0, 500).state, "early");
  assert.equal(duelPress("draw", false, 400, 500).won, true);
  assert.equal(duelPress("draw", false, 600, 500).state, "slow");
  assert.equal(shiftLetters(shiftLetters("RAIN-MAKERS, Q.", 2), -2), "RAIN-MAKERS, Q.");
  assert.equal(shiftLetters("XYZ", 2), "ZAB");
  const { CLUES } = await import("./bounties.js");
  assert.ok(bountyById("red-sands")!.locations!.flatMap((l) => l.clues).some((c) => c.cipher));
  const tele = CLUES["red-sands"].telegram;
  assert.equal(shiftLetters(shiftLetters(tele.text, tele.key!), -tele.key!), tele.text);
});

test("game: Venus locker opens only with all three scraps found and the right combination", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  await unlock("venus-fog", cookie);
  const tryCode = (code: string) => post("/api/bounties/venus-fog/clues/locker/unlock", { code }, cookie);
  const search = (id: string) => post(`/api/bounties/venus-fog/clues/${id}/search`, {}, cookie);

  assert.deepEqual(await (await search("locker")).json(), { locked: true });
  assert.equal((await tryCode("418")).status, 409); // no scraps yet
  await search("case");
  await search("keys");
  assert.equal((await tryCode("418")).status, 409); // still missing one
  await search("orchids");
  assert.equal((await tryCode("12a")).status, 400);
  assert.deepEqual(await (await tryCode("841")).json(), { correct: false });
  const open = await (await tryCode("418")).json();
  assert.equal(open.correct, true);
  assert.match(open.text, /Star of Venus/);
});

test("game: Venus bounty pays 1200 and turns up fragment III", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  const paid = await solve("venus-fog", "vance", cookie);
  assert.equal(paid.status, 200);
  assert.equal((await paid.json()).credits, 1200);
  const map = await (await fetch(base + "/api/star-map")).json();
  assert.ok(map.fragments.find((f: { id: string; hunters: number }) => f.id === "venusian-quadrant").hunters >= 1);
});

test("game: questioning suspects: topics unlock with clues, and the right clue catches a lie", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  const ask = (s: string, t: string) => post(`/api/bounties/saturn-orrery/suspects/${s}/ask/${t}`, {}, cookie);
  const present = (s: string, t: string, clue: string) =>
    post(`/api/bounties/saturn-orrery/suspects/${s}/ask/${t}/present`, { clue }, cookie);
  const search = (c: string) => post(`/api/bounties/saturn-orrery/clues/${c}/search`, {}, cookie);
  await unlock("saturn-orrery", cookie);

  assert.match((await (await ask("tuttle", "night")).json()).text, /telescope/);
  assert.equal((await ask("ashgrove", "money")).status, 409); // needs the guestbook first
  assert.equal((await ask("tuttle", "nope")).status, 404);
  assert.equal((await present("tuttle", "night", "telescope")).status, 409); // clue not found yet

  await search("telescope");
  await search("orrery");
  assert.deepEqual(await (await present("tuttle", "night", "orrery")).json(), { correct: false });
  assert.deepEqual(await (await present("tuttle", "the-key", "telescope")).json(), { correct: false }); // not a lie
  const caught = await (await present("tuttle", "night", "telescope")).json();
  assert.equal(caught.correct, true);
  assert.match(caught.text, /stepped out/);

  const progress = await (await fetch(base + "/api/bounties/saturn-orrery/progress", { headers: { Cookie: cookie } })).json();
  assert.ok(progress.found[caught.id].includes("stepped out"));
  assert.deepEqual(progress.caught, { "tuttle/night": caught.id }); // survives leaving the tab or reloading

  // Two clues and one lie are not enough to name anyone
  assert.equal((await post("/api/bounties/saturn-orrery/accuse", { suspect: "tuttle", proof: "telescope", proof2: "luggage" }, cookie)).status, 409);
});

test("game: Saturn can be closed without Lady Ashgrove's lie", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  await unlock("saturn-orrery", cookie);
  for (const id of ["orrery", "telescope", "guestbook", "table", "galley", "luggage"]) {
    assert.equal((await post(`/api/bounties/saturn-orrery/clues/${id}/search`, {}, cookie)).status, 200);
  }
  const caught = await post("/api/bounties/saturn-orrery/suspects/tuttle/ask/night/present", { clue: "telescope" }, cookie);
  assert.equal((await caught.json()).correct, true);
  const named = await post("/api/bounties/saturn-orrery/accuse", { suspect: "tuttle", proof: "telescope", proof2: "luggage" }, cookie);
  assert.equal((await named.json()).correct, true);
});

test("game: Saturn stays shut until Tuttle's own lie is caught", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  await unlock("saturn-orrery", cookie);
  for (const id of ["orrery", "telescope", "guestbook", "table", "galley", "luggage"]) {
    assert.equal((await post(`/api/bounties/saturn-orrery/clues/${id}/search`, {}, cookie)).status, 200);
  }
  const ashgrove = await post("/api/bounties/saturn-orrery/suspects/ashgrove/ask/money/present", { clue: "guestbook" }, cookie);
  assert.equal((await ashgrove.json()).correct, true);
  assert.equal((await post("/api/bounties/saturn-orrery/accuse", { suspect: "tuttle", proof: "guestbook", proof2: "luggage" }, cookie)).status, 409);
  const held = await (await fetch(base + "/api/bounties/saturn-orrery/progress", { headers: { Cookie: cookie } })).json();
  assert.equal(held.canAccuse, false);
  assert.equal(held.needsLie, true);
  const tuttle = await post("/api/bounties/saturn-orrery/suspects/tuttle/ask/night/present", { clue: "guestbook" }, cookie);
  assert.equal((await tuttle.json()).correct, true);
  const named = await post("/api/bounties/saturn-orrery/accuse", { suspect: "tuttle", proof: "guestbook", proof2: "luggage" }, cookie);
  assert.equal((await named.json()).correct, true);
  const open = await (await fetch(base + "/api/bounties/saturn-orrery/progress", { headers: { Cookie: cookie } })).json();
  assert.equal(open.canAccuse, true);
  assert.equal(open.needsLie, false);
  mkdirSync(path.join(process.env.AUDIO_DIR!, "clue/saturn-orrery"), { recursive: true });
  writeFileSync(path.join(process.env.AUDIO_DIR!, "clue/saturn-orrery/guestbook.mp3"), "left it on the bench");
  assert.equal((await fetch(`${base}/api/voice/clue/saturn-orrery/guestbook`, { headers: { Cookie: cookie } })).status, 404);
});

test("game: a clue that points at the culprit counts as proof", async () => {
  const venus = cookieOf(await fetch(base + "/api/player"));
  await investigate("venus-fog", venus);
  const orchids = await post("/api/bounties/venus-fog/accuse", { suspect: "vance", proof: "orchids" }, venus);
  assert.equal((await orchids.json()).correct, true);

  const mars = cookieOf(await fetch(base + "/api/player"));
  await investigate("red-sands", mars);
  const pad = await post("/api/bounties/red-sands/accuse", { suspect: "quill", proof: "pad" }, mars);
  assert.equal((await pad.json()).correct, true);

  const saturn = cookieOf(await fetch(base + "/api/player"));
  await investigate("saturn-orrery", saturn);
  const book = await post("/api/bounties/saturn-orrery/accuse", { suspect: "tuttle", proof: "guestbook", proof2: "luggage" }, saturn);
  assert.equal((await book.json()).correct, true);
});

test("game: Saturn bounty pays 1600 and turns up fragment IV", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  const paid = await solve("saturn-orrery", "tuttle", cookie);
  assert.equal(paid.status, 200);
  assert.equal((await paid.json()).credits, 1600);
});

test("game: Neptune's diving bell needs all three chart clues, then the right square", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  await unlock("neptune-deep", cookie);
  const dive = (code: string) => post("/api/bounties/neptune-deep/clues/chart/unlock", { code }, cookie);
  const search = (id: string) => post(`/api/bounties/neptune-deep/clues/${id}/search`, {}, cookie);

  assert.deepEqual(await (await search("chart")).json(), { locked: true });
  assert.equal((await dive("C3")).status, 409); // no chart clues yet
  await search("sonar");
  await search("chamber");
  assert.equal((await dive("C3")).status, 409); // still missing the Beacon
  await search("beacon");
  for (const bad of ["G1", "A6", "c3", "C03", "A0", "418", ""]) assert.equal((await dive(bad)).status, 400, bad);
  assert.equal((await post("/api/bounties/venus-fog/clues/locker/unlock", { code: "C3" }, cookie)).status, 400); // a lock takes numbers
  for (const wrong of ["B3", "D3", "D2"]) assert.deepEqual(await (await dive(wrong)).json(), { correct: false }, wrong);
  const found = await (await dive("C3")).json();
  assert.equal(found.correct, true);
  assert.match(found.text, /C\.F\./);

  const progress = await (await fetch(base + "/api/bounties/neptune-deep/progress", { headers: { Cookie: cookie } })).json();
  assert.equal(progress.found.chart, found.text); // the dive survives a refresh
  assert.equal((await post("/api/bounties/neptune-deep/accuse", { suspect: "coralie", proof: "chart", proof2: "stage-door" }, cookie)).status, 409); // berth and stage door still unsearched
});

test("game: the chart clues point to exactly one square", async () => {
  const { bountyById, chartCell } = await import("../shared/game.js");
  const chart = bountyById("neptune-deep")!.locations!.flatMap((l) => l.clues).find((c) => c.chart)!.chart!;
  const arch = chart.marks.find((m) => m.icon === "arch")!.cell;
  const squares: string[] = [];
  for (let c = 1; c <= chart.cols; c++) for (let r = 1; r <= chart.rows; r++) squares.push(chartCell(c, r));
  const east = (s: string) => s[1] === arch[1] && s[0] > arch[0]; // sonar: due east of the Coral Arch, same row
  const deep = (s: string) => chart.deep.includes(s); // Rusty: only the Deep is deep enough
  const dark = (s: string) => !chart.lit.includes(s); // the Beacon keeper: nothing came into the light
  assert.deepEqual(squares.filter((s) => east(s) && deep(s) && dark(s)), ["C3"]);
  // Every clue matters: any two of them still leave more than one square
  for (const [a, b] of [[east, deep], [east, dark], [deep, dark]]) {
    assert.ok(squares.filter((s) => a(s) && b(s)).length > 1);
  }
});

test("game: Neptune bounty pays 2000 and turns up fragment V", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  await investigate("neptune-deep", cookie);
  assert.deepEqual(await (await post("/api/bounties/neptune-deep/accuse", { suspect: "rusty", proof: "chamber", proof2: "stage-door" }, cookie)).json(), { correct: false });
  // The right suspect with evidence that doesn't name her is still turned away
  assert.deepEqual(await (await post("/api/bounties/neptune-deep/accuse", { suspect: "coralie", proof: "sonar", proof2: "stage-door" }, cookie)).json(), { correct: false });
  const right = await (await post("/api/bounties/neptune-deep/accuse", { suspect: "coralie", proof: "stage-door", proof2: "chart" }, cookie)).json();
  assert.equal(right.showdown.scene, "./game/showdown-promenade-neptune.webp");
  await winDuel("neptune-deep", cookie);
  const paid = await post("/api/bounties/neptune-deep/claim", { suspect: "coralie" }, cookie);
  assert.equal(paid.status, 200);
  assert.equal((await paid.json()).credits, 2000);
  const map = await (await fetch(base + "/api/star-map")).json();
  assert.equal(map.fragments.find((f: { id: string; hunters: number }) => f.id === "neptunian-quadrant").hunters, 1);
});

test("game: bounties that aren't released yet can't be played", async () => {
  const { BOUNTIES } = await import("../shared/game.js");
  const venus = BOUNTIES.find((b) => b.id === "venus-fog")!;
  const cookie = cookieOf(await fetch(base + "/api/player"));
  venus.available = false;
  try {
    for (const [url, body] of [
      ["/api/bounties/venus-fog/clues/case/search", {}],
      ["/api/bounties/venus-fog/clues/locker/unlock", { code: "418" }],
      ["/api/bounties/venus-fog/accuse", { suspect: "vance", proof: "locker" }],
      ["/api/bounties/venus-fog/claim", { suspect: "vance" }],
    ] as const) {
      assert.equal((await post(url, body, cookie)).status, 404, url);
    }
    assert.equal((await fetch(base + "/api/bounties/venus-fog/progress", { headers: { Cookie: cookie } })).status, 404);
  } finally {
    venus.available = true;
  }
});

test("game: Aurelia admits only hunters with all three star map pieces", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  const visit = () => fetch(base + "/api/aurelia", { headers: { Cookie: cookie } });

  const refused = await visit();
  assert.equal(refused.status, 403);
  assert.deepEqual(await refused.json(), { error: "Your name isn't on the list", have: 0, needed: 3 });

  await solve("heart-of-luna", "cookie", cookie);
  await solve("red-sands", "quill", cookie);
  assert.equal((await visit()).status, 403); // two of three isn't enough
  await solve("venus-fog", "vance", cookie);

  const city = await (await visit()).json();
  assert.deepEqual(city.map((l: { id: string }) => l.id), ["plaza", "guild", "tower"]);
  const callsign = (await (await fetch(base + "/api/player", { headers: { Cookie: cookie } })).json()).callsign;
  const registrar = city[1].spots.find((s: { id: string }) => s.id === "registrar");
  assert.ok(registrar.text.includes(callsign) && registrar.text.includes("Marshal"));
  const trophies = city[1].spots.find((s: { id: string }) => s.id === "trophies");
  assert.match(trophies.text, /Heart of Luna.*Rain-Maker.*Star of Venus/);
});

test("voice lines are only served when the hunter may read the same text", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  const hear = async (p: string) => (await fetch(`${base}/api/voice/${p}`, { headers: { Cookie: cookie } })).status;

  assert.equal(await hear("aurora/broadcast"), 200);
  assert.equal(await hear("host/intro-tune"), 200); // the host's lines are for everyone
  assert.equal(await hear("host/not-a-line"), 404);
  assert.equal(await hear("clue/red-sands/telegram"), 404); // not decoded yet
  assert.equal(await hear("taunt/red-sands"), 404); // culprit not named yet
  assert.equal(await hear("aurelia/tower/lilies"), 404); // not invited
  assert.equal(await hear("clue/red-sands/..%2F..%2Fdata"), 404);

  await investigate("red-sands", cookie);
  assert.equal(await hear("clue/red-sands/telegram"), 200);
  await post("/api/bounties/red-sands/accuse", { suspect: "quill", proof: "crates" }, cookie);
  assert.equal(await hear("taunt/red-sands"), 200);
  await unlock("saturn-orrery", cookie);

  // Questioning: a topic's line once it can be asked; a caught lie once it's caught
  assert.equal(await hear("testimony/saturn-orrery/ashgrove--money"), 404);
  assert.equal(await hear("breakthrough/saturn-orrery/breakthrough-1"), 404);
  await post("/api/bounties/saturn-orrery/clues/guestbook/search", {}, cookie);
  assert.equal(await hear("testimony/saturn-orrery/ashgrove--money"), 200);
  assert.equal(await hear("breakthrough/saturn-orrery/breakthrough-1"), 404);
  await post("/api/bounties/saturn-orrery/suspects/ashgrove/ask/money/present", { clue: "guestbook" }, cookie);
  assert.equal(await hear("breakthrough/saturn-orrery/breakthrough-1"), 200);
});

test("every scene and portrait has a loading placeholder, and none gives a culprit away", async () => {
  const placeholders: Record<string, { src: string; color: string; ratio: number }> = JSON.parse(
    readFileSync(path.join(import.meta.dirname, "..", "client", "src", "generated", "placeholders.json"), "utf-8"),
  );
  const { BOUNTIES } = await import("../shared/game.js");
  const { aureliaFor } = await import("./aurelia.js");
  const shown = [
    ...BOUNTIES.flatMap((b) => [...(b.locations ?? []).map((l) => l.image), ...(b.suspects ?? []).map((s) => s.portrait)]),
    ...aureliaFor("QA", []).map((l) => l.image),
    "./game/bounty-office-no-hero.webp",
    "./game/aurelia-gates.webp",
    "./scenes/hub-cover.webp",
  ];
  for (const src of shown) {
    assert.ok(existsSync(path.join(import.meta.dirname, "..", "client", "public", src)), `${src} exists`);
    assert.ok(placeholders[src]?.src.startsWith("data:image/webp;base64,"), `${src} has a placeholder (run script/art/placeholders.py)`);
  }
  // The file ships to the browser: villain cutouts are named after the culprit
  assert.deepEqual(Object.keys(placeholders).filter((k) => k.endsWith("-showdown.webp")), []);
});

test("a villain's showdown picture is only served after the right accusation, and never as a public file", async () => {
  const { BOUNTIES } = await import("../shared/game.js");
  // No public file may be named after a suspect (asking for each would reveal the culprit)
  for (const b of BOUNTIES) {
    for (const s of b.suspects ?? []) {
      assert.equal(existsSync(path.join(import.meta.dirname, "..", "client", "public", "game", `${s.id}-showdown.webp`)), false, `${s.id}-showdown.webp is public`);
    }
  }
  const cookie = cookieOf(await fetch(base + "/api/player"));
  const see = async (p: string) => (await fetch(`${base}/api/art/showdown/${p}`, { headers: { Cookie: cookie } })).status;
  assert.equal(await see("red-sands"), 404); // nobody named yet
  assert.equal(await see("no-such-case"), 404);
  await investigate("red-sands", cookie);
  const wrong = await post("/api/bounties/red-sands/accuse", { suspect: "dusty", proof: "crates" }, cookie);
  assert.equal((await wrong.json()).correct, false);
  assert.equal(await see("red-sands"), 404); // a wrong guess shows nothing
  const right = await (await post("/api/bounties/red-sands/accuse", { suspect: "quill", proof: "crates" }, cookie)).json();
  assert.equal(right.showdown.image, "/api/art/showdown/red-sands");
  const res = await fetch(`${base}/api/art/showdown/red-sands`, { headers: { Cookie: cookie } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "image/webp");
});

// --- Case integrity --------------------------------------------------------------

test("integrity: every live bounty has a solution whose suspect and proof exist", async () => {
  const { BOUNTIES } = await import("../shared/game.js");
  const { BOUNTY_SOLUTIONS } = await import("./bounties.js");
  for (const b of BOUNTIES.filter((b) => b.available)) {
    const sol = BOUNTY_SOLUTIONS[b.id];
    assert.ok(sol, `${b.id} has no solution`);
    assert.ok(b.suspects?.some((s) => s.id === sol.suspect), `${b.id}: ${sol.suspect} isn't a suspect`);
    const ids = [...(b.locations ?? []).flatMap((l) => l.clues.map((c) => c.id)), ...(b.breakthroughs ?? [])];
    assert.ok(sol.proof.length > 0, `${b.id} has no proof`);
    for (const p of sol.proof) assert.ok(ids.includes(p), `${b.id}: proof ${p} isn't a clue or breakthrough`);
  }
});

test("integrity: the answer key never ships in shared/game.ts", async () => {
  const { BOUNTIES } = await import("../shared/game.js");
  const { BOUNTY_SOLUTIONS } = await import("./bounties.js");
  const source = readFileSync(path.join(import.meta.dirname, "..", "shared", "game.ts"), "utf8");
  assert.equal(source.includes("BOUNTY_SOLUTIONS"), false);
  const shipped = JSON.stringify(BOUNTIES);
  assert.equal(/"proof"/.test(shipped), false);
  for (const sol of Object.values(BOUNTY_SOLUTIONS)) {
    const asJson = JSON.stringify(sol.proof);
    const asSource = `[${sol.proof.map((p) => JSON.stringify(p)).join(", ")}]`;
    assert.equal(source.includes(asJson) || source.includes(asSource), false, asJson);
  }
});

test("integrity: every live bounty has a trophy in Aurelia", async () => {
  const { BOUNTIES } = await import("../shared/game.js");
  const { TROPHIES } = await import("./aurelia.js");
  for (const b of BOUNTIES.filter((b) => b.available)) assert.ok(TROPHIES[b.id], `${b.id} has no trophy`);
});

test("integrity: every image the game names exists, public or gated", async () => {
  const { BOUNTIES } = await import("../shared/game.js");
  const { BOUNTY_SOLUTIONS } = await import("./bounties.js");
  const { aureliaFor } = await import("./aurelia.js");
  const text = JSON.stringify([BOUNTIES, BOUNTY_SOLUTIONS, aureliaFor("X", [], true, [])]) + " ./game/showdown-street.webp";
  // Ordinary art is a public file
  const images = Array.from(new Set(text.match(/\.\/[\w./-]+\.webp/g) ?? []));
  assert.ok(images.length > 20);
  for (const img of images) assert.ok(existsSync(path.join(import.meta.dirname, "..", "client", "public", img)), img);
  // Villain showdown art is served from art/showdown/<bounty id>.webp, never public
  for (const b of BOUNTIES.filter((b) => b.available)) {
    const image = BOUNTY_SOLUTIONS[b.id].showdown.image;
    assert.equal(image, `/api/art/showdown/${b.id}`, `${b.id} showdown art isn't gated`);
    assert.ok(existsSync(path.join(import.meta.dirname, "..", "art", "showdown", `${b.id}.webp`)), `art/showdown/${b.id}.webp`);
  }
});

test("integrity: contract prerequisites name real bounties and never loop", async () => {
  const { BOUNTIES, bountyById } = await import("../shared/game.js");
  const state = new Map<string, "visiting" | "done">();
  const visit = (id: string) => {
    assert.notEqual(state.get(id), "visiting", `prerequisite loop through ${id}`);
    if (state.get(id) === "done") return;
    state.set(id, "visiting");
    for (const req of bountyById(id)!.requires ?? []) {
      assert.ok(bountyById(req), `${id} requires unknown ${req}`);
      visit(req);
    }
    state.set(id, "done");
  };
  for (const b of BOUNTIES) visit(b.id);
});

// --- Accusations ------------------------------------------------------------------

test("accusing: a wrong suspect and a right suspect with weak proof get the same answer", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  const accuse = (suspect: string, proof: string) => post("/api/bounties/heart-of-luna/accuse", { suspect, proof }, cookie);
  for (const c of ["dome", "robot", "mixer", "videophone"]) await post(`/api/bounties/heart-of-luna/clues/${c}/search`, {}, cookie);

  // Evidence you haven't found is refused outright
  const unfound = await accuse("cookie", "servo");
  assert.equal(unfound.status, 409);
  assert.deepEqual(await unfound.json(), { error: "You haven't found that clue" });

  const wrongSuspect = await accuse("vela", "dome");
  const weakProof = await accuse("cookie", "videophone"); // Madame Vela's alibi doesn't prove anything about Cookie
  assert.equal(wrongSuspect.status, 200);
  assert.equal(weakProof.status, 200);
  assert.deepEqual(await wrongSuspect.json(), { correct: false });
  assert.deepEqual(await weakProof.json(), { correct: false });
  assert.equal((await accuse("cookie", "x".repeat(41))).status, 400);

  const right = await (await accuse("cookie", "robot")).json();
  assert.equal(right.correct, true);
});

test("claiming before naming the culprit is refused the same way for any suspect", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  await investigate("heart-of-luna", cookie);
  const right = await post("/api/bounties/heart-of-luna/claim", { suspect: "cookie" }, cookie);
  const wrong = await post("/api/bounties/heart-of-luna/claim", { suspect: "gearhart" }, cookie);
  assert.equal(right.status, 409);
  assert.equal(wrong.status, 409);
  assert.deepEqual(await right.json(), await wrong.json());
});

// --- Clean Case ---------------------------------------------------------------------

test("Clean Case: earned with no wrong accusations, lost with one, kept through replays, and breaks leaderboard ties", async () => {
  const { claimBounty } = await import("./gameStorage.js");
  const profile = async (cookie: string) => (await fetch(base + "/api/player", { headers: { Cookie: cookie } })).json();

  // Two hunters with the same big head start, so the tie is at the top of the board
  const sloppy = cookieOf(await fetch(base + "/api/player"));
  const clean = cookieOf(await fetch(base + "/api/player"));
  for (const c of [sloppy, clean]) await claimBounty(visitorOf(c), "tie-test", 100000);

  // The sloppy hunter guesses wrong once, then collects first
  await investigate("heart-of-luna", sloppy);
  assert.deepEqual(await (await post("/api/bounties/heart-of-luna/accuse", { suspect: "gearhart", proof: "dome" }, sloppy)).json(), { correct: false });
  await post("/api/bounties/heart-of-luna/accuse", { suspect: "cookie", proof: "dome" }, sloppy);
  await winDuel("heart-of-luna", sloppy);
  const sloppyPaid = await (await post("/api/bounties/heart-of-luna/claim", { suspect: "cookie" }, sloppy)).json();
  assert.equal(sloppyPaid.cleanBounties.includes("heart-of-luna"), false);

  // The clean hunter gets it first time; the claim's own response already shows the seal
  const paid = await solve("heart-of-luna", "cookie", clean);
  assert.equal(paid.status, 200);
  assert.ok((await paid.json()).cleanBounties.includes("heart-of-luna"));

  // Replays after collecting never change the seal either way
  await post("/api/bounties/heart-of-luna/accuse", { suspect: "vela", proof: "dome" }, clean);
  assert.equal((await post("/api/bounties/heart-of-luna/claim", { suspect: "cookie" }, clean)).status, 409);
  assert.ok((await profile(clean)).cleanBounties.includes("heart-of-luna"));
  await post("/api/bounties/heart-of-luna/accuse", { suspect: "cookie", proof: "dome" }, sloppy);
  assert.equal((await profile(sloppy)).cleanBounties.includes("heart-of-luna"), false);

  // Same credits: the Clean Case wins the tie even though the other hunter collected first
  const board = await (await fetch(base + "/api/leaderboard")).json();
  const name = async (c: string) => (await profile(c)).callsign;
  const rows = board.slice(0, 2);
  assert.deepEqual(rows.map((r: { callsign: string }) => r.callsign), [await name(clean), await name(sloppy)]);
  assert.equal(rows[0].earned, rows[1].earned);
  assert.equal(rows[0].cleanCount, 2); // the head start counts as clean, plus this case
  assert.equal(rows[1].cleanCount, 1);
});

// --- Contract order ------------------------------------------------------------------

test("game: replay clears the notebook, pays nothing, and keeps the Clean Case seal", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  assert.equal((await post("/api/bounties/heart-of-luna/replay", {}, cookie)).status, 409);
  const paid = await solve("heart-of-luna", "cookie", cookie);
  assert.equal(paid.status, 200);
  const first = await paid.json();
  const closed = await (await fetch(base + "/api/bounties/heart-of-luna/progress", { headers: { Cookie: cookie } })).json();
  assert.equal(closed.replayDuel, false);
  assert.equal((await fetch(base + "/api/voice/outro/heart-of-luna", { headers: { Cookie: cookie } })).status, 200);
  assert.equal((await post("/api/bounties/heart-of-luna/replay", {}, cookie)).status, 200);
  const progress = await (await fetch(base + "/api/bounties/heart-of-luna/progress", { headers: { Cookie: cookie } })).json();
  assert.deepEqual(progress.found, {});
  assert.equal(progress.accused, undefined);
  assert.equal(progress.replayDuel, false);
  assert.equal((await post("/api/bounties/heart-of-luna/accuse", { suspect: "gearhart", proof: "dome" }, cookie)).status, 409);
  assert.equal((await post("/api/bounties/heart-of-luna/claim", { suspect: "gearhart" }, cookie)).status, 409);
  await investigate("heart-of-luna", cookie);
  const wrong = await post("/api/bounties/heart-of-luna/accuse", { suspect: "vela", proof: await proofFor("heart-of-luna") }, cookie);
  assert.equal(wrong.status, 200);
  assert.equal((await wrong.json()).correct, false);
  const afterWrong = await (await fetch(base + "/api/player", { headers: { Cookie: cookie } })).json();
  assert.ok(afterWrong.cleanBounties.includes("heart-of-luna"));
  assert.equal((await post("/api/bounties/heart-of-luna/accuse", { suspect: "gearhart", proof: await proofFor("heart-of-luna") }, cookie)).status, 200);
  const reopened = await (await fetch(base + "/api/bounties/heart-of-luna/progress", { headers: { Cookie: cookie } })).json();
  assert.equal(reopened.accused.suspect, "gearhart"); // Luna's replay re-deals the culprit
  assert.equal(reopened.replayDuel, true);
  const early = await post("/api/bounties/heart-of-luna/claim", { suspect: "gearhart" }, cookie);
  assert.equal(early.status, 409);
  assert.match((await early.json()).error, /Win the showdown first/);
  const stillOpen = await (await fetch(base + "/api/bounties/heart-of-luna/progress", { headers: { Cookie: cookie } })).json();
  assert.equal(stillOpen.replayDuel, true);
  advanceDuel(850);
  const noShot = await post("/api/bounties/heart-of-luna/claim", { suspect: "gearhart" }, cookie);
  assert.equal(noShot.status, 409);
  assert.match((await noShot.json()).error, /Win the showdown first/);
  assert.equal((await (await fetch(base + "/api/bounties/heart-of-luna/progress", { headers: { Cookie: cookie } })).json()).replayDuel, true);
  await winDuel("heart-of-luna", cookie);
  const finished = await post("/api/bounties/heart-of-luna/claim", { suspect: "gearhart" }, cookie);
  assert.equal(finished.status, 409);
  assert.match((await finished.json()).error, /already collected/);
  const shut = await (await fetch(base + "/api/bounties/heart-of-luna/progress", { headers: { Cookie: cookie } })).json();
  assert.equal(shut.accused, undefined);
  assert.equal(shut.replayDuel, false);
  const outro = await fetch(base + "/api/voice/outro/heart-of-luna", {
    headers: { Cookie: cookie, "Cache-Control": "no-cache" },
  });
  assert.equal(outro.status, 404); // the recorded ending names Cookie; this run's culprit was Gearhart
  assert.equal((await fetch(base + "/api/voice/taunt/heart-of-luna", { headers: { Cookie: cookie } })).status, 404);
  const again = await (await fetch(base + "/api/player", { headers: { Cookie: cookie } })).json();
  assert.equal(again.credits, first.credits);
  assert.ok(again.cleanBounties.includes("heart-of-luna"));
  const retry = await post("/api/bounties/heart-of-luna/claim", { suspect: "gearhart" }, cookie);
  assert.equal(retry.status, 409);
  assert.match((await retry.json()).error, /already collected/);
  assert.equal((await post("/api/bounties/heart-of-luna/replay", {}, cookie)).status, 200);
  const cleared = await post("/api/bounties/heart-of-luna/claim", { suspect: "gearhart" }, cookie);
  assert.equal(cleared.status, 409);
  assert.match((await cleared.json()).error, /Name the culprit/);
  const afterRetry = await (await fetch(base + "/api/player", { headers: { Cookie: cookie } })).json();
  assert.equal(afterRetry.credits, first.credits);
});

test("contracts open in order, and hunters who already started one keep it", async () => {
  const { claimBounty, recordClue } = await import("./gameStorage.js");
  const cookie = cookieOf(await fetch(base + "/api/player"));
  const hear = async (p: string) => (await fetch(`${base}/api/voice/${p}`, { headers: { Cookie: cookie } })).status;

  const fresh = await (await fetch(base + "/api/player", { headers: { Cookie: cookie } })).json();
  assert.deepEqual(fresh.startedBounties, []);
  for (const [url, body] of [
    ["/api/bounties/red-sands/clues/pad/search", {}],
    ["/api/bounties/red-sands/accuse", { suspect: "quill", proof: "crates" }],
    ["/api/bounties/red-sands/claim", { suspect: "quill" }],
    ["/api/bounties/saturn-orrery/suspects/tuttle/ask/night", {}],
  ] as const) {
    const res = await post(url, body, cookie);
    assert.equal(res.status, 403, url);
    assert.deepEqual(await res.json(), { error: "Complete earlier contracts first" });
  }
  assert.equal((await fetch(base + "/api/bounties/red-sands/progress", { headers: { Cookie: cookie } })).status, 403);
  assert.equal(await hear("briefing/red-sands"), 404);
  assert.equal(await hear("testimony/saturn-orrery/tuttle--night"), 404);
  // The first contract is always open
  assert.equal((await post("/api/bounties/heart-of-luna/clues/dome/search", {}, cookie)).status, 200);

  // Collecting the Moon job opens Mars and Venus, not Saturn
  await claimBounty(visitorOf(cookie), "heart-of-luna", 0);
  assert.equal((await post("/api/bounties/red-sands/clues/pad/search", {}, cookie)).status, 200);
  assert.equal(await hear("briefing/red-sands"), 200);
  assert.equal((await post("/api/bounties/saturn-orrery/clues/orrery/search", {}, cookie)).status, 403);
  assert.equal((await post("/api/bounties/neptune-deep/clues/berth/search", {}, cookie)).status, 403);

  // The Golden Submarine waits for the Saturn case
  await unlock("neptune-deep", cookie);
  assert.equal((await post("/api/bounties/neptune-deep/clues/berth/search", {}, cookie)).status, 200);

  // A hunter with Saturn progress from before the order existed keeps playing it
  const veteran = cookieOf(await fetch(base + "/api/player"));
  await recordClue(visitorOf(veteran), "saturn-orrery", "telescope");
  const vet = await (await fetch(base + "/api/player", { headers: { Cookie: veteran } })).json();
  assert.deepEqual(vet.startedBounties, ["saturn-orrery"]);
  assert.equal((await post("/api/bounties/saturn-orrery/clues/orrery/search", {}, veteran)).status, 200);
  assert.equal((await fetch(`${base}/api/voice/testimony/saturn-orrery/tuttle--night`, { headers: { Cookie: veteran } })).status, 200);
});

// --- Outfitters, satchel and Aurelia ------------------------------------------------------

test("shop: the Guild Gold Star and Hair-Trigger Holster, and the draw window they buy", async () => {
  const { drawWindowMs, shopItem, BOUNTIES, SHOP_ITEMS } = await import("../shared/game.js");
  const { claimBounty } = await import("./gameStorage.js");
  assert.equal(drawWindowMs([]), 500);
  assert.equal(drawWindowMs(["raygun"]), 750);
  assert.equal(drawWindowMs(["holster"]), 650);
  assert.equal(drawWindowMs(["raygun", "holster", "suit-red"]), 900);
  assert.equal(drawWindowMs(["bandana", "raygun", "holster"]), 900);
  assert.equal(shopItem("guild-star")?.price, 1200);
  assert.equal(shopItem("holster")?.price, 2000);
  assert.equal(shopItem("bandana")?.price, 2050);
  // The five live contracts pay 6,100 CR, and the whole Outfitters costs exactly that.
  const paid = BOUNTIES.filter((b) => b.available).reduce((sum, b) => sum + b.reward, 0);
  assert.equal(paid, 6100);
  assert.equal(SHOP_ITEMS.reduce((sum, i) => sum + i.price, 0), paid);

  const cookie = cookieOf(await fetch(base + "/api/player"));
  await claimBounty(visitorOf(cookie), "shop-test", 3200);
  const star = await post("/api/shop/guild-star/buy", {}, cookie);
  assert.equal(star.status, 200);
  assert.equal((await star.json()).credits, 2000);
  const holster = await (await post("/api/shop/holster/buy", {}, cookie)).json();
  assert.equal(holster.credits, 0);
  assert.deepEqual(holster.owned, ["guild-star", "holster"]);
  assert.equal(drawWindowMs(holster.owned), 650);

  const board = await (await fetch(base + "/api/leaderboard")).json();
  const me = board.find((e: { callsign: string }) => e.callsign === holster.callsign);
  assert.equal(me.starred, true);
});

test("satchel: the Brass Orrery Key comes from the orrery, and from any Saturn claim", async () => {
  const { claimBounty } = await import("./gameStorage.js");
  const items = async (c: string) => (await (await fetch(base + "/api/player", { headers: { Cookie: c } })).json()).items;

  const searcher = cookieOf(await fetch(base + "/api/player"));
  await unlock("saturn-orrery", searcher);
  assert.equal((await items(searcher)).includes("orrery-key"), false);
  await post("/api/bounties/saturn-orrery/clues/orrery/search", {}, searcher);
  assert.deepEqual(await items(searcher), ["orrery-key"]);

  // A hunter who collected Saturn before the key existed has it too
  const veteran = cookieOf(await fetch(base + "/api/player"));
  await claimBounty(visitorOf(veteran), "saturn-orrery", 0);
  assert.deepEqual(await items(veteran), ["orrery-key"]);
});

test("Aurelia: the Outer Rim Dispatch only reads with a decoder ring; clean trophies are marked", async () => {
  const { claimBounty, grantItem } = await import("./gameStorage.js");
  const cookie = cookieOf(await fetch(base + "/api/player"));
  for (const id of ["heart-of-luna", "red-sands", "venus-fog"]) await claimBounty(visitorOf(cookie), id, 0);
  const guild = async () => (await (await fetch(base + "/api/aurelia", { headers: { Cookie: cookie } })).json())[1];

  const before = await guild();
  const dispatch = before.spots.find((s: { id: string }) => s.id === "dispatch");
  assert.ok(dispatch);
  assert.match(dispatch.text, /decoder ring/);
  assert.equal(dispatch.text.includes("OUTER RIM EXPEDITION"), false);
  assert.match(before.spots.find((s: { id: string }) => s.id === "trophies").text, /Heart of Luna \(★ Clean Case\)/);

  await grantItem(visitorOf(cookie), "decoder-ring");
  const after = (await guild()).spots.find((s: { id: string }) => s.id === "dispatch");
  assert.match(after.text, /OUTER RIM EXPEDITION — TITAN & EUROPA CHARTERS SEALED BY ORDER OF STERLING ATOMIC\./);

  const board = (await guild()).spots.find((s: { id: string }) => s.id === "board");
  assert.match(board.text, /receipt lock/);
  assert.equal(board.text.includes("TITAN TRANSFER"), false);
  await grantItem(visitorOf(cookie), "orrery-key");
  const opened = (await guild()).spots.find((s: { id: string }) => s.id === "board");
  assert.match(opened.text, /TITAN TRANSFER — CHARTER SEALED BY STERLING ATOMIC/);
  // A recording on disk must still stay silent: the words change with the satchel.
  mkdirSync(path.join(process.env.AUDIO_DIR!, "aurelia/guild"), { recursive: true });
  writeFileSync(path.join(process.env.AUDIO_DIR!, "aurelia/guild/board.mp3"), "stale");
  writeFileSync(path.join(process.env.AUDIO_DIR!, "aurelia/guild/dispatch.mp3"), "stale");
  assert.equal((await fetch(`${base}/api/voice/aurelia/guild/board`, { headers: { Cookie: cookie } })).status, 404);
  assert.equal((await fetch(`${base}/api/voice/aurelia/guild/dispatch`, { headers: { Cookie: cookie } })).status, 404);
});

test("game: hotspots stay inside the border, and the sidewalk opens its own exhibit", async () => {
  const { BOUNTIES } = await import("../shared/game.js");
  const pct = (value: string) => Number(value.replace("%", ""));
  const boxOf = (id: string, top: string, left: string, width: string, height: string) => ({
    id,
    top: pct(top),
    left: pct(left),
    right: pct(left) + pct(width),
    bottom: pct(top) + pct(height),
  });
  const overlaps = (a: { left: number; right: number; top: number; bottom: number }, b: typeof a) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const assertInside = (box: { id: string; top: number; left: number; right: number; bottom: number }) => {
    assert.ok(box.left >= 3 && box.top >= 3 && box.right <= 97 && box.bottom <= 97, `${box.id} sits on the border`);
  };

  for (const bounty of BOUNTIES) {
    for (const loc of bounty.locations ?? []) {
      const boxes = loc.clues.map((c) => boxOf(`${bounty.id}/${c.id}`, c.top, c.left, c.width, c.height));
      for (const box of boxes) assertInside(box);
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          assert.equal(overlaps(boxes[i], boxes[j]), false, `${boxes[i].id} overlaps ${boxes[j].id}`);
        }
      }
    }
  }

  const pages = ["diner.tsx", "expo.tsx", "voyages.tsx"];
  const hotspot = /id: "([^"]+)"(?:(?!id:)[\s\S])*?top: "([\d.]+)%",\s*left: "([\d.]+)%",\s*width: "([\d.]+)%",\s*height: "([\d.]+)%"/g;
  for (const page of pages) {
    const source = readFileSync(path.join("client/src/pages", page), "utf8");
    const boxes = [...source.matchAll(hotspot)].map((m) => boxOf(`${page}/${m[1]}`, m[2], m[3], m[4], m[5]));
    assert.ok(boxes.length >= 4, page);
    for (const box of boxes) assertInside(box);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        assert.equal(overlaps(boxes[i], boxes[j]), false, `${boxes[i].id} overlaps ${boxes[j].id}`);
      }
    }
  }

  const expo = readFileSync("client/src/pages/expo.tsx", "utf8");
  const exhibits = [...expo.matchAll(/name: "([^"]+)"/g)].map((m) => m[1]);
  assert.equal(exhibits[5], "The Moving Sidewalk");
  assert.match(expo, /id: "moving-sidewalk"(?:(?!id:)[\s\S])*exhibitIndex: 5/);

  const office = readFileSync("client/src/pages/bounty-office.tsx", "utf8");
  const radio = /top: "([\d.]+)%", left: "([\d.]+)%", width: "([\d.]+)%", height: "([\d.]+)%"[\s\S]{0,400}?data-testid="(hotspot-[^"]+)"/g;
  const officeBoxes = [...office.matchAll(radio)].map((m) => boxOf(`bounty-office.tsx/${m[5]}`, m[1], m[2], m[3], m[4]));
  assert.equal(officeBoxes.length, 1);
  for (const box of officeBoxes) assertInside(box);

  const { aureliaFor } = await import("./aurelia.js");
  for (const place of aureliaFor("Ada", ["heart-of-luna"])) {
    const boxes = place.spots.map((s) => boxOf(`aurelia/${place.id}/${s.id}`, s.top, s.left, s.width, s.height));
    for (const box of boxes) assertInside(box);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        assert.equal(overlaps(boxes[i], boxes[j]), false, `${boxes[i].id} overlaps ${boxes[j].id}`);
      }
    }
  }
});

test("game: the accuse label, and a collected case opens without wiping notes", async () => {
  const { accuseLabel, readyWithoutInterview, bountyById } = await import("../shared/game.js");
  const lie = "Catch the lie that doesn't add up";
  // Six scene clues, and six plus an optional lie: the required interview is still open.
  assert.equal(accuseLabel({ interviews: true, canAccuse: false, needsLie: true, foundCount: 6, needed: 7 }), lie);
  assert.equal(accuseLabel({ interviews: true, canAccuse: false, needsLie: true, foundCount: 7, needed: 7 }), lie);
  // Five scene clues plus the required lie leaves one ordinary clue.
  assert.equal(accuseLabel({ interviews: true, canAccuse: false, needsLie: false, foundCount: 6, needed: 7 }), "Find 1 more clue");
  assert.equal(accuseLabel({ interviews: false, canAccuse: true, needsLie: false, foundCount: 4, needed: 4 }), "★ Name your suspect");
  const { withAccusation, showResume, topicCaught, accuseSealCopy, cleanCaseCopy, doneCopy, contractLinkPhase, caseFileGate, closeReplayDuel } = await import("../shared/game.js");
  const noted = { found: { cap: "a red cap" }, canAccuse: true, needsLie: false };
  const solution = { showdown: { opponent: "Cookie", image: "./x.webp", taunt: "Draw." }, outro: "Closed." };
  const remembered = withAccusation(noted, "cookie", solution);
  assert.equal(remembered.accused?.suspect, "cookie");
  assert.equal(remembered.accused?.showdown.taunt, "Draw.");
  assert.equal(remembered.found.cap, "a red cap");
  const reopened = withAccusation(noted, "cookie", solution, true);
  assert.equal(reopened.replayDuel, true);
  const shut = closeReplayDuel(reopened);
  assert.equal(shut.accused, undefined);
  assert.equal(shut.replayDuel, false);
  assert.equal(shut.found.cap, "a red cap");
  assert.equal(showResume(false, true), true);
  assert.equal(showResume(true, true), false);
  assert.equal(showResume(true, true, true), true);
  assert.equal(showResume(false, false), false);
  assert.match(accuseSealCopy(false), /first try/);
  assert.match(accuseSealCopy(true), /first collection/);
  assert.match(cleanCaseCopy(true), /first accusation/);
  assert.match(cleanCaseCopy(false), /first collection/);
  assert.match(doneCopy("Cookie takes the fall.", true, 500), /Cookie takes the fall\. 500 credits/);
  assert.match(doneCopy("Cookie takes the fall.", false, 500), /Cookie takes the fall\./);
  assert.match(doneCopy("Cookie takes the fall.", false, 500), /only pays once/);
  const lunaJob = bountyById("heart-of-luna")!;
  const marsJob = bountyById("red-sands")!;
  assert.equal(contractLinkPhase(lunaJob, null, "pending"), "checking");
  assert.equal(contractLinkPhase(lunaJob, null, "error"), "error");
  assert.equal(contractLinkPhase(marsJob, { completedBounties: [], startedBounties: [] }, "ready"), "locked");
  assert.equal(contractLinkPhase(lunaJob, { completedBounties: ["heart-of-luna"], startedBounties: [] }, "ready"), "collected");
  assert.equal(caseFileGate({ playerReady: false, playerError: false, unlocked: false, progressReady: false, progressError: false }), "checking");
  assert.equal(caseFileGate({ playerReady: true, playerError: false, unlocked: true, progressReady: false, progressError: true }), "progress-error");
  assert.equal(caseFileGate({ playerReady: true, playerError: false, unlocked: true, progressReady: true, progressError: false }), "start");
  assert.equal(topicCaught({ "tuttle/night": "breakthrough-2" }, { "breakthrough-2": "The lie." }, "tuttle", "night"), true);
  assert.equal(topicCaught({ "tuttle/night": "breakthrough-2" }, {}, "tuttle", "night"), false);
  const { queryClient } = await import("../client/src/lib/queryClient.ts");
  const { rememberAccusation } = await import("../client/src/lib/game.ts");
  const key = ["/api/bounties", "heart-of-luna", "progress"];
  queryClient.setQueryData(key, noted);
  await rememberAccusation("heart-of-luna", "cookie", solution);
  const cached = queryClient.getQueryData<typeof remembered>(key);
  assert.equal(cached?.accused?.suspect, "cookie");
  assert.equal(cached?.found.cap, "a red cap");
  let releaseStale: (value: typeof noted) => void = () => undefined;
  const staleFlight = new Promise<typeof noted>((resolve) => {
    releaseStale = resolve;
  });
  let ran = false;
  const flight = queryClient.fetchQuery({
    queryKey: key,
    staleTime: 0,
    queryFn: () => {
      ran = true;
      return staleFlight;
    },
  });
  await Promise.resolve();
  assert.equal(ran, true);
  const writing = rememberAccusation("heart-of-luna", "cookie", solution);
  releaseStale(noted);
  await writing;
  await flight.catch(() => undefined);
  const afterRace = queryClient.getQueryData<typeof remembered>(key);
  assert.equal(afterRace?.accused?.suspect, "cookie");
  assert.equal(afterRace?.found.cap, "a red cap");
  // A case without interviews counts its own finds. Every live case now has interviews,
  // so they all wait on the server's canAccuse.
  const luna = bountyById("heart-of-luna")!;
  const found = Object.fromEntries(luna.locations!.flatMap((l) => l.clues).slice(0, 4).map((c) => [c.id, "noted"]));
  assert.equal(readyWithoutInterview({ ...luna, interviews: undefined }, found), true);
  for (const b of BOUNTIES.filter((x) => x.available)) assert.equal(readyWithoutInterview(b, found), null, b.id);

  for (const [page, field] of [["expo.tsx", "input-prediction-text"], ["diner.tsx", "input-dish-desc"], ["voyages.tsx", "input-postcard-message"]] as const) {
    const source = readFileSync(path.join("client/src/pages", page), "utf8");
    assert.match(source, new RegExp(`maxLength=\\{500\\}[\\s\\S]{0,500}data-testid="${field}"`));
    assert.match(source, /role="alert"/);
  }
});

test("game: a second vote stays pending, a replay forgets testimony, and the bandana note waits", async () => {
  const { trackVote, trackPending, claimSearch, clueSheetKind, showEmptyError, drawFromKey, drawKeyPlan, keepDraft, nameAfterReset, engineNeedsWake, musicOnVisibility, voiceOnVisibility, dropVoiceOnPlayError, aureliaSpot, replayArmed } = await import("../client/src/lib/votes.ts");
  const first = trackVote(new Set<number>(), 1, true);
  const both = trackVote(first, 2, true);
  assert.equal(both.has(1), true);
  assert.equal(both.has(2), true);
  const left = trackVote(both, 2, false);
  assert.equal(left.has(1), true);
  assert.equal(left.has(2), false);
  const searches = trackPending(trackPending(new Set<string>(), "chart", true), "locker", true);
  const chartStillPending = trackPending(searches, "locker", false);
  assert.equal(chartStillPending.has("chart"), true);
  assert.equal(chartStillPending.has("locker"), false);
  const one = claimSearch(new Set<string>(), "telegram");
  assert.equal(one?.has("telegram"), true);
  assert.equal(claimSearch(one!, "telegram"), null);
  assert.equal(claimSearch(one!, "cap")?.has("cap"), true);
  const coded = { lock: false, chart: false, cipher: true, found: false, pending: true, error: false, coded: false };
  assert.equal(clueSheetKind(coded), "searching");
  assert.equal(clueSheetKind({ ...coded, pending: false, error: true }), "error");
  assert.equal(clueSheetKind({ ...coded, pending: false, coded: true }), "decoder");
  assert.equal(clueSheetKind({ ...coded, pending: false, found: true }), "decoder");
  assert.equal(showEmptyError(true, 2), false);
  assert.equal(showEmptyError(true, 0), true);
  const { loadDiscovered, saveDiscovered, discoveryList, discoveryAfter } = await import("../client/src/lib/discovered.ts");
  const remembered = saveDiscovered(saveDiscovered({}, "expo", ["jetpack"]), "aurelia", ["guild/board"]);
  assert.deepEqual(loadDiscovered(remembered, "expo"), ["jetpack"]);
  assert.deepEqual(loadDiscovered(remembered, "aurelia"), ["guild/board"]);
  assert.deepEqual(loadDiscovered(remembered, "diner"), []);
  const blocked = discoveryAfter({}, {}, "expo", "jetpack");
  assert.deepEqual(discoveryList(blocked, {}, "expo"), ["jetpack"]);
  assert.deepEqual(discoveryAfter(blocked, {}, "expo", "visor").expo, ["jetpack", "visor"]);
  assert.deepEqual(discoveryAfter(blocked, {}, "expo", "jetpack").expo, ["jetpack"]);
  assert.equal(drawFromKey("Space", false), true);
  assert.equal(drawFromKey("Enter", true), false);
  assert.equal(drawFromKey("KeyA", false), false);
  assert.equal(replayArmed(false, false), "ask");
  assert.equal(replayArmed(true, false), "go");
  assert.equal(replayArmed(true, true), "wait");
  assert.equal(drawKeyPlan("Space", true, false), "native");
  assert.equal(drawKeyPlan("Space", false, true), "ignore");
  assert.equal(drawKeyPlan("Enter", false, false), "fire");
  assert.equal(keepDraft("Wish you were here", "Wish you were here"), "");
  assert.equal(keepDraft("Wish you were here", "Wish you were here — and the rings"), "Wish you were here — and the rings");
  assert.deepEqual(nameAfterReset("Ada", undefined), { edited: true, name: "Ada" });
  assert.deepEqual(nameAfterReset("Ada", "Hunter #7"), { edited: false, name: "Hunter #7" });
  assert.equal(engineNeedsWake("suspended"), true);
  assert.equal(engineNeedsWake("interrupted"), true);
  assert.equal(engineNeedsWake("running"), false);
  assert.equal(engineNeedsWake("closed"), false);
  assert.equal(musicOnVisibility(true, true), "pause");
  assert.equal(musicOnVisibility(false, true), "resume");
  assert.equal(musicOnVisibility(false, false), "start");
  assert.equal(voiceOnVisibility(true, true), "pause");
  assert.equal(voiceOnVisibility(false, true), "resume");
  assert.equal(voiceOnVisibility(true, false), "idle");
  assert.equal(dropVoiceOnPlayError(true), false);
  assert.equal(dropVoiceOnPlayError(false), true);
  const stale = { id: "dispatch", text: "cipher" };
  const fresh = { id: "dispatch", text: "clear" };
  assert.equal(aureliaSpot([stale], "dispatch"), stale);
  assert.equal(aureliaSpot([fresh], "dispatch"), fresh);
  assert.equal(aureliaSpot([fresh], "missing"), null);
  assert.equal(aureliaSpot(undefined, "dispatch"), null);
  const { beginVisit, settleVisit, arrivalName } = await import("../client/src/lib/visitor.ts");
  assert.equal(arrivalName(null, true, false), null);
  assert.equal(arrivalName(null, false, true), null);
  assert.equal(arrivalName({ callsign: "Ada" }, false, false), "Ada");
  const visits = { logged: new Set<string>(), pending: new Set<string>() };
  assert.equal(beginVisit(visits, "expo"), true);
  assert.equal(beginVisit(visits, "expo"), false);
  settleVisit(visits, "expo", false);
  assert.equal(beginVisit(visits, "expo"), true);
  settleVisit(visits, "expo", true);
  assert.equal(beginVisit(visits, "expo"), false);
  const { withCaught, isBountyUnlocked, bountyById, openJobs, jobsBadge, BOUNTIES } = await import("../shared/game.js");
  const caught = withCaught({ found: { lie: "caught" }, canAccuse: false, needsLie: true }, "tuttle", "night", "lie");
  assert.equal(caught.caught?.["tuttle/night"], "lie");
  assert.equal(isBountyUnlocked(bountyById("red-sands")!, [], []), false);
  assert.equal(isBountyUnlocked(bountyById("heart-of-luna")!, [], []), true);
  assert.equal(openJobs(BOUNTIES, [], []), 1);
  assert.equal(openJobs(BOUNTIES, ["heart-of-luna"], []), 2);
  assert.equal(openJobs(BOUNTIES, ["heart-of-luna", "red-sands", "venus-fog", "saturn-orrery", "neptune-deep"], []), 0);
  assert.deepEqual(jobsBadge(1, false), { figure: "1", caption: "JOBS" });
  assert.deepEqual(jobsBadge(0, true), { figure: "REPLAY", caption: "ACT I" });
  const { hubBadgeState, claimWithoutShowdown, creditsLabel, shopButtonLabel } = await import("../shared/game.js");
  assert.equal(hubBadgeState(null, false, BOUNTIES).kind, "loading");
  assert.equal(hubBadgeState(null, true, BOUNTIES).kind, "error");
  assert.deepEqual(hubBadgeState({ completedBounties: [], startedBounties: [] }, false, BOUNTIES), { kind: "ready", figure: "1", caption: "JOBS" });
  assert.equal(claimWithoutShowdown(true), "already_collected");
  assert.equal(claimWithoutShowdown(false), "name_the_culprit");
  assert.equal(creditsLabel(null), "…");
  assert.equal(creditsLabel(null, true), "? credits");
  assert.equal(creditsLabel(0), "0 credits");
  const { shotLands } = await import("../shared/game.js");
  assert.equal(shotLands(100, 500), true);
  assert.equal(shotLands(1600, 500), false);
  assert.equal(shopButtonLabel({ comingSoon: false, playerReady: false, owned: false, affordable: false }), "Checking…");
  assert.equal(shopButtonLabel({ comingSoon: false, playerReady: false, owned: false, affordable: false, profileError: true }), "Profile didn't load");
  assert.equal(shopButtonLabel({ comingSoon: false, playerReady: true, owned: false, affordable: false }), "Need more credits");
  assert.equal(shopButtonLabel({ comingSoon: false, playerReady: true, owned: true, affordable: true }), "✓ Owned");

  const { keepLine, heardFor, forgetLines, cachesAfterSearch, PLAYER_KEY, AURELIA_KEY } = await import("../client/src/lib/game.ts");
  assert.deepEqual(cachesAfterSearch(), [PLAYER_KEY, AURELIA_KEY]);
  keepLine("saturn-orrery", "tuttle", "night", "I was in the galley.");
  keepLine("heart-of-luna", "cookie", "alibi", "I was on the grill.");
  assert.equal(heardFor("saturn-orrery")["tuttle/night"], "I was in the galley.");
  forgetLines("saturn-orrery");
  assert.deepEqual(heardFor("saturn-orrery"), {});
  assert.equal(heardFor("heart-of-luna")["cookie/alibi"], "I was on the grill.");
  forgetLines("heart-of-luna");

  const { bandanaNote } = await import("../shared/game.js");
  assert.equal(bandanaNote(true, "steady"), true);
  assert.equal(bandanaNote(true, "waiting"), true);
  assert.equal(bandanaNote(true, "early"), false);
  assert.equal(bandanaNote(true, "draw"), false);
  assert.equal(bandanaNote(false, "steady"), false);
});

test("game: every case's interviews match the server's testimony, and every lie can be caught", async () => {
  const { BOUNTY_SOLUTIONS, CLUES, TESTIMONY } = await import("./bounties.js");
  for (const b of BOUNTIES.filter((x) => x.available)) {
    assert.ok(b.interviews?.length, `${b.id} has interviews`);
    const clueIds = new Set(b.locations!.flatMap((l) => l.clues).map((c) => c.id));
    const suspects = new Set(b.suspects!.map((s) => s.id));
    const caughtIds: string[] = [];
    for (const i of b.interviews!) {
      assert.ok(suspects.has(i.suspect), `${b.id}/${i.suspect} is a suspect`);
      for (const t of i.topics) {
        const said = TESTIMONY[b.id]?.[i.suspect]?.[t.id];
        assert.ok(said, `${b.id}/${i.suspect}/${t.id} has testimony`);
        if (t.after) assert.ok(clueIds.has(t.after), `${b.id}/${t.id} unlocks on a real clue`);
        if (said.breakthrough) {
          assert.ok(said.caughtBy!.length > 0 && said.caughtBy!.every((c) => clueIds.has(c)), `${b.id}/${i.suspect}/${t.id} is caught by real clues`);
          caughtIds.push(said.breakthrough.id);
        }
      }
    }
    // No testimony the hunter can't ask for, and the breakthrough list is exactly the lies.
    for (const [suspect, topics] of Object.entries(TESTIMONY[b.id])) {
      for (const topic of Object.keys(topics)) {
        assert.ok(b.interviews!.find((i) => i.suspect === suspect)?.topics.some((t) => t.id === topic), `${b.id}/${suspect}/${topic} is askable`);
      }
    }
    assert.deepEqual([...caughtIds].sort(), [...(b.breakthroughs ?? [])].sort(), `${b.id} breakthroughs`);
    const sol = BOUNTY_SOLUTIONS[b.id];
    for (const id of [...sol.proof, ...(sol.beforeAccusation ?? [])]) {
      assert.ok(clueIds.has(id) || caughtIds.includes(id), `${b.id} proof ${id} exists`);
    }
    // Enough to find: every scene clue plus every lie covers the threshold.
    assert.ok(Object.keys(CLUES[b.id]).length + caughtIds.length >= cluesNeeded(b), `${b.id} threshold reachable`);
  }
});

test("game: Mars, Venus and Neptune can't be named until the culprit's lie is caught", async () => {
  const { BOUNTY_SOLUTIONS, CLUES, TESTIMONY } = await import("./bounties.js");
  for (const id of ["red-sands", "venus-fog", "neptune-deep"]) {
    resetLimits();
    const cookie = cookieOf(await fetch(base + "/api/player"));
    await unlock(id, cookie);
    const clues = Object.entries(CLUES[id]);
    for (const [clueId] of clues) await post(`/api/bounties/${id}/clues/${clueId}/search`, {}, cookie);
    for (const [clueId, clue] of clues) {
      const url = `/api/bounties/${id}/clues/${clueId}`;
      if (clue.key !== undefined) await post(`${url}/decode`, { key: clue.key }, cookie);
      if (clue.code !== undefined) await post(`${url}/unlock`, { code: clue.code }, cookie);
    }
    const sol = BOUNTY_SOLUTIONS[id];
    const sceneProof = sol.proof.find((p) => !p.startsWith("breakthrough"))!;
    const before = await post(`/api/bounties/${id}/accuse`, { suspect: sol.suspect, ...(await evidenceFor(id, sceneProof)) }, cookie);
    assert.equal(before.status, 409, `${id} needs the lie first`);
    const progress = await (await fetch(`${base}/api/bounties/${id}/progress`, { headers: { Cookie: cookie } })).json();
    assert.equal(progress.needsLie, true);
    assert.equal(progress.canAccuse, false);

    const [topic, said] = Object.entries(TESTIMONY[id][sol.suspect]).find(([, s]) => s.breakthrough)!;
    const url = `/api/bounties/${id}/suspects/${sol.suspect}/ask/${topic}/present`;
    const wrong = Object.keys(CLUES[id]).find((c) => !said.caughtBy!.includes(c))!;
    assert.deepEqual(await (await post(url, { clue: wrong }, cookie)).json(), { correct: false });
    const caught = await (await post(url, { clue: said.caughtBy![0] }, cookie)).json();
    assert.equal(caught.correct, true);
    // The caught lie itself backs the accusation.
    const named = await (await post(`/api/bounties/${id}/accuse`, { suspect: sol.suspect, ...(await evidenceFor(id, said.breakthrough!.id)) }, cookie)).json();
    assert.equal(named.correct, true, `${id} named with the caught lie`);
  }
});

test("game: Luna's lie is optional, and catching it counts as proof", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  const search = (c: string) => post(`/api/bounties/heart-of-luna/clues/${c}/search`, {}, cookie);
  for (const c of ["dome", "robot", "mixer", "jukebox"]) await search(c);
  const progress = await (await fetch(`${base}/api/bounties/heart-of-luna/progress`, { headers: { Cookie: cookie } })).json();
  assert.equal(progress.canAccuse, true); // four finds, no interview needed
  assert.equal(progress.needsLie, false);
  const caught = await (await post("/api/bounties/heart-of-luna/suspects/cookie/ask/night/present", { clue: "robot" }, cookie)).json();
  assert.equal(caught.correct, true);
  assert.match(caught.text, /no night guard/);
  // Gearhart's answer about the dome waits for the dome clue; it is found, so he answers.
  assert.equal((await post("/api/bounties/heart-of-luna/suspects/gearhart/ask/dome", {}, cookie)).status, 200);
  assert.equal((await post("/api/bounties/heart-of-luna/suspects/cookie/ask/lunchbox", {}, cookie)).status, 409); // servo not found
  const named = await (await post("/api/bounties/heart-of-luna/accuse", { suspect: "cookie", proof: "breakthrough-1" }, cookie)).json();
  assert.equal(named.correct, true);
});

test("game: a replay moves the Venus combination and the Neptune hiding place, and mutes changed recordings", async () => {
  const { BOUNTY_SOLUTIONS } = await import("./bounties.js");
  const replay = async (id: string, cookie: string) => {
    const res = await post(`/api/bounties/${id}/replay`, {}, cookie);
    assert.equal(res.status, 200, `${id} replay`);
  };

  // Venus: first run 418, then 735, then 296, then back to 418.
  const venus = cookieOf(await fetch(base + "/api/player"));
  assert.equal((await solve("venus-fog", "vance", venus)).status, 200);
  const caseVoice = () => fetch(`${base}/api/voice/clue/venus-fog/case`, { headers: { Cookie: venus } });
  const bandVoice = () => fetch(`${base}/api/voice/clue/venus-fog/bandstand`, { headers: { Cookie: venus } });
  assert.equal((await caseVoice()).status, 200); // first run: the recording matches
  const search = (c: string) => post(`/api/bounties/venus-fog/clues/${c}/search`, {}, venus);
  const tryCode = (code: string) => post("/api/bounties/venus-fog/clues/locker/unlock", { code }, venus);
  for (const [code, left] of [["735", "7"], ["296", "2"], ["418", "4"]]) {
    resetLimits();
    await replay("venus-fog", venus);
    const scrap = await (await search("case")).json();
    assert.match(scrap.text, new RegExp(`the digit ${left} on it`));
    await search("keys");
    await search("orchids");
    await search("bandstand");
    const voiced = code === "418";
    assert.equal((await caseVoice()).status, voiced ? 200 : 404, `case voice on ${code}`);
    assert.equal((await bandVoice()).status, 200, "an unchanged clue keeps its recording");
    for (const old of ["418", "735", "296"].filter((c) => c !== code)) {
      assert.deepEqual(await (await tryCode(old)).json(), { correct: false }, `${old} fails when the code is ${code}`);
    }
    const open = await (await tryCode(code)).json();
    assert.equal(open.correct, true, `${code} opens`);
    // The notebook shows this run's words after a refresh, too.
    const progress = await (await fetch(`${base}/api/bounties/venus-fog/progress`, { headers: { Cookie: venus } })).json();
    assert.match(progress.found.case, new RegExp(`the digit ${left} on it`));
  }

  // Neptune: C3, then C4 (the Beacon's row) after a replay.
  resetLimits();
  const neptune = cookieOf(await fetch(base + "/api/player"));
  assert.equal((await solve("neptune-deep", BOUNTY_SOLUTIONS["neptune-deep"].suspect, neptune)).status, 200);
  resetLimits();
  await replay("neptune-deep", neptune);
  for (const c of ["chamber", "sonar", "beacon"]) await post(`/api/bounties/neptune-deep/clues/${c}/search`, {}, neptune);
  const progress = await (await fetch(`${base}/api/bounties/neptune-deep/progress`, { headers: { Cookie: neptune } })).json();
  assert.match(progress.found.sonar, /Beacon's own row/);
  const dive = (code: string) => post("/api/bounties/neptune-deep/clues/chart/unlock", { code }, neptune);
  assert.deepEqual(await (await dive("C3")).json(), { correct: false });
  const found = await (await dive("C4")).json();
  assert.equal(found.correct, true);
  assert.match(found.text, /square C4/);

  // The second replay moves on again (C1, by the Aquadome), then the variant run is played to the claim.
  resetLimits();
  await post("/api/bounties/neptune-deep/accuse", { suspect: "coralie", proof: "chart", proof2: "stage-door" }, neptune);
  await replay("neptune-deep", neptune);
  for (const c of ["berth", "chamber", "sonar", "beacon", "stage-door"]) await post(`/api/bounties/neptune-deep/clues/${c}/search`, {}, neptune);
  assert.deepEqual(await (await dive("C4")).json(), { correct: false });
  const dome = await (await dive("C1")).json();
  assert.equal(dome.correct, true);
  assert.match(dome.text, /shadow of the Aquadome/);
  await post("/api/bounties/neptune-deep/suspects/coralie/ask/night/present", { clue: "stage-door" }, neptune);
  const named = await (await post("/api/bounties/neptune-deep/accuse", { suspect: "coralie", proof: "chart", proof2: "stage-door" }, neptune)).json();
  assert.equal(named.correct, true);
  await winDuel("neptune-deep", neptune);
  const claim = await post("/api/bounties/neptune-deep/claim", { suspect: "coralie" }, neptune);
  assert.equal(claim.status, 409); // a replay never pays again
  assert.equal((await claim.json()).error, "Bounty already collected");
});

test("game: an optional red-herring lie never stands in for a scene clue or the puzzle", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  await unlock("neptune-deep", cookie);
  for (const c of ["berth", "chamber", "sonar", "beacon", "stage-door"]) await post(`/api/bounties/neptune-deep/clues/${c}/search`, {}, cookie);
  assert.equal((await (await post("/api/bounties/neptune-deep/suspects/coralie/ask/night/present", { clue: "stage-door" }, cookie)).json()).correct, true);
  assert.equal((await (await post("/api/bounties/neptune-deep/suspects/brine/ask/night/present", { clue: "beacon" }, cookie)).json()).correct, true);
  const progress = await (await fetch(`${base}/api/bounties/neptune-deep/progress`, { headers: { Cookie: cookie } })).json();
  assert.equal(progress.canAccuse, false); // the chart is still unopened
  assert.equal(progress.counted, 6); // five scene clues and Coralie's lie; Brine's doesn't count
  const { accuseLabel } = await import("../shared/game.js");
  assert.equal(accuseLabel({ interviews: true, canAccuse: false, needsLie: false, foundCount: progress.counted, needed: 7 }), "Find 1 more clue");
  assert.equal((await post("/api/bounties/neptune-deep/accuse", { suspect: "coralie", proof: "stage-door", proof2: "chart" }, cookie)).status, 409);
  assert.equal((await (await post("/api/bounties/neptune-deep/clues/chart/unlock", { code: "C3" }, cookie)).json()).correct, true);
  assert.equal((await (await post("/api/bounties/neptune-deep/accuse", { suspect: "coralie", proof: "stage-door", proof2: "chart" }, cookie)).json()).correct, true);
});

test("game: the Beacon-row variant has exactly one answer, and only with the Beacon's light", () => {
  const chart = bountyById("neptune-deep")!.locations!.flatMap((l) => l.clues).find((c) => c.chart)!.chart!;
  const beacon = chart.marks.find((m) => m.name === "The Beacon")!;
  const row = beacon.cell.slice(1);
  const col = (c: string) => c.charCodeAt(0) - 64;
  const west = chart.deep.filter((c) => c.slice(1) === row && col(c) < col(beacon.cell));
  const dark = west.filter((c) => !chart.lit.includes(c));
  assert.ok(dark.length > 1, "without the light, the row alone is ambiguous");
  const edge = Math.max(...west.filter((c) => chart.lit.includes(c)).map(col));
  // The first dark square past the light's western edge
  assert.deepEqual(dark.filter((c) => col(c) === Math.max(...dark.map(col)) && col(c) < edge), ["C4"]);
});

test("game: the Guild Wire lists real closures, newest first, and the ticker mixes them with arrivals", async () => {
  const { tickerLines, wireLine } = await import("../shared/game.js");
  const cookie = cookieOf(await fetch(base + "/api/player"));
  await fetch(base + "/api/player", { method: "PATCH", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify({ callsign: "Wire Tester" }) });
  assert.equal((await solve("heart-of-luna", "cookie", cookie)).status, 200);
  const wire = await (await fetch(base + "/api/wire")).json();
  assert.ok(wire.length >= 1 && wire.length <= 6);
  assert.deepEqual(wire[0], { callsign: "Wire Tester", bountyId: "heart-of-luna", clean: true });
  assert.equal(wireLine(wire[0]), "Wire Tester closed The Heart of Luna Heist ★ clean case");
  assert.equal(wireLine({ callsign: "X", bountyId: "nope", clean: false }), null);
  assert.deepEqual(tickerLines([{ callsign: "A", bountyId: "red-sands", clean: false }], ["B arrived at the Diner", "C arrived at the Expo"]),
    ["A closed Rustlers of the Red Sands", "B arrived at the Diner", "C arrived at the Expo"]);
  assert.equal(tickerLines([], []).length, 0);
});

test("game: voice lines revalidate every play, and the culprit isn't always in the same slot", async () => {
  const { BOUNTY_SOLUTIONS } = await import("./bounties.js");
  const res = await fetch(base + "/api/voice/aurora/broadcast");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "private, no-cache");
  const slots = BOUNTIES.filter((b) => b.available).map((b) => b.suspects!.findIndex((s) => s.id === BOUNTY_SOLUTIONS[b.id].suspect));
  assert.ok(slots.every((i) => i >= 0));
  assert.ok(new Set(slots).size >= 3, `culprit slots ${slots}`);
});

test("game: Luna's replay re-deals the culprit: Gearhart framed Cookie, and the clues say so", async () => {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  assert.equal((await solve("heart-of-luna", "cookie", cookie)).status, 200);
  resetLimits();
  assert.equal((await post("/api/bounties/heart-of-luna/replay", {}, cookie)).status, 200);
  const search = async (c: string) => (await (await post(`/api/bounties/heart-of-luna/clues/${c}/search`, {}, cookie)).json()).text as string;
  assert.match(await search("robot"), /maintenance key/);
  assert.match(await search("jukebox"), /brand new/);
  assert.match(await search("mixer"), /gift shop/);
  await search("servo");
  await search("dome");
  // Cookie's account is true this time, so Servo can't break it; RB-9's wiped tape breaks Gearhart's.
  const ask = (s: string, clue: string) => post(`/api/bounties/heart-of-luna/suspects/${s}/ask/night/present`, { clue }, cookie);
  assert.deepEqual(await (await ask("cookie", "servo")).json(), { correct: false });
  const caught = await (await ask("gearhart", "robot")).json();
  assert.equal(caught.correct, true);
  assert.match(caught.text, /twelve blank hours/);
  assert.equal((await fetch(`${base}/api/voice/clue/heart-of-luna/robot`, { headers: { Cookie: cookie } })).status, 404);
  // Naming Cookie on the planted cap is wrong; Gearhart on the tape is right.
  assert.deepEqual(await (await post("/api/bounties/heart-of-luna/accuse", { suspect: "cookie", proof: "jukebox" }, cookie)).json(), { correct: false, strikesLeft: 2 });
  const right = await (await post("/api/bounties/heart-of-luna/accuse", { suspect: "gearhart", proof: "robot" }, cookie)).json();
  assert.equal(right.correct, true);
  assert.equal(right.showdown.opponent, "Dr. Otto Gearhart");
  assert.equal(right.showdown.framed, true);
  assert.ok(existsSync(path.join("client/public", right.showdown.image)), "framed portrait exists");
  assert.equal((await fetch(`${base}/api/voice/taunt/heart-of-luna`, { headers: { Cookie: cookie } })).status, 404); // Cookie's recorded taunt
  const progress = await (await fetch(`${base}/api/bounties/heart-of-luna/progress`, { headers: { Cookie: cookie } })).json();
  assert.equal(progress.accused.suspect, "gearhart");
  assert.equal(progress.caught["gearhart/night"], "breakthrough-1");
});

test("game: Saturn and Neptune want one piece of evidence for each question", async () => {
  const { BOUNTY_SOLUTIONS } = await import("./bounties.js");
  const { proofHolds } = await import("./gameRoutes.js");
  const neptune = BOUNTY_SOLUTIONS["neptune-deep"];
  assert.equal(proofHolds(neptune, "chart", "stage-door"), true);
  assert.equal(proofHolds(neptune, "breakthrough-1", "chart"), true); // either order
  assert.equal(proofHolds(neptune, "stage-door", "breakthrough-1"), false); // both answer the same question
  assert.equal(proofHolds(neptune, "chart"), false);
  assert.equal(proofHolds(BOUNTY_SOLUTIONS["red-sands"], "crates"), true); // one-question cases are unchanged
  for (const b of BOUNTIES.filter((x) => BOUNTY_SOLUTIONS[x.id]?.proofGroups)) {
    assert.equal(b.proofPrompts?.length, 2, `${b.id} asks both questions`);
    for (const id of BOUNTY_SOLUTIONS[b.id].proofGroups!.flat()) assert.ok(BOUNTY_SOLUTIONS[b.id].proof.includes(id), `${b.id}/${id} is proof`);
  }

  const cookie = cookieOf(await fetch(base + "/api/player"));
  await investigate("saturn-orrery", cookie);
  const accuse = (body: object) => post("/api/bounties/saturn-orrery/accuse", { suspect: "tuttle", ...body }, cookie);
  assert.equal((await accuse({ proof: "telescope" })).status, 400);
  assert.deepEqual(await (await accuse({ proof: "telescope", proof2: "galley" })).json(), { correct: false });
  assert.equal((await (await accuse({ proof: "galley", proof2: "luggage" })).json()).correct, true);
});

test("game: every re-dealt culprit has a complete, catchable case", async () => {
  const { solutionFor, testimonyFor, culpritChanged, secretFor, VARIANTS } = await import("./bounties.js");
  for (const [id, variants] of Object.entries(VARIANTS)) {
    const b = bountyById(id)!;
    const clueIds = new Set(b.locations!.flatMap((l) => l.clues).map((c) => c.id));
    for (let run = 0; run < variants.length; run++) {
      for (const clue of clueIds) assert.ok(secretFor(id, clue, run)?.text, `${id} run ${run} ${clue}`);
      if (!culpritChanged(id, run)) continue;
      const sol = solutionFor(id, run)!;
      const said = testimonyFor(id, run)!;
      assert.ok(b.suspects!.some((s) => s.id === sol.suspect), `${id} run ${run} culprit is a suspect`);
      const lies = Object.values(said).flatMap((t) => Object.values(t)).filter((t) => t.breakthrough);
      assert.ok(lies.length >= 1);
      for (const lie of lies) {
        assert.ok(b.breakthroughs!.includes(lie.breakthrough!.id));
        assert.ok(lie.caughtBy!.every((c) => clueIds.has(c)));
      }
      for (const p of sol.proof) assert.ok(clueIds.has(p) || lies.some((l) => l.breakthrough!.id === p), `${id} run ${run} proof ${p}`);
      for (const i of b.interviews!) for (const t of i.topics) assert.ok(said[i.suspect]?.[t.id], `${id} run ${run} ${i.suspect}/${t.id} answers`);
    }
  }
});

test("game: the travel posters and Captain Cosmo notice closed cases", async () => {
  const { cosmoLine } = await import("../shared/game.js");
  assert.equal(cosmoLine(["heart-of-luna"]), null);
  assert.match(cosmoLine(["heart-of-luna", "red-sands", "venus-fog"])!, /2 of my four big posters/);
  assert.match(cosmoLine(["red-sands", "venus-fog", "saturn-orrery", "neptune-deep"])!, /on the house/);
  for (const b of BOUNTIES.filter((x) => x.available)) assert.ok(b.aftermath, `${b.id} has an aftermath line`);
  // Luna's culprit can change on replay, so its line names nobody.
  assert.doesNotMatch(bountyById("heart-of-luna")!.aftermath!, /Cookie|Gearhart|Vela/);
});

// Only vary the player’s reaction time. Counting HTTP or database delays
// can turn an early press into a win or push a legal press past the limit.
async function lunaShotAt(t: TestContext, cookie: string, afterMs: number) {
  const visitor = visitorOf(cookie);
  const { db } = await import("./storage.js");
  const { duelShots } = await import("../shared/schema.js");
  const { and, eq } = await import("drizzle-orm");
  const row = await db.select({ drawAt: duelShots.drawAt }).from(duelShots)
    .where(and(eq(duelShots.visitorId, visitor), eq(duelShots.bountyId, "heart-of-luna"))).get();
  assert.ok(row);
  const when = Date.parse(row.drawAt) + afterMs;
  const clock = t.mock.method(Date, "now", () => when);
  try {
    const shot = await post("/api/bounties/heart-of-luna/shot", {}, cookie);
    assert.equal(shot.status, 200);
    const result = await shot.json();
    assert.equal(result.elapsed, afterMs);
    return result.won;
  } finally {
    clock.mock.restore();
  }
}

test("game: a shot faster than a human hand misses, and the duel can be drawn again", async (t) => {
  const { shotLands } = await import("../shared/game.js");
  assert.equal(shotLands(10, 600, 1000, 100), false);
  assert.equal(shotLands(140, 600, 1000, 100), true);
  const cookie = cookieOf(await fetch(base + "/api/player"));
  await investigate("heart-of-luna", cookie);
  await post("/api/bounties/heart-of-luna/accuse", { suspect: "cookie", proof: "dome" }, cookie);
  advanceDuel(850);
  assert.equal((await post("/api/bounties/heart-of-luna/draw", {}, cookie)).status, 200);
  assert.equal(await lunaShotAt(t, cookie, 99), false);
  assert.equal((await post("/api/bounties/heart-of-luna/claim", { suspect: "cookie" }, cookie)).status, 409);
  await winDuel("heart-of-luna", cookie);
  assert.equal((await post("/api/bounties/heart-of-luna/claim", { suspect: "cookie" }, cookie)).status, 200);
});

test("game: on a replay, three wrong names tear up the notebook and deal the case again", async () => {
  const { caseRun } = await import("./gameStorage.js");
  const cookie = cookieOf(await fetch(base + "/api/player"));
  assert.equal((await solve("red-sands", "quill", cookie)).status, 200);
  resetLimits();
  await post("/api/bounties/red-sands/replay", {}, cookie);
  await investigate("red-sands", cookie);
  const run = await caseRun(visitorOf(cookie), "red-sands");
  const guess = async () => (await post("/api/bounties/red-sands/accuse", { suspect: "venn", proof: "crates" }, cookie)).json();
  assert.deepEqual(await guess(), { correct: false, strikesLeft: 2 });
  assert.deepEqual(await guess(), { correct: false, strikesLeft: 1 });
  assert.deepEqual(await guess(), { correct: false, reset: true });
  assert.equal(await caseRun(visitorOf(cookie), "red-sands"), run + 1);
  const progress = await (await fetch(`${base}/api/bounties/red-sands/progress`, { headers: { Cookie: cookie } })).json();
  assert.deepEqual(progress.found, {});
  // Strikes start over with the new deal, and the first collection's seal and credits stay.
  await investigate("red-sands", cookie);
  assert.deepEqual(await guess(), { correct: false, strikesLeft: 2 });
  const player = await (await fetch(base + "/api/player", { headers: { Cookie: cookie } })).json();
  assert.ok(player.cleanBounties.includes("red-sands"));
});

test("game: Luna's deals alternate Cookie and Gearhart, and the variant tables stay in step", async () => {
  const { VARIANTS, SOLUTION_VARIANTS, TESTIMONY_VARIANTS, solutionFor } = await import("./bounties.js");
  for (const [id, sols] of Object.entries(SOLUTION_VARIANTS)) assert.equal(sols.length, VARIANTS[id]?.length, `${id} solutions`);
  for (const [id, says] of Object.entries(TESTIMONY_VARIANTS)) assert.equal(says.length, VARIANTS[id]?.length, `${id} testimony`);
  assert.deepEqual([0, 1, 2, 3].map((run) => solutionFor("heart-of-luna", run)!.suspect), ["cookie", "gearhart", "cookie", "gearhart"]);

  // Run 1 needs Gearhart's lie, then pays nothing; run 2 deals Cookie again.
  const cookie = cookieOf(await fetch(base + "/api/player"));
  assert.equal((await solve("heart-of-luna", "cookie", cookie)).status, 200);
  resetLimits();
  await post("/api/bounties/heart-of-luna/replay", {}, cookie);
  for (const c of ["dome", "robot", "servo", "mixer"]) await post(`/api/bounties/heart-of-luna/clues/${c}/search`, {}, cookie);
  assert.equal((await post("/api/bounties/heart-of-luna/accuse", { suspect: "gearhart", proof: "robot" }, cookie)).status, 409);
  await post("/api/bounties/heart-of-luna/suspects/gearhart/ask/night/present", { clue: "robot" }, cookie);
  assert.equal((await (await post("/api/bounties/heart-of-luna/accuse", { suspect: "gearhart", proof: "robot" }, cookie)).json()).correct, true);
  await winDuel("heart-of-luna", cookie);
  const claim = await post("/api/bounties/heart-of-luna/claim", { suspect: "gearhart" }, cookie);
  assert.equal(claim.status, 409);
  assert.match((await claim.json()).error, /already collected/);
  resetLimits();
  await post("/api/bounties/heart-of-luna/replay", {}, cookie);
  const robot = await (await post("/api/bounties/heart-of-luna/clues/robot/search", {}, cookie)).json();
  assert.match(robot.text, /paper diner cap/);
});

test("game: a press under 100 ms is a jump on the duel screen, and older databases gain new columns", async () => {
  const { duelPress, SHOT_FLOOR_MS } = await import("../shared/game.js");
  assert.equal(duelPress("draw", true, SHOT_FLOOR_MS - 50, 600).state, "early");
  assert.equal(duelPress("draw", false, SHOT_FLOOR_MS + 50, 600).state, "won");

  const { createClient } = await import("@libsql/client");
  const { upgradeColumns } = await import("./storage.js");
  const old = createClient({ url: "file:" + path.join(dbDir, "round23.db") });
  await old.execute("CREATE TABLE case_runs (visitor_id text NOT NULL, bounty_id text NOT NULL, runs integer DEFAULT 0 NOT NULL)");
  await old.execute("INSERT INTO case_runs VALUES ('v', 'venus-fog', 2)");
  await upgradeColumns(old);
  await upgradeColumns(old); // twice is harmless
  const row = (await old.execute("SELECT runs, strikes FROM case_runs")).rows[0];
  assert.equal(row.runs, 2);
  assert.equal(row.strikes, 0);
  old.close();

  // Two instances upgrading at once: the one that loses the race to ALTER still starts.
  const raced = createClient({ url: "file:" + path.join(dbDir, "raced.db") });
  await raced.execute("CREATE TABLE case_runs (visitor_id text NOT NULL, bounty_id text NOT NULL, runs integer DEFAULT 0 NOT NULL)");
  let altered = false;
  const loser = {
    // Sees the old table, then finds the column already added by the other instance.
    execute: async (sql: string) => {
      if (sql.startsWith("ALTER") && !altered) {
        altered = true;
        await raced.execute(sql);
        return raced.execute(sql); // the second ALTER fails: duplicate column
      }
      return raced.execute(sql);
    },
  };
  await upgradeColumns(loser as unknown as Parameters<typeof upgradeColumns>[0]);
  assert.ok((await raced.execute("PRAGMA table_info(case_runs)")).rows.some((r) => r.name === "strikes"));
  // A real failure still throws.
  const broken = { execute: async (sql: string) => (sql.startsWith("ALTER") ? Promise.reject(new Error("disk full")) : raced.execute(sql.replace("case_runs", "nope"))) };
  await assert.rejects(upgradeColumns(broken as unknown as Parameters<typeof upgradeColumns>[0]), /disk full/);
  raced.close();
});

test("game: every variant's changed words really differ from the first run", async () => {
  const { VARIANTS, CLUES } = await import("./bounties.js");
  for (const [id, variants] of Object.entries(VARIANTS)) {
    variants.forEach((v, run) => {
      for (const [clue, over] of Object.entries(v)) {
        if (over.text !== undefined) assert.notEqual(over.text, CLUES[id][clue].text, `${id} run ${run} ${clue} text changed`);
      }
    });
  }
});

// --- The Standoff (card duel before the draw) ----------------------------------------

test("standoff: the rules engine deals the notebook and scores every card the same way each time", async () => {
  const { dealStandoff, playCard, viewOf, standoffApplies } = await import("./standoff.js");
  const { standoffDeckFor } = await import("./bounties.js");
  const pool = standoffDeckFor("heart-of-luna", 1)!;
  // The pool's first five cards, in the villain's order: alibi, bluster, alibi, bluster, alibi
  const villain = pool.slice(0, 5);
  assert.deepEqual(villain.map((c) => c.kind), ["alibi", "bluster", "alibi", "bluster", "alibi"]);
  const clues = ["dome", "robot", "videophone", "mixer", "servo", "jukebox"];
  const deal = (owned: string[] = [], seed = 7) => dealStandoff({ clues, gotchas: ["breakthrough-1"], villain: pool, owned, seed, run: 1 });
  assert.equal(deal().run, 1);

  // Every case's replays, never a first play.
  for (const id of ["heart-of-luna", "red-sands", "venus-fog", "saturn-orrery", "neptune-deep"]) {
    assert.equal(standoffApplies(id, 0), false, id);
    assert.equal(standoffApplies(id, 1), true, id);
    assert.equal(standoffApplies(id, 2), true, id);
  }
  assert.equal(standoffApplies("no-such-case", 1), false);

  // The same seed deals the same cards; the whole notebook plus the three basics is in play.
  assert.deepEqual(deal(), deal());
  assert.notDeepEqual([...deal([], 7).hand, ...deal([], 7).draw], [...deal([], 8).hand, ...deal([], 8).draw]);
  const fresh = deal();
  assert.equal(fresh.hand.length, 4);
  assert.deepEqual([...fresh.hand, ...fresh.draw].sort(), [...clues, "breakthrough-1", "stare-down", "steady-hand", "tip-of-the-hat"].sort());
  assert.equal(deal(["raygun"]).hand.length, 5);
  assert.equal(deal(["raygun"]).draw.length, 5);
  assert.equal(fresh.opening, false);
  assert.equal(fresh.bandana, undefined);
  // The villain's five come from the pool: three Alibis and two Bluster, in that order.
  assert.deepEqual(fresh.villain.map((c) => c.kind), ["alibi", "bluster", "alibi", "bluster", "alibi"]);
  for (const card of fresh.villain) assert.ok(pool.some((c) => c.text === card.text), card.text);
  assert.equal(new Set(fresh.villain.map((c) => c.text)).size, 5);
  assert.equal(viewOf(fresh).villain?.kind, "alibi");
  assert.equal(viewOf(fresh).round, 1);
  assert.equal(viewOf(fresh).rounds, 5);

  // A known hand and villain, so each row of the rules can be checked on its own.
  const hand = ["robot", "videophone", "breakthrough-1", "stare-down", "steady-hand", "tip-of-the-hat"];
  const set = (over: Partial<StandoffState> = {}): StandoffState => ({ ...deal(), villain: [...villain], hand, draw: ["dome", "mixer", "servo", "jukebox"], ...over });
  const play = (card: string, over: Partial<StandoffState> = {}) => playCard(set(over), card)!;

  // Against an Alibi (broken by the robot's tape).
  assert.deepEqual(play("robot").last, { card: "robot", kind: "evidence", against: "alibi", hit: true, nerve: -2, composure: 0 });
  assert.deepEqual(play("videophone").last, { card: "videophone", kind: "evidence", against: "alibi", hit: false, nerve: 0, composure: -1 });
  assert.deepEqual(play("breakthrough-1").last, { card: "breakthrough-1", kind: "gotcha", against: "alibi", hit: true, nerve: -3, composure: 0 });
  for (const basic of ["stare-down", "steady-hand", "tip-of-the-hat"]) {
    assert.deepEqual(play(basic).last, { card: basic, kind: "basic", against: "alibi", hit: false, nerve: 0, composure: -1 }, basic);
  }
  // Against Bluster.
  assert.deepEqual(play("robot", { at: 1 }).last, { card: "robot", kind: "evidence", against: "bluster", hit: false, nerve: 0, composure: -1 });
  assert.deepEqual(play("breakthrough-1", { at: 1 }).last, { card: "breakthrough-1", kind: "gotcha", against: "bluster", hit: true, nerve: -1, composure: 0 });
  assert.deepEqual(play("stare-down", { at: 1 }).last, { card: "stare-down", kind: "basic", against: "bluster", hit: true, nerve: -1, composure: 0 });
  assert.equal(play("steady-hand", { at: 1, composure: 2 }).composure, 3);
  assert.equal(play("steady-hand", { at: 1 }).composure, 3); // never above the start
  assert.equal(play("steady-hand", { at: 1 }).last!.hit, true);
  // One card out, one drawn; Tip of the Hat draws two more.
  assert.deepEqual(play("robot").hand, ["videophone", "breakthrough-1", "stare-down", "steady-hand", "tip-of-the-hat", "dome"]);
  assert.deepEqual(play("tip-of-the-hat", { at: 1 }).hand, ["robot", "videophone", "breakthrough-1", "stare-down", "steady-hand", "dome", "mixer", "servo"]);
  assert.deepEqual(play("tip-of-the-hat", { at: 1 }).draw, ["jukebox"]);
  // Each play turns the villain's next card and counts a turn.
  assert.equal(play("robot").at, 1);
  assert.equal(play("robot").turn, 1);

  // The Holster's free play comes before the villain's first card and costs nothing.
  const quick = deal(["holster"]);
  assert.equal(quick.opening, true);
  assert.equal(viewOf(quick).villain, null);
  assert.equal(viewOf(quick).opening, true);
  const jab = play("stare-down", { opening: true });
  assert.deepEqual(jab.last, { card: "stare-down", kind: "basic", against: "opening", hit: true, nerve: -1, composure: 0 });
  assert.equal(jab.at, 0);
  assert.equal(jab.opening, false);
  assert.equal(viewOf(jab).villain?.kind, "alibi");
  assert.deepEqual(play("robot", { opening: true }).last, { card: "robot", kind: "evidence", against: "opening", hit: false, nerve: 0, composure: 0 });

  // The three endings.
  assert.equal(play("robot").outcome, undefined);
  assert.equal(play("robot", { nerve: 2 }).outcome, "broke");
  assert.equal(play("videophone", { composure: 1 }).outcome, "rattled");
  assert.equal(play("videophone", { at: 4 }).outcome, "held");
  assert.equal(play("breakthrough-1", { at: 4, nerve: 3, composure: 1 }).outcome, "broke");
  // A card that isn't in the hand, and any card once it's over, change nothing.
  assert.equal(playCard(set(), "dome"), null);
  assert.equal(playCard(play("robot", { nerve: 2 }), "videophone"), null);

  // The browser's view holds the face-up card only: no answers, no later cards.
  const seen = JSON.stringify(viewOf(set()));
  assert.equal(seen.includes("brokenBy"), false);
  assert.equal(seen.includes(quoted(villain[0].text)), true);
  for (const later of villain.slice(1)) assert.equal(seen.includes(quoted(later.text)), false);
  const over = viewOf(play("robot", { nerve: 2 }));
  assert.equal(over.outcome, "broke");
  assert.equal(over.villain, null);
});

test("standoff: every case deals three Alibis and two Bluster from a larger pool, so replays differ", async () => {
  const { dealStandoff } = await import("./standoff.js");
  const { STANDOFF_DECKS } = await import("./bounties.js");
  for (const [id, pools] of Object.entries(STANDOFF_DECKS)) {
    for (const [variant, pool] of pools.entries()) {
      assert.ok(pool, `${id} variant ${variant} has a pool`);
      assert.ok(pool.filter((c) => c.kind === "alibi").length > 3, `${id} has spare Alibis`);
      assert.ok(pool.filter((c) => c.kind === "bluster").length > 2, `${id} has spare Bluster`);
      const decks = new Set<string>();
      for (let seed = 1; seed <= 40; seed++) {
        const dealt = dealStandoff({ clues: [], gotchas: [], villain: pool, owned: [], seed, run: 1 }).villain;
        assert.deepEqual(dealt.map((c) => c.kind), ["alibi", "bluster", "alibi", "bluster", "alibi"], id);
        decks.add(dealt.map((c) => c.text).join("|"));
      }
      assert.ok(decks.size > 5, `${id}: replays meet different lines (${decks.size} decks in 40 deals)`);
    }
  }
});

test("standoff: each case's twist plays fair and never shows the browser what it hides", async () => {
  const { dealStandoff, playCard, playSlot, viewOf } = await import("./standoff.js");
  const { standoffDeckFor, STANDOFF_TWISTS } = await import("./bounties.js");
  const { shiftLetters } = await import("../shared/game.js");
  assert.deepEqual(STANDOFF_TWISTS, { "red-sands": "coded", "venus-fog": "fog", "neptune-deep": "hidden" });
  const basics = ["stare-down", "steady-hand", "tip-of-the-hat"];

  // Mars: the villain's lines arrive in code, and the decoder ring's right setting reads them.
  const marsPool = standoffDeckFor("red-sands", 1)!;
  for (const card of marsPool) assert.equal(/[a-z']/.test(card.text), false, `coded lines are capitals only: ${card.text}`);
  const keys = new Set<number>();
  for (let seed = 1; seed <= 30; seed++) {
    const mars = dealStandoff({ clues: ["pad", "crates"], gotchas: [], villain: marsPool, twist: "coded", owned: [], seed, run: 1 });
    assert.ok(mars.key! >= 1 && mars.key! <= 25, `key ${mars.key}`);
    keys.add(mars.key!);
    const view = viewOf(mars);
    const plain = mars.villain[0].text;
    assert.equal(view.villain?.kind, "alibi");
    assert.ok(view.villain && "coded" in view.villain && view.villain.coded);
    const coded = (view.villain as { text: string }).text;
    assert.notEqual(coded, plain);
    assert.equal(shiftLetters(coded, -mars.key!), plain);
    const seen = JSON.stringify(view);
    assert.equal(seen.includes(plain), false);
    assert.equal(seen.includes('"key"'), false);
  }
  assert.ok(keys.size > 5, "the cipher changes between deals");

  // Venus: while the fog is over the table, cards drawn land face down; by name they can't be
  // played (or guessed at), by place they can; when the fog lifts they all turn up.
  const venus = dealStandoff({ clues: ["case", "keys", "orchids", "fog-machine", "bandstand"], gotchas: [], villain: standoffDeckFor("venus-fog", 1)!, twist: "fog", owned: [], seed: 3, run: 1 });
  assert.deepEqual(venus.fog, [1, 3]);
  assert.equal(viewOf(venus).fog, undefined); // the first card is clear
  const first = playSlot(venus, 0)!;
  assert.deepEqual(first.fogged, []); // drawn before the fog rolled in
  assert.equal(viewOf(first).fog, true);
  const second = playSlot(first, 0)!;
  const drawn = second.hand[second.hand.length - 1];
  assert.deepEqual(second.fogged, [drawn]);
  const view = viewOf(second);
  assert.deepEqual(view.hand[view.hand.length - 1], { kind: "fogged" });
  assert.equal(JSON.stringify(view.hand).includes(`"${drawn}"`), false);
  assert.equal(playCard(second, drawn), null); // a name can't reach a face-down card
  const blind = playSlot(second, second.hand.length - 1)!;
  assert.equal(blind.last!.card, drawn);
  assert.equal(blind.fogged!.includes(drawn), false);
  let lifted = second;
  while (lifted.at <= 3 && !lifted.outcome) lifted = playSlot(lifted, 0)!;
  if (!lifted.outcome) {
    assert.deepEqual(lifted.fogged, []);
    assert.equal(viewOf(lifted).fog, undefined);
    assert.ok(viewOf(lifted).hand.every((c) => c.kind !== "fogged"));
  }

  // Neptune: one villain card is face down until a card is played into it.
  const nepPool = standoffDeckFor("neptune-deep", 1)!;
  const spots = new Set<number>();
  for (let seed = 1; seed <= 30; seed++) {
    const nep = dealStandoff({ clues: [], gotchas: [], villain: nepPool, twist: "hidden", owned: [], seed, run: 1 });
    assert.ok(nep.hidden! >= 0 && nep.hidden! < 5);
    spots.add(nep.hidden!);
  }
  assert.ok(spots.size > 2, "the face-down card moves between deals");
  const nep = { ...dealStandoff({ clues: [], gotchas: [], villain: nepPool, twist: "hidden", owned: [], seed: 1, run: 1 }), hidden: 0 };
  const face = nep.villain[0];
  const hiddenView = viewOf(nep);
  assert.deepEqual(hiddenView.villain, { kind: "hidden" });
  assert.equal(JSON.stringify(hiddenView).includes(quoted(face.text)), false);
  const turned = playSlot(nep, 0)!;
  assert.deepEqual(turned.last!.revealed, { kind: face.kind, text: face.text });
  assert.equal(turned.last!.against, face.kind);
  assert.equal(turned.hidden, undefined);
  assert.notDeepEqual(viewOf(turned).villain, { kind: "hidden" });

  // Saturn: a two-part alibi needs a clue for each claim, in either order; a caught lie
  // of the culprit's own breaks both at once.
  const saturn = standoffDeckFor("saturn-orrery", 1)!;
  const twoPart = saturn.find((c) => c.kind === "alibi" && c.andBrokenBy)!;
  assert.ok(twoPart.kind === "alibi" && twoPart.andBrokenBy);
  const [a, b] = [twoPart.brokenBy[0], twoPart.andBrokenBy[0]];
  const blank = dealStandoff({ clues: [a, b, "table"], gotchas: ["breakthrough-2"], bluffs: ["breakthrough-1"], villain: saturn, owned: [], seed: 1, run: 1 });
  const tp = { ...blank, villain: [twoPart, ...blank.villain.slice(1)], hand: [a, b, "breakthrough-2", "breakthrough-1", ...basics] };
  assert.deepEqual(viewOf(tp).villain, { kind: "alibi", text: twoPart.text, twoPart: { broken: 0 } });
  const half = playCard(tp, a)!;
  assert.deepEqual(half.last, { card: a, kind: "evidence", against: "alibi", hit: true, nerve: -1, composure: 0, split: true });
  assert.equal(half.at, 0); // the rest of the alibi still stands
  assert.deepEqual(viewOf(half).villain, { kind: "alibi", text: twoPart.text, twoPart: { broken: 1 } });
  const whole = playCard(half, b)!;
  assert.deepEqual(whole.last, { card: b, kind: "evidence", against: "alibi", hit: true, nerve: -2, composure: 0 });
  assert.equal(whole.at, 1);
  assert.equal(playCard(tp, b)!.last!.split, true); // either claim first
  assert.equal(playCard(half, a), null); // that card is spent
  assert.deepEqual(playCard(tp, "breakthrough-2")!.last, { card: "breakthrough-2", kind: "gotcha", against: "alibi", hit: true, nerve: -3, composure: 0 });
  assert.equal(JSON.stringify(viewOf(tp)).includes("andBrokenBy"), false);

  // Bluffs: someone else's caught lie shakes Bluster, lands an opening jab, and bounces off an Alibi.
  assert.equal(viewOf(tp).hand.find((c) => c.id === "breakthrough-1")?.kind, "bluff");
  assert.deepEqual(playCard(tp, "breakthrough-1")!.last, { card: "breakthrough-1", kind: "bluff", against: "alibi", hit: false, nerve: 0, composure: -1 });
  assert.deepEqual(playCard({ ...tp, at: 1 }, "breakthrough-1")!.last, { card: "breakthrough-1", kind: "bluff", against: "bluster", hit: true, nerve: -1, composure: 0 });
  assert.deepEqual(playCard({ ...tp, opening: true }, "breakthrough-1")!.last, { card: "breakthrough-1", kind: "bluff", against: "opening", hit: true, nerve: -1, composure: 0 });
});

test("standoff: the red bandana takes the first costly card, once, and keeps the card", async () => {
  const { dealStandoff, playCard, viewOf } = await import("./standoff.js");
  const { standoffDeckFor } = await import("./bounties.js");
  const pool = standoffDeckFor("heart-of-luna", 1)!;
  const dealt = dealStandoff({ clues: ["videophone", "robot"], gotchas: [], villain: pool, owned: ["bandana"], seed: 2, run: 1 });
  assert.equal(dealt.bandana, true);
  const state = { ...dealt, villain: pool.slice(0, 5), hand: ["videophone", "robot", "stare-down"], draw: ["steady-hand", "tip-of-the-hat"] };
  assert.equal(viewOf(state).bandana, true);
  // A miss against the Alibi: forgiven. Composure stays, the card comes back, the villain moves on.
  const saved = playCard(state, "videophone")!;
  assert.deepEqual(saved.last, { card: "videophone", kind: "evidence", against: "alibi", hit: false, nerve: 0, composure: 0, forgiven: true });
  assert.equal(saved.composure, 3);
  assert.deepEqual(saved.hand, ["videophone", "robot", "stare-down"]);
  assert.deepEqual(saved.draw, ["steady-hand", "tip-of-the-hat"]);
  assert.equal(saved.at, 1);
  assert.equal(saved.turn, 1);
  assert.equal(saved.bandana, false);
  assert.equal(viewOf(saved).bandana, undefined);
  // Only once.
  const after = playCard(saved, "videophone")!;
  assert.equal(after.last!.forgiven, undefined);
  assert.equal(after.composure, 2);
  // A card that costs nothing doesn't spend it.
  const hit = playCard(state, "robot")!;
  assert.equal(hit.bandana, true);
  assert.equal(hit.last!.forgiven, undefined);
  // Without the bandana, the same miss costs Composure.
  assert.equal(playCard({ ...state, bandana: undefined }, "videophone")!.composure, 2);
});

test("standoff: winning the cards widens the draw, losing narrows it, and never below 400 ms", async () => {
  const { duelWindowMs, drawWindowMs, duelStage, closeReplayDuel, withAccusation } = await import("../shared/game.js");
  assert.equal(duelWindowMs([]), drawWindowMs([]));
  assert.equal(duelWindowMs([], "held"), 500);
  assert.equal(duelWindowMs([], "broke"), 700);
  assert.equal(duelWindowMs([], "rattled"), 400);
  assert.equal(duelWindowMs(["raygun"], "rattled"), 650);
  assert.equal(duelWindowMs(["raygun", "holster"], "broke"), 1100);
  assert.equal(duelWindowMs(["raygun", "holster"]), 900);
  // Whatever the gear and however the cards fall, the window never drops under the floor.
  const { DRAW_WINDOW_FLOOR_MS, STANDOFF_WINDOW_MS } = await import("../shared/game.js");
  for (const owned of [[], ["raygun"], ["holster"], ["raygun", "holster"]]) {
    for (const outcome of ["broke", "held", "rattled"] as const) {
      assert.ok(duelWindowMs(owned, outcome) >= DRAW_WINDOW_FLOOR_MS, `${owned} ${outcome}`);
      assert.ok(duelWindowMs(owned, outcome) >= drawWindowMs(owned) + STANDOFF_WINDOW_MS[outcome]);
    }
  }

  const view = { turn: 0, round: 1, rounds: 5, nerve: 5, composure: 3, hand: [], deckLeft: 0, villain: null };
  assert.equal(duelStage(undefined), "showdown");
  assert.equal(duelStage(view), "standoff");
  assert.equal(duelStage({ ...view, outcome: "held" }), "showdown");
  const solution = { showdown: { opponent: "x", image: "y", taunt: "z" }, outro: "o" };
  const open = withAccusation({ found: {}, canAccuse: true, needsLie: false }, "gearhart", solution, true, view);
  assert.deepEqual(open.standoff, view);
  assert.equal(closeReplayDuel(open).standoff, undefined);
});

test("standoff: the villain's cards and what breaks them stay on the server", async () => {
  const { BOUNTIES, STANDOFF_BASICS } = await import("../shared/game.js");
  const { STANDOFF_DECKS, VARIANTS, CLUES, standoffDeckFor } = await import("./bounties.js");
  const { standoffApplies } = await import("./standoff.js");
  const source = readFileSync(path.join(import.meta.dirname, "..", "shared", "game.ts"), "utf8");
  assert.equal(source.includes("STANDOFF_DECKS"), false);
  assert.equal(source.includes("brokenBy"), false);
  assert.equal(source.includes("andBrokenBy"), false);
  assert.equal(source.includes("STANDOFF_TWISTS"), false);
  const shipped = JSON.stringify(BOUNTIES);
  for (const [id, decks] of Object.entries(STANDOFF_DECKS)) {
    assert.equal(decks.length, VARIANTS[id]?.length, `${id} decks match its variants`);
    const bounty = BOUNTIES.find((b) => b.id === id)!;
    for (const lie of bounty.breakthroughs ?? []) assert.equal(lie in STANDOFF_BASICS, false, lie);
    for (const deck of decks) {
      for (const card of deck ?? []) {
        assert.equal(shipped.includes(quoted(card.text)), false, card.text.slice(0, 40));
        assert.equal(source.includes(quoted(card.text)), false, card.text.slice(0, 40));
        // However the line was quoted or escaped, its opening words give it away.
        const opening = card.text.replace(/"/g, "").split(/[.!?]/)[0];
        assert.ok(opening.length > 12, opening);
        assert.equal(source.includes(opening), false, opening);
        assert.equal(shipped.includes(opening), false, opening);
        if (card.kind !== "alibi") continue;
        assert.ok(card.brokenBy.length > 0, `${id}: every alibi can be broken`);
        if (card.andBrokenBy) assert.ok(card.andBrokenBy.length > 0, `${id}: both claims of a two-part alibi can be broken`);
        for (const clue of [...card.brokenBy, ...(card.andBrokenBy ?? [])]) {
          assert.ok(CLUES[id][clue], `${id}: ${clue} is a real clue`);
          assert.equal(clue in STANDOFF_BASICS, false, clue);
        }
      }
    }
  }
  // Wherever a Standoff runs, there is a deck to run it with.
  for (const b of BOUNTIES) {
    for (let run = 0; run < 6; run++) {
      if (standoffApplies(b.id, run)) assert.ok(standoffDeckFor(b.id, run)?.length, `${b.id} run ${run} has a deck`);
    }
  }
});

test("standoff: a Luna replay plays cards before the draw; a first play never does", async () => {
  const { standoffOf } = await import("./gameStorage.js");
  const cookie = cookieOf(await fetch(base + "/api/player"));
  const visitor = visitorOf(cookie);
  const play = (body: unknown) => post("/api/bounties/heart-of-luna/standoff/play", body, cookie);

  // First play of Luna: exactly as before.
  await investigate("heart-of-luna", cookie);
  assert.equal((await play({ card: "dome", turn: 0 })).status, 409); // nobody named yet
  const first = await (await post("/api/bounties/heart-of-luna/accuse", { suspect: "cookie", proof: "servo" }, cookie)).json();
  assert.deepEqual(Object.keys(first).sort(), ["correct", "outro", "showdown"]);
  assert.equal((await progressOf("heart-of-luna", cookie)).standoff, undefined);
  assert.equal((await play({ card: "dome", turn: 0 })).status, 404);
  await winDuel("heart-of-luna", cookie);
  assert.equal((await post("/api/bounties/heart-of-luna/claim", { suspect: "cookie" }, cookie)).status, 200);
  assert.equal(await standoffOf(visitor, "heart-of-luna"), null);

  // The replay: Gearhart, and his cards. The first payout buys a Lucky Ray-Gun: a fifth card.
  resetLimits();
  assert.equal((await post("/api/shop/raygun/buy", {}, cookie)).status, 200);
  await post("/api/bounties/heart-of-luna/replay", {}, cookie);
  await investigate("heart-of-luna", cookie);
  const named = await post("/api/bounties/heart-of-luna/accuse", { suspect: "gearhart", proof: "robot" }, cookie);
  const raw = await named.text();
  const { standoff } = JSON.parse(raw);
  assert.equal(standoff.turn, 0);
  assert.equal(standoff.round, 1);
  assert.equal(standoff.rounds, 5);
  assert.equal(standoff.nerve, 5);
  assert.equal(standoff.composure, 3);
  assert.equal(standoff.hand.length, 5);
  assert.equal(standoff.deckLeft, 5); // six clues, one caught lie, three basics
  assert.equal(standoff.opening, undefined);
  assert.equal(standoff.villain.kind, "alibi");
  assert.equal(standoff.outcome, undefined);
  // Gearhart's own caught lie is a Gotcha; Luna has no other lies, so no Bluffs.
  assert.ok(standoff.hand.every((c: { kind: string }) => c.kind !== "bluff"));
  const deck = (await standoffOf(visitor, "heart-of-luna"))!.villain;
  assert.equal(standoff.villain.text, deck[0].text);
  assert.equal(raw.includes("brokenBy"), false);
  assert.equal(raw.includes(quoted(deck[0].text)), true);
  for (const later of deck.slice(1)) assert.equal(raw.includes(quoted(later.text)), false);

  // The draw stays shut until the cards are played, however long the hunter waits.
  advanceDuel(850);
  const shut = await post("/api/bounties/heart-of-luna/draw", {}, cookie);
  assert.equal(shut.status, 409);
  assert.match((await shut.json()).error, /Finish the standoff/);
  // A page loaded before the Standoff existed would shoot anyway: it is told to reload.
  const blind = await post("/api/bounties/heart-of-luna/shot", {}, cookie);
  assert.equal(blind.status, 409);
  assert.match((await blind.json()).error, /Reload this page/);

  // A refresh finds the same cards.
  assert.deepEqual((await progressOf("heart-of-luna", cookie)).standoff, standoff);
  // Bad plays: no turn, no card, two cards at once, a card not held, a place past the hand.
  assert.equal((await play({ card: "dome" })).status, 400);
  assert.equal((await play({ turn: 0 })).status, 400);
  assert.equal((await play({ card: "dome", slot: 0, turn: 0 })).status, 400);
  const missing = await play({ card: "not-a-card", turn: 0 });
  assert.equal(missing.status, 409);
  assert.match((await missing.json()).error, /isn't in your hand/);
  assert.equal((await play({ slot: 9, turn: 0 })).status, 409);

  // One card, played once by name (a page from before slots): a repeat of the same turn
  // (a double tap) changes nothing.
  const card = standoff.hand[0].id;
  const after = await (await play({ card, turn: 0 })).json();
  assert.equal(after.turn, 1);
  assert.equal(after.last.card, card);
  assert.ok(["evidence", "gotcha", "basic"].includes(after.last.kind));
  assert.equal(after.hand.some((c: { id: string }) => c.id === card), false);
  const again = await play({ slot: 0, turn: 0 });
  assert.equal(again.status, 200);
  assert.deepEqual(await again.json(), after);
  const seen = JSON.stringify(after);
  assert.equal(seen.includes("brokenBy"), false);
  assert.equal(seen.includes(quoted(deck[1].text)), true);
  for (const later of deck.slice(2)) assert.equal(seen.includes(quoted(later.text)), false);

  // Naming the culprit again does not deal a new hand.
  const renamed = await (await post("/api/bounties/heart-of-luna/accuse", { suspect: "gearhart", proof: "robot" }, cookie)).json();
  assert.deepEqual(renamed.standoff, after);

  // Play it out, then the duel runs as ever. A replay pays nothing and clears the cards.
  const outcome = await finishStandoff("heart-of-luna", cookie);
  assert.ok(["broke", "held", "rattled"].includes(outcome!), outcome);
  const done = (await progressOf("heart-of-luna", cookie)).standoff;
  assert.equal(done.villain, null);
  assert.deepEqual(await (await play({ slot: 0, turn: done.turn })).json(), done);
  await winDuel("heart-of-luna", cookie);
  const claim = await post("/api/bounties/heart-of-luna/claim", { suspect: "gearhart" }, cookie);
  assert.equal(claim.status, 409);
  assert.match((await claim.json()).error, /already collected/);
  assert.equal((await progressOf("heart-of-luna", cookie)).standoff, undefined);
  assert.equal(await standoffOf(visitor, "heart-of-luna"), null);

  // The next replay is Cookie's deck. With a Hair-Trigger Holster the hunter plays first,
  // and a Red Bandana stands ready.
  resetLimits();
  const { claimBounty } = await import("./gameStorage.js");
  await claimBounty(visitor, "red-sands", 4050); // credits for the holster and the bandana
  assert.equal((await post("/api/shop/holster/buy", {}, cookie)).status, 200);
  assert.equal((await post("/api/shop/bandana/buy", {}, cookie)).status, 200);
  await post("/api/bounties/heart-of-luna/replay", {}, cookie);
  await investigate("heart-of-luna", cookie);
  const cook = await (await post("/api/bounties/heart-of-luna/accuse", { suspect: "cookie", proof: "servo" }, cookie)).json();
  assert.equal(cook.standoff.opening, true);
  assert.equal(cook.standoff.villain, null);
  assert.equal(cook.standoff.bandana, true);
  assert.equal(cook.standoff.hand.length, 5);
  const opened = await (await play({ slot: 0, turn: 0 })).json();
  assert.equal(opened.last.against, "opening");
  assert.equal(opened.opening, undefined);
  assert.equal(opened.round, 1); // the free play is not one of the five
  assert.equal(opened.villain.text, (await standoffOf(visitor, "heart-of-luna"))!.villain[0].text);
  // Starting over clears a Standoff in progress.
  assert.notEqual(await standoffOf(visitor, "heart-of-luna"), null);
  await post("/api/bounties/heart-of-luna/replay", {}, cookie);
  assert.equal(await standoffOf(visitor, "heart-of-luna"), null);
  assert.equal((await progressOf("heart-of-luna", cookie)).standoff, undefined);
});

test("standoff: every case's replay ends in cards with its own twist, and the result reaches the draw clock", async (t) => {
  const { openStandoff, saveStandoff, standoffOf } = await import("./gameStorage.js");
  const { dealStandoff } = await import("./standoff.js");
  const { standoffDeckFor } = await import("./bounties.js");

  // Each outer case, replayed: the notebook becomes a hand, and the case's twist is on the table.
  const replayed = async (id: string, suspect: string) => {
    resetLimits();
    const cookie = cookieOf(await fetch(base + "/api/player"));
    assert.equal((await solve(id, suspect, cookie)).status, 200, `${id} first play`);
    resetLimits();
    await post(`/api/bounties/${id}/replay`, {}, cookie);
    await investigate(id, cookie);
    const raw = await (await post(`/api/bounties/${id}/accuse`, { suspect, ...(await evidenceFor(id)) }, cookie)).text();
    const named = JSON.parse(raw);
    assert.equal(named.correct, true, id);
    assert.ok(named.standoff, `${id} has cards on a replay`);
    assert.equal(named.standoff.rounds, 5, id);
    const state = (await standoffOf(visitorOf(cookie), id))!;
    assert.equal(raw.includes("brokenBy"), false, id);
    return { cookie, raw, view: named.standoff, state };
  };

  // Mars: Quill answers in code; his plain words and the cipher's key never reach the browser.
  const mars = await replayed("red-sands", "quill");
  assert.equal(mars.view.villain.coded, true);
  assert.notEqual(mars.view.villain.text, mars.state.villain[0].text);
  assert.equal(mars.raw.includes(mars.state.villain[0].text), false);
  assert.equal(mars.raw.includes('"key"'), false);
  assert.ok(mars.state.key! >= 1 && mars.state.key! <= 25);
  await winDuel("red-sands", mars.cookie);

  // Venus: the fog. A card drawn face down is played by its place; by name the server
  // refuses it, so a guess can't find out what it is.
  const venus = await replayed("venus-fog", "vance");
  assert.equal(venus.view.fog, undefined);
  const playVenus = (body: unknown) => post("/api/bounties/venus-fog/standoff/play", body, venus.cookie);
  let table = await (await playVenus({ slot: 0, turn: 0 })).json();
  if (!table.outcome) {
    assert.equal(table.fog, true);
    table = await (await playVenus({ slot: 0, turn: table.turn })).json();
  }
  if (!table.outcome && table.round <= 4) {
    const stored = (await standoffOf(visitorOf(venus.cookie), "venus-fog"))!;
    assert.equal(stored.fogged!.length > 0, table.hand.some((c: { kind: string }) => c.kind === "fogged"));
    for (const id of stored.fogged!) {
      assert.equal(JSON.stringify(table).includes(`"${id}"`), false);
      const refused = await playVenus({ card: id, turn: table.turn });
      assert.equal(refused.status, 409);
      assert.match((await refused.json()).error, /isn't in your hand/);
    }
  }
  await winDuel("venus-fog", venus.cookie);

  // Saturn: two-part alibis, and Lady Ashgrove's caught lie is a Bluff, not a Gotcha.
  const saturn = await replayed("saturn-orrery", "tuttle");
  const kinds = Object.fromEntries([...saturn.state.hand, ...saturn.state.draw].map((id) => [id, saturn.state.gotchas.includes(id) ? "gotcha" : saturn.state.bluffs?.includes(id) ? "bluff" : "other"]));
  assert.equal(kinds["breakthrough-2"], "gotcha");
  assert.equal(kinds["breakthrough-1"], "bluff");
  assert.ok(saturn.state.villain.some((c) => c.kind === "alibi" && c.andBrokenBy), "a two-part alibi is dealt");
  assert.equal(saturn.raw.includes("andBrokenBy"), false);
  await winDuel("saturn-orrery", saturn.cookie);

  // Neptune: one card face down, and Captain Brine's caught lie is a Bluff.
  const neptune = await replayed("neptune-deep", "coralie");
  assert.ok(neptune.state.hidden! >= 0 && neptune.state.hidden! < 5);
  assert.deepEqual(neptune.state.bluffs, ["breakthrough-2"]);
  assert.deepEqual(neptune.state.gotchas, ["breakthrough-1"]);
  const hiddenText = neptune.state.villain[neptune.state.hidden!].text;
  if (neptune.state.hidden === 0) {
    assert.deepEqual(neptune.view.villain, { kind: "hidden" });
    assert.equal(neptune.raw.includes(quoted(hiddenText)), false);
  }
  await winDuel("neptune-deep", neptune.cookie);

  // Luna, replayed, with the Standoff's ending set by hand so the clock can be checked.
  resetLimits();
  const cookie = cookieOf(await fetch(base + "/api/player"));
  const visitor = visitorOf(cookie);
  assert.equal((await solve("heart-of-luna", "cookie", cookie)).status, 200);
  resetLimits();
  await post("/api/bounties/heart-of-luna/replay", {}, cookie);
  await investigate("heart-of-luna", cookie);
  // Cards left over from an earlier run are dealt over, not played.
  const stale = dealStandoff({ clues: ["dome"], gotchas: [], villain: standoffDeckFor("heart-of-luna", 0)!, owned: [], seed: 1, run: 0 });
  await openStandoff(visitor, "heart-of-luna", { ...stale, outcome: "broke" });
  const fresh = await (await post("/api/bounties/heart-of-luna/accuse", { suspect: "gearhart", proof: "robot" }, cookie)).json();
  assert.equal(fresh.standoff.outcome, undefined);
  assert.equal(fresh.standoff.hand.length + fresh.standoff.deckLeft, 10);
  const mine = (await standoffOf(visitor, "heart-of-luna"))!;
  assert.equal(mine.run, 1);
  assert.equal(fresh.standoff.villain.text, mine.villain[0].text);
  assert.ok(standoffDeckFor("heart-of-luna", 1)!.some((c) => c.text === mine.villain[0].text));
  // Now set this run's ending by hand: the hunter lost their composure (-100 ms).
  assert.equal(await saveStandoff(visitor, "heart-of-luna", mine.turn, { ...mine, outcome: "rattled" }), true);
  const right = await (await post("/api/bounties/heart-of-luna/accuse", { suspect: "gearhart", proof: "robot" }, cookie)).json();
  assert.equal(right.standoff.outcome, "rattled"); // the one on record, not a new deal
  // 1.45 s after the draw is too late for a rattled 400 ms window and its 1 s allowance
  // (the plain 500 ms window would have taken it)...
  const shoot = async (afterMs: number) => {
    let draw = await post("/api/bounties/heart-of-luna/draw", {}, cookie);
    if (draw.status === 409) {
      advanceDuel(850);
      draw = await post("/api/bounties/heart-of-luna/draw", {}, cookie);
    }
    assert.equal(draw.status, 200);
    return lunaShotAt(t, cookie, afterMs);
  };
  assert.equal(await shoot(1450), false);
  // ...and 1.6 s is in time once the villain's nerve has broken (the plain window would have missed).
  const held = (await standoffOf(visitor, "heart-of-luna"))!;
  assert.equal(await saveStandoff(visitor, "heart-of-luna", held.turn, { ...held, outcome: "broke" }), true);
  assert.equal(await saveStandoff(visitor, "heart-of-luna", held.turn + 1, held), false); // a stale save loses
  assert.equal(await shoot(1600), true);
});

// --- Stability: capped feeds, a database start that retries, errors in plain words ---

test("feeds: the public pages get the newest 50 entries, and a new post is always among them", async () => {
  const { storage } = await import("./storage.js");
  const { FEED_LIMIT, feedCount } = await import("../shared/game.js");
  assert.equal(FEED_LIMIT, 50);
  const ids = (rows: { id: number }[]) => rows.map((r) => r.id);

  // Postcards: the newest 50, newest first.
  const cards = [];
  for (let i = 0; i < FEED_LIMIT + 5; i++) cards.push(await storage.createPostcard({ visitorName: "Flood", destination: "Mars", message: `card ${i}` }));
  const wall = await (await fetch(base + "/api/postcards")).json();
  assert.deepEqual(ids(wall), ids(cards).reverse().slice(0, FEED_LIMIT));

  // Predictions and dishes: the newest 50, shown most-voted first and older first among
  // equals (the order these pages had before there was a cap).
  for (const [url, create, vote] of [
    ["/api/predictions", (i: number) => storage.createPrediction({ visitorName: "Flood", prediction: `prediction ${i}` }), (id: number) => storage.votePrediction(id, "feed-test-voter")],
    ["/api/menu-items", (i: number) => storage.createMenuItem({ visitorName: "Flood", dishName: `dish ${i}`, description: "x" }), (id: number) => storage.voteMenuItem(id, "feed-test-voter")],
  ] as const) {
    const made = [];
    for (let i = 0; i < FEED_LIMIT + 5; i++) made.push(await create(i));
    // Votes for one that will stay on the page, and for one that 50 newer posts push off it.
    const kept = made[20], buried = made[2];
    assert.equal((await vote(kept.id)).status, "ok");
    assert.equal((await vote(buried.id)).status, "ok");
    const feed = await (await fetch(base + url)).json();
    const newest = made.slice(-FEED_LIMIT);
    assert.equal(feed.length, FEED_LIMIT, url);
    assert.deepEqual(ids(feed), [kept.id, ...ids(newest).filter((id) => id !== kept.id)], url);
    assert.equal(feed[0].votes, 1);
    assert.equal(ids(feed).includes(buried.id), false);
    // However many entries hold votes, a post made now is on the page.
    for (const entry of newest.slice(0, 30)) await vote(entry.id);
    const mine = await create(999);
    const after = await (await fetch(base + url)).json();
    assert.ok(ids(after).includes(mine.id), `${url}: a new post shows`);
    assert.equal(after.length, FEED_LIMIT);
    for (let i = 1; i < after.length; i++) {
      const a = after[i - 1], b = after[i];
      assert.ok(a.votes > b.votes || (a.votes === b.votes && a.id < b.id), `${url} order at ${i}`);
    }
  }

  // Each feed is read from the newest end of its table: no sort over the whole table.
  const { createClient } = await import("@libsql/client");
  const direct = createClient({ url: "file:" + process.env.DATABASE_PATH });
  for (const table of ["postcards", "predictions", "menu_items"]) {
    const plan = await direct.execute(`EXPLAIN QUERY PLAN SELECT * FROM ${table} ORDER BY id DESC LIMIT 50`);
    const detail = plan.rows.map((r) => String(r.detail)).join(" | ");
    assert.equal(/TEMP B-TREE/.test(detail), false, detail);
  }
  direct.close();

  // The heading says when it is showing only the newest rather than a count.
  assert.equal(feedCount(0), "0");
  assert.equal(feedCount(49), "49");
  assert.equal(feedCount(50), "latest 50");
  for (const [page, call] of [["voyages.tsx", "feedCount(postcards.length)"], ["expo.tsx", "feedCount(predictions.length)"], ["diner.tsx", "feedCount(communityItems.length)"]]) {
    assert.ok(readFileSync(path.join("client/src/pages", page), "utf8").includes(call), page);
  }
});

test("feeds: open pages refresh every 25 seconds, not every 5", async () => {
  const client = readFileSync("client/src/lib/queryClient.ts", "utf8");
  assert.match(client, /export const FEED_REFRESH_MS = 25_000;/);
  for (const page of ["voyages.tsx", "expo.tsx", "diner.tsx", "title.tsx"]) {
    const source = readFileSync(path.join("client/src/pages", page), "utf8");
    assert.match(source, /refetchInterval: FEED_REFRESH_MS/, page);
    for (const interval of source.matchAll(/refetchInterval: (\d+)/g)) assert.ok(Number(interval[1]) >= 25000, `${page} polls every ${interval[1]} ms`);
  }
});

test("database: a failed start is tried again by the next request, and a good one runs once", async () => {
  const { onceUntilItWorks } = await import("./storage.js");
  let runs = 0;
  const start = onceUntilItWorks(async () => {
    runs++;
    if (runs === 1) throw new Error("database unreachable");
    await wait(20);
    return "ready";
  });
  await assert.rejects(start(), /unreachable/);
  // Two requests arriving together share the one retry...
  assert.deepEqual(await Promise.all([start(), start()]), ["ready", "ready"]);
  assert.equal(runs, 2);
  // ...and nothing runs again once it has worked.
  assert.equal(await start(), "ready");
  assert.equal(runs, 2);
});

test("errors: the server answers in the game's own JSON and keeps its insides to itself", async () => {
  const { createApp, sendError } = await import("./app.js");
  const whole = createServer(createApp());
  await new Promise<void>((resolve) => whole.listen(0, "127.0.0.1", resolve));
  const at = `http://127.0.0.1:${(whole.address() as AddressInfo).port}`;
  try {
    // A path no route answers: JSON, not Express's HTML page.
    const missing = await fetch(at + "/api/no-such-thing");
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get("content-type") ?? "", /application\/json/);
    assert.deepEqual(await missing.json(), { error: "No such endpoint" });
    assert.equal((await fetch(at + "/api/no-such-thing", { method: "POST" })).status, 404);
    // Express still answers OPTIONS for a real path with the methods it takes.
    const options = await fetch(at + "/api/postcards", { method: "OPTIONS" });
    assert.equal(options.status, 200);
    assert.match(options.headers.get("allow") ?? "", /GET/);
    assert.match(options.headers.get("allow") ?? "", /POST/);
    // A body that isn't JSON: a plain line, not the parser's message.
    const garbled = await fetch(at + "/api/postcards", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{not json" });
    assert.equal(garbled.status, 400);
    assert.deepEqual(await garbled.json(), { error: "The game couldn't read that request." });
    // Real routes still work through the whole app.
    assert.equal((await fetch(at + "/api/postcards")).status, 200);
  } finally {
    whole.close();
  }

  // Anything that breaks inside: logged, and the player gets one calm line.
  const sent: { status?: number; body?: unknown } = {};
  const res = { headersSent: false, status(code: number) { sent.status = code; return this; }, json(body: unknown) { sent.body = body; return this; } };
  const quiet = console.error;
  console.error = () => undefined;
  try {
    sendError(new Error("UNIQUE constraint failed: votes.visitor_id, votes.item_type"), {} as never, res as never, () => undefined);
    assert.equal(sent.status, 500);
    assert.deepEqual(sent.body, { error: "Something went wrong on our side. Try again in a moment." });
    sendError(Object.assign(new Error("request entity too large"), { status: 413 }), {} as never, res as never, () => undefined);
    assert.equal(sent.status, 413);
    assert.deepEqual(sent.body, { error: "That's too much to send at once." });
  } finally {
    console.error = quiet;
  }
});

test("errors: the game shows its own messages and never raw server text", async () => {
  const { apiErrorMessage } = await import("../shared/game.js");
  // The game's own errors pass through.
  assert.equal(apiErrorMessage('409: {"error":"Win the showdown first"}'), "Win the showdown first");
  assert.equal(apiErrorMessage('429: {"error":"Easy there, hunter — too many actions. Try again in a few minutes."}'), "Easy there, hunter — too many actions. Try again in a few minutes.");
  // A host's error page, a bare status, or the old { message } shape never reach the player.
  assert.equal(apiErrorMessage("502: <html><head><title>502 Bad Gateway</title></head></html>"), "The game's server is having trouble. Give it a moment, then try again.");
  assert.equal(apiErrorMessage('500: {"message":"SQLITE_BUSY: database is locked"}'), "The game's server is having trouble. Give it a moment, then try again.");
  assert.equal(apiErrorMessage("504: Gateway Timeout"), "The game's server is having trouble. Give it a moment, then try again.");
  assert.equal(apiErrorMessage("404: <!DOCTYPE html><pre>Cannot POST /api/x</pre>"), "That didn't go through. Try again.");
  assert.equal(apiErrorMessage('400: {"error":""}'), "That didn't go through. Try again.");
  assert.equal(apiErrorMessage("429: Too Many Requests"), "Easy there, hunter. Too many requests. Try again in a few minutes.");
  // The request never arrived (each browser words this differently).
  for (const offline of ["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource."]) {
    assert.equal(apiErrorMessage(offline), "Couldn't reach the game. Check your connection.");
  }
  // The answer arrived but could not be read: not a connection problem, and not shown raw.
  assert.equal(apiErrorMessage("Unexpected token '<', \"<html>\" is not valid JSON"), "Something went wrong. Try again.");
  assert.equal(apiErrorMessage("undefined is not an object"), "Something went wrong. Try again.");
  // The world pages show the line as it is: nothing tacked on after it.
  for (const page of ["voyages.tsx", "expo.tsx", "diner.tsx"]) {
    const source = readFileSync(path.join("client/src/pages", page), "utf8");
    assert.equal(/errorMessage\([^)]*\)\}? Try again/.test(source), false, page);
  }
  for (const line of ["502: <html>", "404: nope", "Failed to fetch", "garbled reply", "429: slow down"]) {
    assert.equal(/try again|check your connection/i.test(apiErrorMessage(line)), true, line);
    assert.equal((apiErrorMessage(line).match(/try again/gi) ?? []).length <= 1, true, line);
  }
  for (const shown of ["<html", "SQLITE", "Bad Gateway", "Cannot POST"]) {
    for (const raw of ["502: <html><title>502 Bad Gateway</title>", '500: {"message":"SQLITE_BUSY"}', "404: Cannot POST /api/x"]) {
      assert.equal(apiErrorMessage(raw).includes(shown), false);
    }
  }
});

// --- Hunter codes: bring a hunter back on another browser or device ------------------

test("hunter code: the format has no look-alikes, and typing is forgiving", async () => {
  const { tidyHunterCode, showHunterCode, HUNTER_CODE_ALPHABET, HUNTER_CODE_LENGTH, HUNTER_CODE_EXAMPLE } = await import("../shared/game.js");
  assert.equal(HUNTER_CODE_ALPHABET.length, 32);
  assert.equal(new Set(HUNTER_CODE_ALPHABET).size, 32);
  assert.equal(/[01IO]/.test(HUNTER_CODE_ALPHABET), false);
  assert.equal(HUNTER_CODE_LENGTH, 12);
  assert.equal(showHunterCode("ABCDEFGHJKLM"), "ABCD-EFGH-JKLM");
  assert.equal(tidyHunterCode(HUNTER_CODE_EXAMPLE), "ABCDEFGHJKLM");
  assert.equal(tidyHunterCode("  abcd efgh-jklm "), "ABCDEFGHJKLM");
  assert.equal(tidyHunterCode("ABCD-EFGH-JKL"), null);    // too short
  assert.equal(tidyHunterCode("ABCD-EFGH-JKLMN"), null);  // too long
  assert.equal(tidyHunterCode("ABCD-EFGH-JKL0"), null);   // a zero is not in the alphabet
  assert.equal(tidyHunterCode("ABCD-EFGH-JKLI"), null);
  assert.equal(tidyHunterCode(""), null);
});

test("hunter code: entering it elsewhere brings the same hunter back, and only its own browser is shown it", async () => {
  const json = { "Content-Type": "application/json" };
  const visitorCookies = (res: Response) => res.headers.getSetCookie().filter((c) => c.startsWith("rf_vid="));
  const profile = async (cookie: string) => (await fetch(base + "/api/player", { headers: { Cookie: cookie } })).json();
  const codeOf = async (cookie: string, fresh = false) => {
    const res = await fetch(base + "/api/player/code" + (fresh ? "/new" : ""), { method: "POST", headers: { Cookie: cookie } });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    return (await res.json()).code as string;
  };
  const restore = (code: unknown, cookie?: string, headers: Record<string, string> = json, extra: Record<string, unknown> = {}) =>
    fetch(base + "/api/player/restore", { method: "POST", headers: { ...headers, ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify({ code, ...extra }) });

  // A hunter with something to lose.
  const mine = cookieOf(await fetch(base + "/api/player"));
  assert.equal((await solve("heart-of-luna", "cookie", mine)).status, 200);
  await send("PATCH", "/api/player", { callsign: "Keeper Kate" }, mine);
  const before = await profile(mine);
  assert.equal(before.credits, 500);
  assert.equal(before.callsign, "Keeper Kate");

  // Her code: twelve characters in fours, the same each time she asks.
  const code = await codeOf(mine);
  assert.match(code, /^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
  assert.equal(await codeOf(mine), code);
  // Nobody else is shown it, and nothing public carries it or her visitor id.
  const other = cookieOf(await fetch(base + "/api/player"));
  const theirs = await codeOf(other);
  assert.notEqual(theirs, code);
  for (const url of ["/api/player", "/api/leaderboard", "/api/wire", "/api/star-map"]) {
    const body = await (await fetch(base + url, { headers: { Cookie: mine } })).text();
    assert.equal(body.includes(code) || body.includes(code.replace(/-/g, "")), false, url);
    assert.equal(body.includes(visitorOf(mine)), false, url);
  }

  // On another device (its own cookie, with its own hunter): typed loosely, it still works.
  const moved = await restore(` ${code.toLowerCase().replace(/-/g, " ")} `, other);
  assert.equal(moved.status, 200);
  assert.equal(moved.headers.get("cache-control"), "no-store");
  assert.deepEqual(visitorCookies(moved).map((c) => c.split(";")[0]), [mine]);
  assert.match(visitorCookies(moved)[0], /HttpOnly/i);
  assert.match(visitorCookies(moved)[0], /SameSite=Lax/i);
  const arrived = await moved.text();
  assert.deepEqual(JSON.parse(arrived), { outcome: "restored", profile: before });
  assert.equal(arrived.includes(visitorOf(mine)), false);
  // The hunter that device had is left as it was, not merged and not deleted.
  assert.match((await profile(other)).callsign, /^Hunter #\d{4}$/);
  assert.equal((await profile(other)).credits, 0);
  assert.equal(await codeOf(other), theirs);

  // On a browser with no cookie at all: one cookie comes back, and it is hers.
  const blank = await restore(code);
  assert.equal(blank.status, 200);
  assert.deepEqual(visitorCookies(blank).map((c) => c.split(";")[0]), [mine]);
  // Her own browser entering her own code changes nothing, with or without `replace`.
  for (const extra of [{}, { replace: true }]) {
    const same = await restore(code, mine, json, extra);
    assert.equal(same.status, 200);
    assert.deepEqual(await same.json(), { outcome: "same" });
    assert.deepEqual(visitorCookies(same), []);
  }

  // A device whose hunter has something to lose is asked first, by the server: the page
  // cannot skip the question, whatever it believes about the hunter it is showing.
  const busy = cookieOf(await fetch(base + "/api/player"));
  await send("PATCH", "/api/player", { callsign: "Busy Bea" }, busy); // a chosen callsign is enough
  for (const extra of [{}, { replace: false }]) {
    const asked = await restore(code, busy, json, extra);
    assert.equal(asked.status, 200);
    assert.deepEqual(await asked.json(), { outcome: "ask", callsign: "Busy Bea" });
    assert.deepEqual(visitorCookies(asked), []);
  }
  assert.equal((await profile(busy)).callsign, "Busy Bea");
  for (const notYes of ["true", 1, "yes", null]) {
    const res = await restore(code, busy, json, { replace: notYes });
    assert.equal(res.status, 400, String(notYes));
    assert.deepEqual(visitorCookies(res), []);
  }
  const went = await restore(code, busy, json, { replace: true });
  assert.deepEqual(await went.json(), { outcome: "restored", profile: before });
  assert.deepEqual(visitorCookies(went).map((c) => c.split(";")[0]), [mine]);
  assert.equal((await profile(busy)).callsign, "Busy Bea"); // left behind, not changed
  resetLimits();
  const { worthKeeping } = await import("../shared/game.js");
  const nobody = { callsign: "Hunter #1234", credits: 0, suit: "silver" as const, owned: [], completedBounties: [], startedBounties: [], cleanBounties: [], items: [] };
  assert.equal(worthKeeping(nobody), false);
  for (const some of [{ credits: 1 }, { completedBounties: ["heart-of-luna"] }, { startedBounties: ["heart-of-luna"] }, { owned: ["raygun" as const] }, { items: ["decoder-ring" as const] }, { callsign: "Kate" }, { callsign: "Hunter #12345" }]) {
    assert.equal(worthKeeping({ ...nobody, ...some }), true, JSON.stringify(some));
  }

  // Wrong and malformed codes: plain refusals, and this browser stays who it was.
  const wrong = await restore("2222-2222-2222", other);
  assert.equal(wrong.status, 404);
  assert.deepEqual(await wrong.json(), { error: "No hunter answers to that code. Check it and try again." });
  assert.deepEqual(visitorCookies(wrong), []);
  for (const bad of ["", "nope", "ABCD-EFGH-JKL0", 12, null, "x".repeat(41)]) {
    const res = await restore(bad, other);
    assert.equal(res.status, 400, String(bad));
    assert.match((await res.json()).error, /12 letters and numbers, like ABCD-EFGH-JKLM/);
    assert.deepEqual(visitorCookies(res), []);
  }

  // A new code replaces the old one. (Each refusal above counted as a wrong try.)
  resetLimits();
  const next = await codeOf(mine, true);
  assert.notEqual(next, code);
  assert.equal(await codeOf(mine), next);
  assert.equal((await restore(code, other)).status, 404);
  assert.equal((await restore(next, other)).status, 200);

  // Another site cannot switch this browser's hunter: the browser marks such a request,
  // and a form cannot send JSON at all. Refusals are not counted as wrong tries, so
  // another site cannot use up a visitor's tries either.
  resetLimits();
  for (let i = 0; i < 12; i++) {
    for (const site of ["cross-site", "same-site"]) {
      const res = await restore(next, other, { ...json, "Sec-Fetch-Site": site });
      assert.equal(res.status, 403, site);
      assert.deepEqual(visitorCookies(res), []);
    }
  }
  assert.equal((await restore(next, other, { ...json, "Sec-Fetch-Site": "same-origin" })).status, 200);
  resetLimits();
  const { createApp } = await import("./app.js");
  const whole = createServer(createApp());
  await new Promise<void>((resolve) => whole.listen(0, "127.0.0.1", resolve));
  const at = `http://127.0.0.1:${(whole.address() as AddressInfo).port}`;
  try {
    // A form posted from another site arrives without the visitor's cookie. It is refused,
    // and it is not answered with any cookie at all: a new one would replace the visitor's
    // hunter with a blank one. Old browsers name the other site in Origin; new ones in
    // Sec-Fetch-Site.
    for (const type of ["application/x-www-form-urlencoded", "text/plain", "multipart/form-data; boundary=x"]) {
      for (const marks of [{ "Sec-Fetch-Site": "cross-site" }, { Origin: "https://elsewhere.example" }, { Origin: "null" }] as Record<string, string>[]) {
        const form = await fetch(at + "/api/player/restore", { method: "POST", headers: { "Content-Type": type, ...marks }, body: type.startsWith("text") ? JSON.stringify({ code: next }) : `code=${next}` });
        assert.equal(form.status, 403, type);
        assert.deepEqual(form.headers.getSetCookie(), [], `${type} ${JSON.stringify(marks)}`);
      }
      // Even with nothing marking it as another site's, a form is refused and changes nobody.
      const bare = await fetch(at + "/api/player/restore", { method: "POST", headers: { "Content-Type": type }, body: `code=${next}` });
      assert.equal(bare.status, 403, type);
      assert.equal(bare.headers.getSetCookie().some((c) => c.startsWith(mine)), false, type);
    }
    // The same holds on every route: a request another site caused is never handed a cookie.
    for (const [method, path] of [["POST", "/api/postcards"], ["POST", "/api/visitors"], ["GET", "/api/player"], ["POST", "/api/player/code"]]) {
      for (const marks of [{ "Sec-Fetch-Site": "cross-site" }, { "Sec-Fetch-Site": "same-site" }, { Origin: "https://elsewhere.example" }] as Record<string, string>[]) {
        const res = await fetch(at + path, { method, headers: marks });
        assert.deepEqual(res.headers.getSetCookie(), [], `${method} ${path} ${JSON.stringify(marks)}`);
      }
    }
    // The game's own page, on its own origin, is given one as always.
    for (const marks of [{}, { "Sec-Fetch-Site": "same-origin" }, { "Sec-Fetch-Site": "none" }, { Origin: at }] as Record<string, string>[]) {
      const res = await fetch(at + "/api/player", { headers: marks });
      assert.equal(res.headers.getSetCookie().filter((c) => c.startsWith("rf_vid=")).length, 1, JSON.stringify(marks));
    }
    // A browser that does have its cookie keeps its hunter whatever the request says.
    const kept = await fetch(at + "/api/player", { headers: { Cookie: other, "Sec-Fetch-Site": "cross-site" } });
    assert.deepEqual(kept.headers.getSetCookie(), []);
    assert.match((await kept.json()).callsign, /^Hunter #\d{4}$/);
    // The same request as the game's own page sends it does work through the whole app.
    const real = await fetch(at + "/api/player/restore", { method: "POST", headers: json, body: JSON.stringify({ code: next }) });
    assert.equal(real.status, 200);
    for (const path of ["/api/player/code", "/api/player/code/new"]) {
      const res = await fetch(at + path, { method: "POST", headers: { Cookie: other, "Sec-Fetch-Site": "cross-site" } });
      assert.equal(res.status, 403, path);
    }
  } finally {
    whole.close();
  }
  assert.equal(await codeOf(other), theirs); // the refused requests changed nothing

  // Guessing is slowed: ten wrong tries, then a wait for every code, right or wrong.
  // Right codes entered before that are not counted.
  resetLimits();
  for (let i = 0; i < 10; i++) {
    assert.equal((await restore(next, other)).status, 200);
    assert.equal((await restore("3333-3333-3333", other)).status, 404, `try ${i}`);
  }
  const slowed = await restore("3333-3333-3333", other);
  assert.equal(slowed.status, 429);
  assert.match((await slowed.json()).error, /Too many tries/);
  assert.equal((await restore(next, other)).status, 429);
  resetLimits();
  assert.equal((await restore(next, other)).status, 200);
});

test("hunter code: storage keeps one code per hunter, and a replaced code answers to nobody", async () => {
  const { keepHunterCode, hunterCodeOf, hunterForCode } = await import("./gameStorage.js");
  const a = "11111111-1111-4111-8111-111111111111", b = "22222222-2222-4222-8222-222222222222";
  assert.equal(await hunterCodeOf(a), null);
  const first = await keepHunterCode(a);
  assert.match(first, /^[2-9A-HJ-NP-Z]{12}$/);
  assert.equal(await keepHunterCode(a), first);
  assert.equal(await hunterForCode(first), a);
  // Asked for at the same moment, a hunter still ends up with one code.
  const [x, y] = await Promise.all([keepHunterCode(b), keepHunterCode(b)]);
  assert.equal(x, y);
  assert.notEqual(x, first);
  const replaced = await keepHunterCode(a, true);
  assert.notEqual(replaced, first);
  assert.equal(await hunterForCode(first), null);
  assert.equal(await hunterForCode(replaced), a);
  assert.equal(await hunterForCode("NOTACODE2222"), null);
  // Codes come from all over the alphabet (a stuck generator would repeat characters).
  const { HUNTER_CODE_ALPHABET } = await import("../shared/game.js");
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) for (const c of await keepHunterCode(a, true)) seen.add(c);
  assert.ok(seen.size > 24, `only ${seen.size} different characters`);
  for (const c of seen) assert.ok(HUNTER_CODE_ALPHABET.includes(c));
});

test("hunter cookie: opening the game gives it a fresh year, so a hunter who keeps playing is kept", async () => {
  const visitorCookies = (res: Response) => res.headers.getSetCookie().filter((c) => c.startsWith("rf_vid="));
  const first = await fetch(base + "/api/player");
  assert.equal(visitorCookies(first).length, 1);
  const mine = cookieOf(first);
  const maxAge = (cookie: string) => Number(/Max-Age=(\d+)/i.exec(cookie)?.[1]);
  assert.equal(maxAge(visitorCookies(first)[0]), 365 * 24 * 60 * 60);

  // A later visit: the same id comes back with a full year again, and the same safeguards.
  const later = await fetch(base + "/api/player", { headers: { Cookie: mine } });
  assert.deepEqual(visitorCookies(later).map((c) => c.split(";")[0]), [mine]);
  assert.equal(maxAge(visitorCookies(later)[0]), 365 * 24 * 60 * 60);
  assert.match(visitorCookies(later)[0], /HttpOnly/i);
  assert.match(visitorCookies(later)[0], /SameSite=Lax/i);
  assert.match(visitorCookies(later)[0], /Path=\//i);
  const profile = await later.json();
  assert.equal("visitorId" in profile, false);
  assert.equal(JSON.stringify(profile).includes(visitorOf(mine)), false);

  // The browser says so itself on the game's own requests; that renews too.
  const own = await fetch(base + "/api/player", { headers: { Cookie: mine, "Sec-Fetch-Site": "same-origin" } });
  assert.deepEqual(visitorCookies(own).map((c) => c.split(";")[0]), [mine]);
  // The app reads the profile at its root, so it is read on whichever page the game is loaded.
  const app = readFileSync("client/src/App.tsx", "utf8");
  assert.match(app, /function KeepHunterCookie\(\) \{\s*usePlayer\(\);/);
  assert.match(app, /<KeepHunterCookie \/>\s*<AppRouter \/>/);

  // Only the profile read renews: the feeds and other routes that pages poll stay cookie-free.
  for (const url of ["/api/leaderboard", "/api/wire", "/api/postcards", "/api/visitors", "/api/star-map", "/api/bounties/heart-of-luna/progress"]) {
    const res = await fetch(base + url, { headers: { Cookie: mine } });
    assert.deepEqual(res.headers.getSetCookie(), [], url);
  }
  // A request another site caused is never answered with a cookie, renewal included.
  for (const marks of [{ "Sec-Fetch-Site": "cross-site" }, { "Sec-Fetch-Site": "same-site" }, { Origin: "https://elsewhere.example" }] as Record<string, string>[]) {
    const res = await fetch(base + "/api/player", { headers: { Cookie: mine, ...marks } });
    assert.equal(res.status, 200);
    assert.deepEqual(res.headers.getSetCookie(), [], JSON.stringify(marks));
  }
  // A malformed cookie still gets one new id, not two.
  const mended = await fetch(base + "/api/player", { headers: { Cookie: "rf_vid=not-a-uuid" } });
  assert.equal(visitorCookies(mended).length, 1);
  assert.notEqual(cookieOf(mended), mine);
});

// --- The arcade -----------------------------------------------------------------------

// A run's clock, wound back as if the fight had lasted this long.
async function backdateRun(id: number, ms: number) {
  const { db } = await import("./storage.js");
  const { arcadeRuns } = await import("../shared/schema.js");
  const { eq } = await import("drizzle-orm");
  await db.update(arcadeRuns).set({ startedAt: Date.now() - ms }).where(eq(arcadeRuns.id, id));
}

async function closeCase(bountyId: string, cookie: string) {
  const { claimBounty } = await import("./gameStorage.js");
  await unlock(bountyId, cookie);
  await claimBounty(visitorOf(cookie), bountyId, 0);
}

test("arcade: a boss's name and fighting style stay on the server until its case is closed", async () => {
  const { ARCADE_BOSSES } = await import("./arcadeBosses.js");
  const shippedFiles = [
    path.join("shared", "arcade.ts"),
    path.join("shared", "game.ts"),
    path.join("client", "src", "pages", "arcade.tsx"),
    path.join("client", "src", "arcade", "sim.ts"),
    path.join("client", "src", "arcade", "FightScene.ts"),
    path.join("client", "src", "arcade", "PhaserGame.tsx"),
    path.join("client", "src", "arcade", "controls.ts"),
  ].map((f) => readFileSync(path.join(import.meta.dirname, "..", f), "utf8"));
  for (const file of ["arcade/pursuit.ts", "arcade/course.ts", "arcade/rivals.ts", "arcade/relay.ts", "arcade/finale.ts", "arcade/hunter.ts", "arcade/movement.ts", "components/Newsreel.tsx"]) {
    shippedFiles.push(readFileSync(path.join(import.meta.dirname, "../client/src", file), "utf8"));
  }
  const arcadeFiles = shippedFiles.filter((_, i) => i !== 1).join("\n");
  const all = shippedFiles.join("\n");
  assert.equal(all.includes("ARCADE_BOSSES"), false);
  assert.equal(all.includes("parMs"), false);
  for (const boss of Object.values(ARCADE_BOSSES)) {
    // A suspect's name is public; which suspect is the boss is not
    assert.equal(arcadeFiles.includes(boss.name), false, boss.name);
    assert.equal(all.includes(quoted(boss.taunt)), false, boss.taunt.slice(0, 30));
    for (const phase of boss.phases) assert.equal(all.includes(quoted(phase.line)), false, phase.line);
  }
  assert.equal(existsSync(path.join(import.meta.dirname, "..", "client", "public", "arcade")), false);

  const cookie = cookieOf(await fetch(base + "/api/player"));
  const locked = await (await fetch(base + "/api/arcade/bosses", { headers: { Cookie: cookie } })).json();
  assert.deepEqual(locked.bosses.map((b: { bounty: string }) => b.bounty), Object.keys(ARCADE_BOSSES));
  assert.ok(locked.bosses.every((b: Record<string, unknown>) => b.unlocked === false && !("name" in b)));
  const lockedText = JSON.stringify(locked);
  for (const boss of Object.values(ARCADE_BOSSES)) assert.equal(lockedText.includes(boss.name), false);
  assert.equal((await fetch(base + "/api/arcade/boss/heart-of-luna", { headers: { Cookie: cookie } })).status, 404);
  const asset = (url: string) => fetch(base + url, { headers: { Cookie: cookie } });
  const media = ["/api/art/boss/heart-of-luna/flatbed.webp", "/api/art/boss/heart-of-luna/boarding.webp", "/api/art/boss/heart-of-luna/spill.webp", "/api/art/boss/heart-of-luna/flourish.webp", "/api/art/boss/heart-of-luna/crossing.webp", "/api/art/boss/heart-of-luna/acting.webp", "/api/art/boss/heart-of-luna/stance.webp", "/api/art/boss/heart-of-luna/release.webp", "/api/art/boss/heart-of-luna/gesture.webp", "/api/art/boss/heart-of-luna/story.webp", "/api/art/boss/heart-of-luna/duel.webp", "/api/art/boss/heart-of-luna/rig.webp", "/api/art/boss/heart-of-luna/pilot.webp", "/api/art/boss/heart-of-luna/stunt.webp", "/api/voice/arcade/heart-of-luna/call", "/api/voice/arcade/heart-of-luna/wrap"];
  for (const url of media) assert.equal((await asset(url)).status, 404, url);
  const refused = await post("/api/arcade/runs", { bounty: "heart-of-luna", mode: "normal" }, cookie);
  assert.equal(refused.status, 404);
  assert.match((await refused.json()).error, /Close that case/);

  await closeCase("heart-of-luna", cookie);
  for (const url of media) {
    const res = await asset(url);
    assert.equal(res.status, 200, url);
    assert.match(res.headers.get("cache-control") ?? "", /private/);
  }
  const story = "/api/art/boss/heart-of-luna/story.webp";
  assert.match((await asset(story)).headers.get("cache-control") ?? "", /no-store/);
  const other = cookieOf(await fetch(base + "/api/player"));
  assert.equal((await fetch(base+story,{headers:{Cookie:other}})).status,404);
  for (const url of ["/api/art/boss/red-sands/flatbed.webp", "/api/art/boss/red-sands/boarding.webp", "/api/art/boss/red-sands/spill.webp", "/api/art/boss/red-sands/flourish.webp", "/api/art/boss/red-sands/crossing.webp", "/api/art/boss/red-sands/acting.webp", "/api/art/boss/red-sands/stance.webp", "/api/art/boss/red-sands/release.webp", "/api/art/boss/red-sands/gesture.webp", "/api/art/boss/red-sands/story.webp", "/api/art/boss/red-sands/duel.webp", "/api/art/boss/red-sands/pilot.webp", "/api/art/boss/red-sands/stunt.webp", "/api/art/boss/heart-of-luna/other.webp", "/api/voice/arcade/heart-of-luna/line", "/api/arcade/boss/constructor"]) {
    assert.equal((await asset(url)).status, 404, url);
  }
  const open = await (await fetch(base + "/api/arcade/bosses", { headers: { Cookie: cookie } })).json();
  assert.deepEqual(open.bosses[0], { bounty: "heart-of-luna", unlocked: true, name: ARCADE_BOSSES["heart-of-luna"].name });
  assert.ok(open.bosses.slice(1).every((b: Record<string, unknown>) => b.unlocked === false && !("name" in b)));
  const boss = await (await fetch(base + "/api/arcade/boss/heart-of-luna", { headers: { Cookie: cookie } })).json();
  assert.equal(boss.name, ARCADE_BOSSES["heart-of-luna"].name);
  assert.equal(boss.phases.length, 3);
  assert.equal("parMs" in boss, false);
  assert.equal((await fetch(base + "/api/arcade/boss/red-sands", { headers: { Cookie: cookie } })).status, 404);
  assert.equal((await fetch(base + "/api/arcade/boss/nowhere", { headers: { Cookie: cookie } })).status, 404);
  assert.equal((await post("/api/arcade/runs", { bounty: "red-sands", mode: "normal" }, cookie)).status, 404);
  assert.equal((await post("/api/arcade/runs", { bounty: "heart-of-luna", mode: "hard" }, cookie)).status, 400);
});

test("arcade: the server scores a run once, refuses one that can't add up, and the board keeps each hunter's best", async (t) => {
  // Both 100-second wins must run for exactly the same time. Counting
  // the HTTP round trip changes the time bonus on a busy test runner.
  const now = Date.now();
  t.mock.method(Date, "now", () => now);
  const report = (r: Partial<{ defeated: boolean; hitsTaken: number; parries: number; shotsHit: number; specials: number; phase: number }>) => ({
    defeated: false, hitsTaken: 3, parries: 0, shotsHit: 0, specials: 0, phase: 1, ...r,
  });
  const start = async (cookie: string, mode = "normal") => {
    const res = await post("/api/arcade/runs", { bounty: "heart-of-luna", mode }, cookie);
    assert.equal(res.status, 200);
    const run = await res.json();
    assert.ok(Number.isInteger(run.id) && Number.isInteger(run.seed));
    return run.id as number;
  };
  const finish = (id: number, body: unknown, cookie: string) => post(`/api/arcade/runs/${id}/finish`, body, cookie);

  const ace = cookieOf(await fetch(base + "/api/player"));
  await send("PATCH", "/api/player", { callsign: "Arcade Ace", suit: "silver" }, ace);
  await closeCase("heart-of-luna", ace);

  // Too quick to be true: nobody downs Cookie in a second
  const quick = await start(ace);
  const tooFast = await finish(quick, report({ defeated: true, hitsTaken: 0, shotsHit: 480, phase: 3 }), ace);
  assert.equal(tooFast.status, 422);
  assert.match((await tooFast.json()).error, /doesn't add up/);

  // An honest loss after a minute: scored from the damage done
  const loss = await start(ace);
  await backdateRun(loss, 80_000);
  const lossRes = await finish(loss, { ...report({ shotsHit: 300, parries: 2, specials: 1, phase: 2 }), cleared: 5 }, ace);
  assert.equal(lossRes.status, 200);
  const lossScore = await lossRes.json();
  assert.equal(lossScore.defeated, false);
  assert.equal(lossScore.score, Math.round(6000 * (310 / 480) + 200 + 5 * 75));
  assert.equal(lossScore.newBest, true);
  // Scored once, and only by its own hunter
  assert.equal((await finish(loss, report({ shotsHit: 300, phase: 2 }), ace)).status, 409);
  const rival = cookieOf(await fetch(base + "/api/player"));
  await closeCase("heart-of-luna", rival);
  assert.equal((await finish(loss, report({}), rival)).status, 404);
  assert.equal((await finish(999_999, report({}), ace)).status, 404);

  // Reports that can't be true
  const liar = await start(ace);
  await backdateRun(liar, 50_000);
  const lies = [
    { ...report({}), cleared: 200 },
    report({ shotsHit: 400, phase: 2 }), // more shots than 30 seconds allow
    report({ defeated: true, hitsTaken: 0, shotsHit: 100, phase: 3 }), // too little damage to win
    report({ defeated: true, hitsTaken: 3, shotsHit: 480, phase: 3 }), // downed and won
    report({ shotsHit: 100, specials: 9, phase: 1 }), // cards never earned
    report({ shotsHit: 10, phase: 3 }), // a phase the damage never reached
  ];
  for (const lie of lies) assert.equal((await finish(liar, lie, ace)).status, 422, JSON.stringify(lie));
  assert.equal((await finish(liar, { ...report({}), hitsTaken: -1 }, ace)).status, 400);

  // A win: far above any loss, with the time under par, the parries and the hits kept
  const win = await start(ace);
  await backdateRun(win, 100_000);
  const winRes = await (await finish(win, report({ defeated: true, hitsTaken: 1, parries: 3, shotsHit: 470, specials: 2, phase: 3 }), ace)).json();
  assert.equal(winRes.score, Math.round(10_000 + (95_000 - 80_000) / 10 + 3 * 300 + 2 * 1000));
  assert.equal(winRes.newBest, true);
  assert.equal(winRes.best, winRes.score);
  // A worse run keeps the best
  const worse = await start(ace);
  await backdateRun(worse, 45_000);
  const worseRes = await (await finish(worse, report({ shotsHit: 50 }), ace)).json();
  assert.equal(worseRes.newBest, false);
  assert.equal(worseRes.best, winRes.score);
  // Easy mode: a weaker boss, half the score
  const easy = await start(ace, "easy");
  await backdateRun(easy, 100_000);
  const easyRes = await (await finish(easy, report({ defeated: true, hitsTaken: 1, parries: 3, shotsHit: 330, specials: 2, phase: 3 }), ace)).json();
  assert.equal(easyRes.score, Math.round(winRes.score / 2));

  // The rival's loss ranks below the ace's win; one line per hunter, no visitor ids
  const rivalRun = await start(rival);
  await backdateRun(rivalRun, 60_000);
  assert.equal((await finish(rivalRun, report({ shotsHit: 200, phase: 2 }), rival)).status, 200);
  const board = await (await fetch(base + "/api/arcade/scores/heart-of-luna")).json();
  const ace1 = board.scores.filter((e: { callsign: string }) => e.callsign === "Arcade Ace");
  assert.equal(ace1.length, 1);
  assert.deepEqual(ace1[0], { callsign: "Arcade Ace", score: winRes.score, defeated: true, starred: false });
  const order = board.scores.map((e: { score: number }) => e.score);
  assert.deepEqual(order, [...order].sort((a: number, b: number) => b - a));
  assert.ok(board.scores.length <= 50);
  const text = JSON.stringify(board);
  assert.equal(text.includes(visitorOf(ace)), false);
  assert.equal(text.includes(visitorOf(rival)), false);
  assert.equal(text.includes("visitorId"), false);
  assert.equal((await fetch(base + "/api/arcade/scores/nowhere")).status, 404);

  // The hunter's own best shows on their bout
  const bosses = await (await fetch(base + "/api/arcade/bosses", { headers: { Cookie: ace } })).json();
  assert.equal(bosses.bosses[0].best, winRes.score);
});

test("arcade: an honest fight in the browser's simulation always passes the server's checks", async () => {
  const { newSim, step, reportOf } = await import("../client/src/arcade/sim.js");
  const { ARCADE_BOSSES, arcadeBossFor } = await import("./arcadeBosses.js");
  const { implausible, minKillMs } = await import("./arcade.js");
  const { ARCADE_STEP_MS } = await import("../shared/arcade.js");
  const idle = { left: false, right: false, fire: true, jump: false, dash: false, special: false };
  for (const bounty of Object.keys(ARCADE_BOSSES)) {
    for (const mode of ["normal", "easy"] as const) {
      // The quickest fight there is: every shot lands, every card is thrown, nothing hurts
      const boss = arcadeBossFor(bounty)!;
      const best = newSim(boss, mode, 7, false);
      while (!best.over && best.t < 30 * 60_000) {
        best.hero.hurtMs = 1_000_000;
        step(best, { ...idle, special: best.meter > 0 });
      }
      assert.equal(best.over, "won", `${bounty} ${mode}`);
      const won = reportOf(best);
      assert.ok(best.t >= minKillMs(bounty, mode, won.specials), `${bounty} ${mode}: no quicker than the server allows`);
      assert.equal(implausible(bounty, mode, best.t, won), null, `${bounty} ${mode} win`);
      // Standing still: the boss wins, and that report is believed too
      const loss = newSim(boss, mode, 11, true);
      while (!loss.over && loss.t < 180_000) step(loss, idle);
      assert.equal(loss.over, "lost");
      const lost = reportOf(loss);
      assert.equal(lost.hitsTaken, 3);
      assert.equal(implausible(bounty, mode, loss.t, lost), null, `${bounty} ${mode} loss`);
      // The same seed and inputs always play out the same way
      const again = newSim(boss, mode, 11, true);
      while (!again.over && again.t < 180_000) step(again, idle);
      assert.deepEqual(reportOf(again), lost);
      assert.equal(again.t, loss.t);
    }
  }
  assert.ok(ARCADE_STEP_MS > 16 && ARCADE_STEP_MS < 17);
});

// --- The mole bounty --------------------------------------------------------------------

// A hunter who has closed Luna, so may play in parties.
async function partyHunter(): Promise<string> {
  const cookie = cookieOf(await fetch(base + "/api/player"));
  await closeCase("heart-of-luna", cookie);
  return cookie;
}

const getAs = (url: string, cookie?: string) => fetch(base + url, { headers: cookie ? { Cookie: cookie } : {} });
const jsonAs = async (url: string, cookie?: string) => (await getAs(url, cookie)).json();

// A party of n hunters in the lobby: the host first.
async function makeParty(n: number): Promise<{ code: string; cookies: string[] }> {
  const host = await partyHunter();
  const made = await post("/api/party", {}, host);
  assert.equal(made.status, 200);
  const { code } = await made.json();
  assert.match(code, /^P-[A-Z2-9]{8}$/);
  const cookies = [host];
  for (let i = 1; i < n; i++) {
    const cookie = await partyHunter();
    assert.equal((await post(`/api/party/${code}/join`, {}, cookie)).status, 200);
    cookies.push(cookie);
  }
  return { code, cookies };
}

// The party's row, read and changed straight in the database (for the clocks).
async function partyRow(code: string) {
  const { db } = await import("./storage.js");
  const { parties } = await import("../shared/schema.js");
  const { eq } = await import("drizzle-orm");
  return (await db.select().from(parties).where(eq(parties.code, code)).get())!;
}
async function setPartyRow(code: string, changes: Record<string, unknown>) {
  const { db } = await import("./storage.js");
  const { parties } = await import("../shared/schema.js");
  const { eq } = await import("drizzle-orm");
  await db.update(parties).set(changes).where(eq(parties.code, code));
}

// Each seat's cookie, from each hunter's own /me.
async function cookieBySeat(code: string, cookies: string[]): Promise<Map<number, string>> {
  const seats = new Map<number, string>();
  for (const cookie of cookies) seats.set((await jsonAs(`/api/party/${code}/me`, cookie)).seat, cookie);
  return seats;
}

// Every hunter asks to vote now, then everyone votes as told.
async function voteNow(code: string, bySeat: Map<number, string>, ballot: (seat: number) => { suspect: string; mole: number | null }) {
  for (const cookie of bySeat.values()) assert.equal((await post(`/api/party/${code}/ready`, { ready: true }, cookie)).status, 200);
  for (const [seat, cookie] of bySeat) assert.equal((await post(`/api/party/${code}/vote`, ballot(seat), cookie)).status, 200, `seat ${seat} votes`);
}

const creditsOf = async (cookie: string) => (await jsonAs("/api/player", cookie)).credits as number;

test("party: joining needs Luna closed and the game's own page; seats fill to five and only the host clears them", async () => {
  const { PARTY_MAX_SEATS } = await import("../shared/party.js");
  const rookie = cookieOf(await fetch(base + "/api/player"));
  const early = await post("/api/party", {}, rookie);
  assert.equal(early.status, 403);
  assert.match((await early.json()).error, /first case/);

  const { code, cookies } = await makeParty(PARTY_MAX_SEATS);
  assert.equal((await post(`/api/party/${code}/join`, {}, rookie)).status, 403);
  // A request another site caused, or one that isn't JSON, can't join anyone up
  const late = await partyHunter();
  for (const headers of [{ "Content-Type": "application/json", "Sec-Fetch-Site": "cross-site" }, { "Content-Type": "application/x-www-form-urlencoded" }] as Record<string, string>[]) {
    const res = await fetch(base + `/api/party/${code}/join`, { method: "POST", headers: { ...headers, Cookie: late }, body: "{}" });
    assert.equal(res.status, 403);
  }
  const full = await post(`/api/party/${code}/join`, {}, late);
  assert.equal(full.status, 409);
  assert.match((await full.json()).error, /full/);
  // Joining twice keeps the same seat
  const again = await (await post(`/api/party/${code}/join`, {}, cookies[1])).json();
  assert.equal(again.you, 2);
  assert.equal(again.seats.length, PARTY_MAX_SEATS);

  // Only the host clears a seat; anyone but the host may leave
  assert.equal((await post(`/api/party/${code}/remove`, { seat: 5 }, cookies[1])).status, 403);
  assert.equal((await post(`/api/party/${code}/remove`, { seat: 1 }, cookies[0])).status, 404);
  const removed = await (await post(`/api/party/${code}/remove`, { seat: 5 }, cookies[0])).json();
  assert.deepEqual(removed.seats.map((s: { seat: number }) => s.seat), [1, 2, 3, 4]);
  assert.equal((await post(`/api/party/${code}/leave`, {}, cookies[0])).status, 409);
  assert.equal((await post(`/api/party/${code}/leave`, {}, cookies[3])).status, 200);
  assert.equal((await post(`/api/party/${code}/leave`, {}, cookies[3])).status, 404);
  assert.equal((await post(`/api/party/${code}/start`, {}, cookies[1])).status, 403);
  const started = await (await post(`/api/party/${code}/start`, {}, cookies[0])).json();
  assert.equal(started.status, "playing");
  assert.equal(started.turnSeat, 1);
  assert.equal(started.turnsTotal, 9);
  const shut = await post(`/api/party/${code}/join`, {}, late);
  assert.equal(shut.status, 409);
  assert.match((await shut.json()).error, /started/);

  // Two hunters can't start a round
  const pair = await makeParty(2);
  const tooFew = await post(`/api/party/${pair.code}/start`, {}, pair.cookies[0]);
  assert.equal(tooFew.status, 409);
  assert.match((await tooFew.json()).error, /at least 3/);

  // Codes that aren't codes, and codes nobody holds
  assert.equal((await getAs("/api/party/P-1234", late)).status, 404);
  assert.equal((await getAs("/api/party/P-AAAAAAAA", late)).status, 404);
  assert.equal((await post("/api/party/P-AAAAAAAA/join", {}, late)).status, 404);
  // Someone outside the party sees who's in it, and nothing of the case
  const outside = await jsonAs(`/api/party/${code}`, late);
  assert.equal(outside.you, null);
  assert.deepEqual(outside.notebook, []);
  assert.equal(outside.outcome, null);
  assert.equal((await getAs(`/api/party/${code}/me`, late)).status, 404);
  // Seats, never visitors
  for (const cookie of [...cookies, late]) {
    const text = JSON.stringify(await jsonAs(`/api/party/${code}`, cookie)) + JSON.stringify(await jsonAs("/api/party/mine", cookie));
    assert.equal(text.includes("visitorId"), false);
    for (const c of cookies) assert.equal(text.includes(visitorOf(c)), false);
  }
});

test("party: only the mole learns the role, the plant reads like any find, and turns go in order", async () => {
  const { PARTY_DEALS } = await import("./bounties.js");
  const { code, cookies } = await makeParty(3);
  // The lobby has no mole yet
  for (const cookie of cookies) assert.deepEqual(Object.keys(await jsonAs(`/api/party/${code}/me`, cookie)).sort(), ["canPlant", "culprit", "mole", "seat"]);
  assert.equal((await post(`/api/party/${code}/start`, {}, cookies[0])).status, 200);
  const row = await partyRow(code);
  const deal = PARTY_DEALS[row.caseId][row.variant];
  const bySeat = await cookieBySeat(code, cookies);

  // Exactly one hunter is told they're the mole; every other answer is the same for all
  const mes = await Promise.all(cookies.map((c) => jsonAs(`/api/party/${code}/me`, c)));
  assert.equal(mes.filter((m) => m.mole).length, 1);
  assert.equal(mes.find((m) => m.mole).seat, row.moleSeat);
  assert.ok(mes.every((m) => m.canPlant === m.mole));
  // The mole knows whom they're covering for; nobody else is told
  assert.ok(mes.every((m) => m.culprit === (m.mole ? deal.culprit : null)));
  assert.deepEqual(Object.keys(mes[0]).sort(), Object.keys(mes[1]).sort());
  const sameForAll = async () => {
    const views = await Promise.all(cookies.map((c) => jsonAs(`/api/party/${code}`, c)));
    const stripped = views.map(({ you: _you, ...rest }) => rest);
    for (const v of stripped) assert.deepEqual(v, stripped[0]);
    for (const v of views) assert.equal(JSON.stringify(v).includes("mole"), false);
    return views[0];
  };
  await sameForAll();

  const moleCookie = bySeat.get(row.moleSeat!)!;
  const honestCookie = [...bySeat].find(([s]) => s !== row.moleSeat)![1];
  const catcher = deal.testimony[deal.culprit].night.caughtBy![0];
  const plantable = ["bandstand", "coatcheck", "hatch", "booth", "desk", "luggage"].filter((s) => s !== deal.fake.contradictedBy && s !== catcher);
  let planted = false;
  let honestTried = false;
  const actions: { spot?: string; suspect?: string; topic?: string }[] = [
    { spot: catcher },
    { suspect: deal.culprit, topic: "night" },
    { spot: deal.fake.contradictedBy },
    { suspect: "vela", topic: "night" },
    { suspect: "dusty", topic: "night" },
    { suspect: "ashgrove", topic: "night" },
    { suspect: "lune", topic: "night" },
    { suspect: "vela", topic: "night" },
  ];
  for (let turn = 1; turn <= 9; turn++) {
    const view = await sameForAll();
    assert.equal(view.status, "playing");
    assert.equal(view.turnSeat, [1, 2, 3][(turn - 1) % 3]);
    const mover = bySeat.get(view.turnSeat)!;
    const waiting = [...bySeat].find(([s]) => s !== view.turnSeat)![1];
    const wrong = await post(`/api/party/${code}/search`, { spot: plantable[0] }, waiting);
    assert.equal(wrong.status, 409);
    assert.match((await wrong.json()).error, /isn't your turn/);

    if (view.turnSeat === row.moleSeat && !planted) {
      for (const spot of [catcher, deal.fake.contradictedBy]) assert.equal((await post(`/api/party/${code}/search`, { spot, plant: true }, mover)).status, 409, `can't plant at ${spot}`);
      const spot = plantable.find((s) => !view.notebook.some((e: { spot?: string }) => e.spot === s))!;
      assert.equal((await post(`/api/party/${code}/search`, { spot, plant: true }, mover)).status, 200);
      planted = true;
      const entry = (await jsonAs(`/api/party/${code}`, mover)).notebook.at(-1);
      // The same shape as every real find: kind, spot, text, nothing more
      assert.deepEqual(Object.keys(entry).sort(), ["kind", "n", "seat", "spot", "text"]);
      assert.equal(entry.text, deal.fake.text);
      const real = (await jsonAs(`/api/party/${code}`, mover)).notebook.find((e: { kind: string; n: number }) => e.kind === "search" && e.n !== entry.n);
      if (real) assert.deepEqual(Object.keys(real).sort(), Object.keys(entry).sort());
      assert.equal((await jsonAs(`/api/party/${code}/me`, mover)).canPlant, false);
      continue;
    }
    if (view.turnSeat === row.moleSeat && planted) {
      const twice = await post(`/api/party/${code}/search`, { spot: plantable.at(-1), plant: true }, mover);
      assert.equal(twice.status, 409);
    }
    if (view.turnSeat !== row.moleSeat && !honestTried) {
      const open = plantable.find((s) => !view.notebook.some((e: { spot?: string }) => e.spot === s));
      const refused = await post(`/api/party/${code}/search`, { spot: open, plant: true }, mover);
      assert.equal(refused.status, 403);
      honestTried = true;
    }
    const action = actions.shift()!;
    if (action.spot) {
      const done = await (await post(`/api/party/${code}/search`, { spot: action.spot }, mover)).json();
      assert.equal(done.notebook.at(-1).text, deal.clues[action.spot]);
      assert.equal((await post(`/api/party/${code}/search`, { spot: action.spot }, bySeat.get(done.turnSeat)!)).status, 409);
    } else {
      const done = await (await post(`/api/party/${code}/ask`, { suspect: action.suspect, topic: action.topic }, mover)).json();
      const entry = done.notebook.at(-1);
      // Once the real clue is found, the culprit's lie cracks
      if (action.suspect === deal.culprit) {
        assert.equal(entry.cracked, true);
        assert.equal(entry.text, deal.testimony[deal.culprit].night.breakthrough);
      }
    }
  }
  assert.ok(planted && honestTried);
  const voting = await sameForAll();
  assert.equal(voting.status, "voting");
  assert.equal(voting.turnSeat, null);
  assert.equal((await post(`/api/party/${code}/search`, { spot: plantable[0] }, honestCookie)).status, 409);
  assert.equal((await jsonAs(`/api/party/${code}/me`, moleCookie)).canPlant, false);
  // A question that needs a spot nobody searched stays shut
  const fresh = await makeParty(3);
  await post(`/api/party/${fresh.code}/start`, {}, fresh.cookies[0]);
  const shut = await post(`/api/party/${fresh.code}/ask`, { suspect: "dusty", topic: "crate" }, fresh.cookies[0]);
  assert.equal(shut.status, 404);
  assert.equal((await post(`/api/party/${fresh.code}/search`, { spot: "attic" }, fresh.cookies[0])).status, 404);
  // Two presses at once take one turn
  const both = await Promise.all(["hatch", "luggage"].map((spot) => post(`/api/party/${fresh.code}/search`, { spot }, fresh.cookies[0])));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await jsonAs(`/api/party/${fresh.code}`, fresh.cookies[0])).notebook.length, 1);
});

test("party: a turn left too long passes, and votes stay secret until they're counted", async () => {
  const { PARTY_TURN_MS, PARTY_VOTE_MS } = await import("../shared/party.js");
  const { PARTY_DEALS } = await import("./bounties.js");
  const { code, cookies } = await makeParty(3);
  await post(`/api/party/${code}/start`, {}, cookies[0]);
  const bySeat = await cookieBySeat(code, cookies);
  // Seat 1 walks away for two turns' worth: seats 1 and 2 pass, seat 3 is up
  await setPartyRow(code, { turnStartedAt: Date.now() - 2 * PARTY_TURN_MS - 1000 });
  const version = (await jsonAs(`/api/party/${code}/version`, cookies[1])).version;
  const view = await jsonAs(`/api/party/${code}`, cookies[1]);
  assert.equal(view.version, version);
  assert.equal(view.turnSeat, 3);
  assert.deepEqual(view.notebook.map((e: { kind: string; seat: number }) => [e.kind, e.seat]), [["pass", 1], ["pass", 2]]);
  assert.ok(view.turnEndsAt > Date.now());
  const mine = await jsonAs("/api/party/mine", bySeat.get(3));
  assert.deepEqual(mine.parties, [{ code, status: "playing", yourTurn: true, seats: 3 }]);
  assert.equal((await jsonAs("/api/party/mine", bySeat.get(1))).parties[0].yourTurn, false);

  // Vote before the vote opens: refused
  assert.equal((await post(`/api/party/${code}/vote`, { suspect: "lune", mole: null }, cookies[0])).status, 409);
  for (const cookie of cookies) await post(`/api/party/${code}/ready`, { ready: true }, cookie);
  const row = await partyRow(code);
  const deal = PARTY_DEALS[row.caseId][row.variant];
  const honest = [1, 2, 3].filter((s) => s !== row.moleSeat);
  // Bad ballots
  assert.equal((await post(`/api/party/${code}/vote`, { suspect: "nobody", mole: null }, bySeat.get(honest[0]))).status, 404);
  assert.equal((await post(`/api/party/${code}/vote`, { suspect: deal.culprit, mole: honest[0] }, bySeat.get(honest[0]))).status, 404);
  assert.equal((await post(`/api/party/${code}/vote`, { suspect: deal.culprit, mole: 9 }, bySeat.get(honest[0]))).status, 404);
  // One honest vote in: the others see that a vote was cast, never what it was
  assert.equal((await post(`/api/party/${code}/vote`, { suspect: deal.culprit, mole: row.moleSeat }, bySeat.get(honest[0]))).status, 200);
  assert.equal((await post(`/api/party/${code}/vote`, { suspect: deal.culprit, mole: null }, bySeat.get(honest[0]))).status, 409);
  for (const cookie of cookies) {
    const v = await jsonAs(`/api/party/${code}`, cookie);
    assert.equal(v.status, "voting");
    assert.equal(v.outcome, null);
    assert.deepEqual(v.seats.map((s: { voted: boolean }) => s.voted), [1, 2, 3].map((s) => s === honest[0]));
    assert.equal(JSON.stringify(v).includes(`"mole"`), false);
  }
  // The others never vote: when time's up, the one vote cast is the answer
  const before = await Promise.all(honest.map((s) => creditsOf(bySeat.get(s)!)));
  await setPartyRow(code, { voteEndsAt: Date.now() - PARTY_VOTE_MS / 2 });
  const done = await jsonAs(`/api/party/${code}`, cookies[0]);
  assert.equal(done.status, "done");
  assert.equal(done.outcome.culprit, deal.culprit);
  assert.equal(done.outcome.named, deal.culprit);
  assert.equal(done.outcome.honestWin, true);
  assert.equal(done.outcome.unmasked, true);
  assert.equal(done.outcome.moleSeat, row.moleSeat);
  assert.deepEqual(done.outcome.votes.find((v: { seat: number }) => v.seat === honest[1]), { seat: honest[1], suspect: null, mole: null });
  const after = await Promise.all(honest.map((s) => creditsOf(bySeat.get(s)!)));
  assert.deepEqual(after.map((c, i) => c - before[i]), [250, 250]);
  // Finished parties drop off the start menu, and an outsider still sees no outcome
  assert.deepEqual((await jsonAs("/api/party/mine", cookies[0])).parties, []);
  assert.equal((await jsonAs(`/api/party/${code}`, await partyHunter())).outcome, null);
});

test("party: the winning side's pay, a tie that names nobody, and three paid rounds a day", async () => {
  const { PARTY_DEALS } = await import("./bounties.js");
  const { PARTY_PAY } = await import("../shared/party.js");
  // Round 1: the mole leads the party astray
  const host = await partyHunter();
  const round = async (others: string[]) => {
    const made = await (await post("/api/party", {}, host)).json();
    for (const c of others) await post(`/api/party/${made.code}/join`, {}, c);
    await post(`/api/party/${made.code}/start`, {}, host);
    const row = await partyRow(made.code);
    return { code: made.code as string, row, deal: PARTY_DEALS[row.caseId][row.variant], bySeat: await cookieBySeat(made.code, [host, ...others]) };
  };
  const friends = [await partyHunter(), await partyHunter()];
  const all = [host, ...friends];
  const start = await Promise.all(all.map(creditsOf));
  const one = await round(friends);
  const wrong = one.deal.culprit === "vela" ? "dusty" : "vela";
  await voteNow(one.code, one.bySeat, () => ({ suspect: wrong, mole: null }));
  const lost = await jsonAs(`/api/party/${one.code}`, host);
  assert.equal(lost.outcome.honestWin, false);
  assert.equal(lost.outcome.named, wrong);
  for (const [seat, cookie] of one.bySeat) {
    const expected = seat === one.row.moleSeat ? PARTY_PAY.finish + PARTY_PAY.win : PARTY_PAY.finish;
    assert.equal(lost.outcome.pay.find((p: { seat: number }) => p.seat === seat).amount, expected);
    assert.equal((await creditsOf(cookie)) - start[all.indexOf(cookie)], expected);
  }
  // Round 2: three different names is no majority, so nobody's named and the mole wins
  const two = await round(friends);
  const names = ["vela", "dusty", "lune"];
  await voteNow(two.code, two.bySeat, (seat) => ({ suspect: names[seat - 1], mole: null }));
  const split = await jsonAs(`/api/party/${two.code}`, host);
  assert.equal(split.outcome.named, null);
  assert.equal(split.outcome.honestWin, false);
  // Round 3 pays; round 4 the same day is played for nothing
  const three = await round(friends);
  await voteNow(three.code, three.bySeat, () => ({ suspect: three.deal.culprit, mole: null }));
  const paid = await jsonAs(`/api/party/${three.code}`, host);
  assert.equal(paid.outcome.honestWin, true);
  assert.ok(paid.outcome.pay.every((p: { amount: number; capped: boolean }) => p.amount > 0 && !p.capped));
  const before4 = await Promise.all(all.map(creditsOf));
  const four = await round(friends);
  await voteNow(four.code, four.bySeat, () => ({ suspect: four.deal.culprit, mole: null }));
  const unpaid = await jsonAs(`/api/party/${four.code}`, host);
  assert.ok(unpaid.outcome.pay.every((p: { amount: number; capped: boolean }) => p.amount === 0 && p.capped));
  assert.deepEqual(await Promise.all(all.map(creditsOf)), before4);
  // A newcomer at the same table is still paid
  const newcomer = await partyHunter();
  const five = await round([friends[0], newcomer]);
  await voteNow(five.code, five.bySeat, () => ({ suspect: five.deal.culprit, mole: null }));
  const mixed = await jsonAs(`/api/party/${five.code}`, host);
  const newSeat = (await jsonAs(`/api/party/${five.code}/me`, newcomer)).seat;
  for (const p of mixed.outcome.pay) assert.equal(p.capped, p.seat !== newSeat);
});

test("party: the party case stays off the Wanted board and the solo routes, and its answers never ship", async () => {
  const { PARTY_CASES } = await import("../shared/party.js");
  const { PARTY_DEALS } = await import("./bounties.js");
  const { readdirSync, statSync } = await import("fs");
  for (const c of PARTY_CASES) {
    assert.equal(BOUNTIES.some((b) => b.id === c.id), false);
    assert.equal(bountyById(c.id), undefined);
  }
  const cookie = await partyHunter();
  assert.equal((await getAs("/api/bounties/gala-purse/progress", cookie)).status, 404);
  assert.equal((await post("/api/bounties/gala-purse/clues/booth/search", {}, cookie)).status, 404);
  assert.equal((await post("/api/bounties/gala-purse/suspects/lune/ask/night", {}, cookie)).status, 404);
  assert.equal((await post("/api/bounties/gala-purse/accuse", { suspect: "lune" }, cookie)).status, 404);
  assert.equal(JSON.stringify(await jsonAs("/api/player", cookie)).includes("gala-purse"), false);

  // Everything that ships to the browser: shared/ and the client's source
  const shipped: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(ts|tsx|css|html|json)$/.test(name)) shipped.push(readFileSync(full, "utf8"));
    }
  };
  walk(path.join(import.meta.dirname, "..", "shared"));
  walk(path.join(import.meta.dirname, "..", "client", "src"));
  const text = shipped.join("\n");
  for (const deals of Object.values(PARTY_DEALS)) {
    for (const deal of deals) {
      const secrets = [deal.fake.text, deal.outro, ...Object.values(deal.clues)];
      for (const topics of Object.values(deal.testimony)) {
        for (const line of Object.values(topics)) secrets.push(line.text, ...(line.breakthrough ? [line.breakthrough] : []));
      }
      for (const secret of secrets) assert.equal(text.includes(secret.slice(0, 40)), false, secret.slice(0, 40));
    }
  }
});
