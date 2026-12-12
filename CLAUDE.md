# Cosmic Conquest — notes for Claude

Universal working, review, and delivery rules are in the managed agreement below.

If the owner explicitly asks for PR watching, hand it to a cheaper, smaller agent at low reasoning effort; the builder does not watch it.

Verify real behavior in a browser when UI or API behavior changes.

## Checks (all must pass before pushing to main)

```bash
npm run check   # typecheck
npm test        # API tests (temp SQLite DB)
npm run build
```

## Project facts

- Express + React (Vite) single server; Drizzle with @libsql/client, using a local SQLite file or hosted Turso/libSQL. The Database and Vercel notes below define the current modes.
- Tables are created by `dbReady()` before routes use them in `server/storage.ts` — when adding a table or
  index to `shared/schema.ts`, add the matching `CREATE ... IF NOT EXISTS`
  there too (copy the DDL drizzle-kit generates). Column changes need
  `npm run db:push`.
- Visitor identity (the hunter, and vote dedup) is the server-issued `rf_vid` cookie;
  never return `visitorId` from the API. A hunter code (`hunter_codes` table,
  `/api/player/code`, `/code/new`, `/restore` in `server/gameRoutes.ts`) points another
  browser's cookie at the same visitor id: it is as powerful as the cookie, so send a code
  only to the hunter it belongs to, keep the code routes behind `ownPageOnly` (placed
  before the route's own limiters; `/restore` takes JSON only), keep `/restore` behind
  `codeLimiter` and its server-side "ask" (it switches a browser whose hunter is
  `worthKeeping` only when the request says `replace: true`), and never merge two
  hunters' rows. `visitorIdentity` never hands a cookie to a request another site caused
  (`fromElsewhere`): such a request arrives without the visitor's cookie, and a new one
  would replace their hunter with a blank one. `GET /api/player` gives the cookie a
  fresh year (`renewVisitorCookie`); `App.tsx` reads it once each time the game is loaded,
  on whichever page.
- Bounty Hunter game: content in `shared/game.ts` (ships to the browser),
  bounty answers server-only in `server/bounties.ts`, logic in
  `server/gameStorage.ts` + `server/gameRoutes.ts`. Credits/purchases/claims
  are always decided server-side. Roadmap and art prompts: `GAME_PLAN.md`.
- Anti-cheat rule: nothing that answers a case ships to the browser. Clue text,
  decoder keys, lock combinations and sea-chart squares (`code`, plus the `needs`
  clues that reveal them) and culprits live in `server/bounties.ts`; the client gets clue text
  from `/api/bounties/:id/clues/:clueId/search`, `/decode` and `/unlock`, and
  the server checks recorded progress before unlocking, accusing and claiming
  (a test fails if clue text, a key or a code appears in `shared/game.ts`).
  Suspect testimony and which clue catches which lie (`TESTIMONY`) are
  server-only too, served by `/api/bounties/:id/suspects/:suspect/ask/:topic`.
  Voice recordings count too: they live in `audio/voice/` and are served only
  through `/api/voice/...` with the same gates (never put them in `client/public`).
  So do villains' showdown cutouts: they live in `art/showdown/<bounty id>.webp` and are
  served by `/api/art/showdown/:bounty` only after a correct accusation (a public file
  named after a suspect would reveal the culprit by existing; a test checks this).
- The Standoff (the card duel between naming the culprit and the quick-draw): rules in
  `server/standoff.ts` (pure functions, no database), the villains' pools, which clue
  breaks each alibi (`brokenBy`, and `andBrokenBy` for a two-part alibi's second claim)
  and each case's twist (`STANDOFF_TWISTS`) in `server/bounties.ts` (`STANDOFF_DECKS`),
  state in the `standoffs` table. The browser only ever gets `viewOf(state)`: the face-up
  card, never the deck, `brokenBy`, a face-down card, a fogged card or the cipher key
  (tests check this). A card face down in the fog is played by its place in the hand
  (`slot`); by name it is refused. `standoffApplies(bountyId, run)` is the one gate: every
  case's replays (run 1 and later), never a first play. The result changes the draw window
  through `duelWindowMs` (shared), used by the duel screen and by `/shot`.
- The arcade (`/arcade`, two chases and a duel per case): each boss is a case's
  culprit, so boss data (name, taunt, attacks, HP, par time) is server-only in
  `server/arcadeBosses.ts`, served by `/api/arcade/boss/:bounty` only to a hunter whose
  `completedBounties` has that case (tests check no boss name or line ships in `shared/` or
  the arcade's client code). The fight is a pure fixed-step simulation
  (`client/src/arcade/sim.ts`) drawn by Phaser 4; import Phaser only under
  `client/src/arcade/`, so it stays in its own lazily loaded chunk. Runs are the
  `arcade_runs` table: the server starts the clock at `POST /api/arcade/runs`, refuses a
  report that can't add up (`implausible` in `server/arcade.ts`, kept in step with the
  sim by a test) and works out the score itself (`scoreRun`), once per run, behind
  `arcadeLimiter`. Score only: the arcade never pays credits. Boss art lives in
  `art/boss/` behind the same gate, never in `client/public`. Keep the per-case routes
  in `shared/arcade.ts` aligned with the case locations and the art strip order. Rebuild
  the original music and Arcade cast mixes with `script/audio/serial.py`.
- Play with friends (the mole bounty, `/party`): party cases live in `shared/party.ts`
  (public shape only) and are kept out of `BOUNTIES`, so the Wanted board, contract order,
  Act I sums and solo routes never see them. Clue text, testimony, the culprit, the mole's
  false clue and the outro are server-only (`PARTY_DEALS` in `server/bounties.ts`); rules are
  pure functions in `server/party.ts`, storage in `server/partyStorage.ts` (tables `parties`,
  `party_members`, `party_turns`, `party_votes`, `party_claims`), routes in
  `server/partyRoutes.ts`. Responses name seats, never visitors, and every member gets the
  same view; only `/api/party/:code/me` tells a hunter their own role (the mole also learns
  the culprit). A planted clue has the same shape as a real find. Each action is a
  compare-and-swap on `parties.version`; timeouts are settled when anyone next reads.
  Joining needs Luna closed and `ownPageOnly`; `partyLimiter` and `partyJoinLimiter` are in
  the tests' `resetLimits`. Pay goes through `party_claims`, never `bounty_claims`.
- Public feeds and errors: `/api/postcards`, `/api/predictions` and `/api/menu-items`
  return their newest `FEED_LIMIT` entries (`shared/game.ts`; the voted two are then put
  most-voted first), and pages re-read them every `FEED_REFRESH_MS`. A route's own
  refusals are `{ error }` JSON; so are unknown `/api` paths and anything thrown
  (`sendError` in `server/app.ts`, which never sends internals). The voice and art routes
  answer a bare 404. The browser shows errors through `apiErrorMessage` (shared), never
  raw response text.
  Do not import values from `shared/schema.ts` in the client (types only): it would pull
  the database library into the bundle.
- Scenes and pictures: use `Scene` (explorable, edge to edge, swipeable on phones),
  `ArtImage`, `Sheet` and `SceneBackdrop` rather than plain `<img>` in framed boxes (see
  DESIGN.md "Immersive scenes and loading"). After adding art run
  `python3 script/art/placeholders.py` (villain cutouts are never in that file or in
  `client/public`). Art in `/scenes` and `/game` is cached for 7 days, so
  replaced art needs a new file name.
- Env vars: `PORT`, `DATABASE_PATH`, `TRUST_PROXY` (loaded from `.env` by
  `server/env.ts`). `SHOWDOWN_MIN_MS` is a test-only knob (default 1500);
  `AUDIO_DIR` overrides where voice lines are read from (default `./audio/voice`).
- Database: `@libsql/client` + Drizzle (`server/storage.ts`). With no URL set it is
  a local SQLite file (`DATABASE_PATH`, default `./data.db`): `npm start`, the Desktop
  launcher and the tests all run that way. With `DATABASE_URL` (+ `DATABASE_AUTH_TOKEN`)
  or the Vercel Turso integration's `*TURSO_DATABASE_URL`/`*TURSO_AUTH_TOKEN` set (any
  prefix; on Vercel it is `DATABASE_TURSO_...`), it is a hosted Turso database. Storage calls are async; tables are created on first use
  (`dbReady()`), gated in `registerRoutes`.
- Vercel: `api/index.ts` exports the Express app (`server/app.ts`); `vercel.json`
  rewrites `/api/*` and `/health` to it, serves `dist/public` statically and bundles
  `audio/voice/**`, `art/showdown/**` and `art/boss/**` into the function. Server files import `../shared/...` (no `@shared`
  alias) with explicit `.js` extensions, because the function is compiled as an ES
  module that neither reads `tsconfig` paths nor guesses extensions. Keep new server
  imports in that form.

<!-- ai-agent-system:begin -->
@AGENTS.md

Use the repository's actual commands, architecture, and more specific instructions when performing work.
<!-- ai-agent-system:end -->
