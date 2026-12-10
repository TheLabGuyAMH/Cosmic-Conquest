import { sqliteTable, text, integer, uniqueIndex, index } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { SUIT_IDS } from "./game.js";

// Postcards from Space Tourism world
export const postcards = sqliteTable("postcards", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorName: text("visitor_name").notNull(),
  destination: text("destination").notNull(),
  message: text("message").notNull(),
  createdAt: text("created_at").notNull(),
});

export const insertPostcardSchema = createInsertSchema(postcards).omit({ id: true, createdAt: true }).extend({
  visitorName: z.string().min(1).max(50),
  destination: z.string().min(1).max(50),
  message: z.string().min(1).max(500),
});
export type InsertPostcard = z.infer<typeof insertPostcardSchema>;
export type Postcard = typeof postcards.$inferSelect;

// Time Capsule predictions from World's Fair
export const predictions = sqliteTable("predictions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorName: text("visitor_name").notNull(),
  prediction: text("prediction").notNull(),
  votes: integer("votes").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const insertPredictionSchema = createInsertSchema(predictions).omit({ id: true, votes: true, createdAt: true }).extend({
  visitorName: z.string().min(1).max(50),
  prediction: z.string().min(1).max(500),
});
export type InsertPrediction = z.infer<typeof insertPredictionSchema>;
export type Prediction = typeof predictions.$inferSelect;

// Community menu items from Astro Diner
export const menuItems = sqliteTable("menu_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorName: text("visitor_name").notNull(),
  dishName: text("dish_name").notNull(),
  description: text("description").notNull(),
  votes: integer("votes").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const insertMenuItemSchema = createInsertSchema(menuItems).omit({ id: true, votes: true, createdAt: true }).extend({
  visitorName: z.string().min(1).max(50),
  dishName: z.string().min(1).max(100),
  description: z.string().min(1).max(500),
});
export type InsertMenuItem = z.infer<typeof insertMenuItemSchema>;
export type MenuItem = typeof menuItems.$inferSelect;

// Visitor log — tracks who visited which world
export const visitors = sqliteTable("visitors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorId: text("visitor_id").notNull(),
  visitorName: text("visitor_name").notNull(),
  world: text("world").notNull(),
  action: text("action").notNull(),
  createdAt: text("created_at").notNull(),
});

export const insertVisitorSchema = createInsertSchema(visitors).omit({ id: true, visitorId: true, createdAt: true }).extend({
  visitorName: z.string().min(1).max(50),
  world: z.string().min(1).max(50),
  action: z.string().min(1).max(50),
});
export type InsertVisitor = z.infer<typeof insertVisitorSchema>;
export type Visitor = typeof visitors.$inferSelect;
// What the API returns: visitorId is the visitor's vote cookie and stays server-side.
export type PublicVisitor = Omit<Visitor, "visitorId">;

// Vote tracking — prevents duplicate votes per visitor
export const votes = sqliteTable("votes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorId: text("visitor_id").notNull(),
  itemType: text("item_type").notNull(), // "prediction" | "menuItem"
  itemId: integer("item_id").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [
  uniqueIndex("votes_visitor_item_unique").on(table.visitorId, table.itemType, table.itemId),
]);

export const insertVoteSchema = createInsertSchema(votes).omit({ id: true }).extend({
  visitorId: z.string().min(1),
  itemType: z.enum(["prediction", "menuItem"]),
  itemId: z.number().int().positive(),
});
export type InsertVote = z.infer<typeof insertVoteSchema>;
export type Vote = typeof votes.$inferSelect;

// Bounty Hunter game — one profile per visitor cookie
export const players = sqliteTable("players", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorId: text("visitor_id").notNull(),
  callsign: text("callsign").notNull(),
  credits: integer("credits").notNull().default(0),
  suit: text("suit").notNull().default("silver"),
  owned: text("owned").notNull().default("[]"), // JSON array of ShopItemId
  createdAt: text("created_at").notNull(),
}, (table) => [
  uniqueIndex("players_visitor_unique").on(table.visitorId),
]);
export type Player = typeof players.$inferSelect;

export const updatePlayerSchema = z.object({
  callsign: z.string().trim().min(1).max(24).optional(),
  suit: z.enum(SUIT_IDS).optional(),
}).refine((v) => v.callsign !== undefined || v.suit !== undefined, { message: "Nothing to update" });

// Bounties a player has completed (reward paid once per bounty)
export const bountyClaims = sqliteTable("bounty_claims", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorId: text("visitor_id").notNull(),
  bountyId: text("bounty_id").notNull(),
  reward: integer("reward").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [
  uniqueIndex("bounty_claims_visitor_bounty_unique").on(table.visitorId, table.bountyId),
]);
export type BountyClaim = typeof bountyClaims.$inferSelect;

// Items in a hunter's satchel (found once, kept for later bounties)
export const playerItems = sqliteTable("player_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorId: text("visitor_id").notNull(),
  itemId: text("item_id").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [
  uniqueIndex("player_items_visitor_item_unique").on(table.visitorId, table.itemId),
]);

// Clues a hunter has found in a bounty (the server hands out clue text)
export const clueFinds = sqliteTable("clue_finds", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorId: text("visitor_id").notNull(),
  bountyId: text("bounty_id").notNull(),
  clueId: text("clue_id").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [
  uniqueIndex("clue_finds_visitor_bounty_clue_unique").on(table.visitorId, table.bountyId, table.clueId),
]);

// The server's record of a draw. Claim pays only after this row says the shot landed.
export const duelShots = sqliteTable("duel_shots", {
  visitorId: text("visitor_id").notNull(),
  bountyId: text("bounty_id").notNull(),
  drawAt: text("draw_at").notNull(),
  won: integer("won").notNull().default(0),
}, (table) => [
  uniqueIndex("duel_shots_visitor_bounty_unique").on(table.visitorId, table.bountyId),
]);

// A Standoff (the card duel before the draw) in progress or just finished. `state` is the
// rules engine's JSON (server/standoff.ts); `turn` lets a double tap play only once.
export const standoffs = sqliteTable("standoffs", {
  visitorId: text("visitor_id").notNull(),
  bountyId: text("bounty_id").notNull(),
  turn: integer("turn").notNull().default(0),
  state: text("state").notNull(),
}, (table) => [
  uniqueIndex("standoffs_visitor_bounty_unique").on(table.visitorId, table.bountyId),
]);

// A fight in the arcade: opened when the hunter steps into the ring, scored once when it
// ends. The server keeps the clock (`started_at`, `finished_at`, in ms) and the score.
export const arcadeRuns = sqliteTable("arcade_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorId: text("visitor_id").notNull(),
  bountyId: text("bounty_id").notNull(),
  mode: text("mode").notNull(),
  seed: integer("seed").notNull(),
  startedAt: integer("started_at").notNull(),
  finishedAt: integer("finished_at"),
  score: integer("score"),
  defeated: integer("defeated").notNull().default(0),
  summary: text("summary"),
}, (table) => [
  index("arcade_runs_bounty_score").on(table.bountyId, table.score),
  index("arcade_runs_visitor").on(table.visitorId),
]);

// The mole bounty: one party per invite code, its seats, every turn taken (the shared
// notebook), the votes and what each hunter was paid. Who the mole is and which entry
// was planted are only ever read by the server.
export const parties = sqliteTable("parties", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull(),
  caseId: text("case_id").notNull(),
  variant: integer("variant").notNull().default(0),
  status: text("status").notNull().default("lobby"),
  turnSeat: integer("turn_seat"),
  turnStartedAt: integer("turn_started_at"),
  turnsTaken: integer("turns_taken").notNull().default(0),
  moleSeat: integer("mole_seat"),
  planted: integer("planted").notNull().default(0),
  version: integer("version").notNull().default(1),
  voteEndsAt: integer("vote_ends_at"),
  result: text("result"),
  createdAt: integer("created_at").notNull(),
}, (table) => [
  uniqueIndex("parties_code_unique").on(table.code),
]);

export const partyMembers = sqliteTable("party_members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  partyId: integer("party_id").notNull(),
  seat: integer("seat").notNull(),
  visitorId: text("visitor_id").notNull(),
  name: text("name").notNull(),
  ready: integer("ready").notNull().default(0),
  joinedAt: integer("joined_at").notNull(),
}, (table) => [
  uniqueIndex("party_members_party_seat_unique").on(table.partyId, table.seat),
  uniqueIndex("party_members_party_visitor_unique").on(table.partyId, table.visitorId),
  index("party_members_visitor").on(table.visitorId),
]);

export const partyTurns = sqliteTable("party_turns", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  partyId: integer("party_id").notNull(),
  n: integer("n").notNull(),
  seat: integer("seat").notNull(),
  kind: text("kind").notNull(),
  target: text("target"),
  topic: text("topic"),
  text: text("text"),
  fake: integer("fake").notNull().default(0),
  cracked: integer("cracked").notNull().default(0),
  createdAt: integer("created_at").notNull(),
}, (table) => [
  uniqueIndex("party_turns_party_n_unique").on(table.partyId, table.n),
]);

export const partyVotes = sqliteTable("party_votes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  partyId: integer("party_id").notNull(),
  seat: integer("seat").notNull(),
  suspect: text("suspect").notNull(),
  mole: integer("mole"),
  createdAt: integer("created_at").notNull(),
}, (table) => [
  uniqueIndex("party_votes_party_seat_unique").on(table.partyId, table.seat),
]);

export const partyClaims = sqliteTable("party_claims", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  partyId: integer("party_id").notNull(),
  visitorId: text("visitor_id").notNull(),
  amount: integer("amount").notNull(),
  day: text("day").notNull(),
  createdAt: integer("created_at").notNull(),
}, (table) => [
  uniqueIndex("party_claims_party_visitor_unique").on(table.partyId, table.visitorId),
  index("party_claims_visitor_day").on(table.visitorId, table.day),
]);

// A hunter's code: typed into another browser or device, it brings this hunter back there.
// One per hunter; making a new one replaces it, and the old code stops working.
export const hunterCodes = sqliteTable("hunter_codes", {
  visitorId: text("visitor_id").notNull(),
  code: text("code").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [
  uniqueIndex("hunter_codes_visitor_unique").on(table.visitorId),
  uniqueIndex("hunter_codes_code_unique").on(table.code),
]);

// A finished replay whose showdown row is gone. A lost claim response can be retried.
export const replayReceipts = sqliteTable("replay_receipts", {
  visitorId: text("visitor_id").notNull(),
  bountyId: text("bounty_id").notNull(),
}, (table) => [
  uniqueIndex("replay_receipts_visitor_bounty_unique").on(table.visitorId, table.bountyId),
]);

// How many times a hunter has replayed a case. Each replay moves the case's puzzles to
// their next variant (server/bounties.ts), so a replay is not the same answers again.
export const caseRuns = sqliteTable("case_runs", {
  visitorId: text("visitor_id").notNull(),
  bountyId: text("bounty_id").notNull(),
  runs: integer("runs").notNull().default(0),
  // Wrong names in the current replay; the third tears up the notebook.
  strikes: integer("strikes").notNull().default(0),
}, (table) => [
  uniqueIndex("case_runs_visitor_bounty_unique").on(table.visitorId, table.bountyId),
]);

// When a hunter named the right suspect and stepped into the showdown
export const showdowns = sqliteTable("showdowns", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorId: text("visitor_id").notNull(),
  bountyId: text("bounty_id").notNull(),
  startedAt: text("started_at").notNull(),
}, (table) => [
  uniqueIndex("showdowns_visitor_bounty_unique").on(table.visitorId, table.bountyId),
]);

// Wrong accusations per hunter per bounty, and whether the claim was a Clean Case
// (collected with zero wrong accusations). clean_claimed is null until claimed.
export const bountyAttempts = sqliteTable("bounty_attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorId: text("visitor_id").notNull(),
  bountyId: text("bounty_id").notNull(),
  wrongAccusations: integer("wrong_accusations").notNull().default(0),
  cleanClaimed: integer("clean_claimed"),
  updatedAt: text("updated_at").notNull(),
}, (table) => [
  uniqueIndex("bounty_attempts_visitor_bounty_unique").on(table.visitorId, table.bountyId),
]);
