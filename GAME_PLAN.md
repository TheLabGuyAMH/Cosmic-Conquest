# Cosmic Conquest — Game Plan

## December 25, 2026 · The Sterling Legacy

Anthony approved [the story through the closing credits](docs/sterling-legacy.md). The [campaign proposal](docs/story-path.md) follows the hunter from the first job to the last investigation. Both links contain spoilers. The five playable cases remain in Act I. The new scenes and later contracts are writing and design work only.

## December 25, 2026 · Between attacks

The same five rivals now carry their performances through the pauses in combat. The cook tests his pan, the clerk braces the stamp, Vance gathers his cape, the professor checks his watch and the diver salutes the crowd. The [frame check](script/qa/README.md#boss-performances) records each pose for visual inspection.

## December 25, 2026 · On the air

Each rival takes over a live television broadcast. The gestures in the demonstration teach the first attack, from the cook's pan to the diver's flight. The hunter can tune a physical dial to recruit a satellite. If an attack gets through, the satellite spends itself protecting the hunter. The existing illustrations, music and mirrored visor carry the look of the adventure.

## December 25, 2026 · What the evidence changes

Each [adventure counter](mars/README.md) now changes the playing field. A diner fights for the hunter, a train runs through floodwater, a runway emerges in the fog, the clock turns back and a submarine battle becomes weightless. Each rival reacts to the discovery. The band brings back that world’s chase theme in the last round. All five are Arcade rematches within Act I.

## December 25, 2026 · Five full adventures

[All five adventures](mars/README.md) now pair the hunter’s investigation with a move the player can use in a fight. Follow a syrup trail on Luna, route freight on Mars, open a locker on Venus, trace a gear on Saturn or plot a dive on Neptune. Each story has two chase sections, three rounds against the culprit and an illustrated ending. Players can use their discovery or rely on the blaster and cards.

Closing each solo case opens its adventure and its original ranked chase on the same Arcade card. Each adventure keeps local bests by difficulty and route. Starting from a practice checkpoint leaves those bests alone.

## December 24, 2026 · Return to Sender

The [full Mars adventure](mars/README.md) uses A and C’s character animation and B’s investigation and combat. Ares Valley and the depot reveal the missing tower’s weight, the cover story and the local water valves. Route the shipment onto the right line and lure Quill’s stamps onto the blue seals. The other route leaves the hunter with a blaster and cards. Both recover the Rain-Makers and bring Quill to justice.

Closing Rustlers of the Red Sands opens the story beside the original ranked chase. The longer story keeps its own bests and practice checkpoints. B’s angular character designs remain a separate reference for the future hero game.

## The pitch

**Cosmic Conquest** is a journey through the future that never came: the
gleaming 1950s space age that dreamers and believers really thought was
around the corner.

You're a helmeted space cowboy: a bounty hunter drifting across a 1950s-pulp
solar system. You take jobs from the Bounty Office, travel to hand-drawn
planets, find clues, name the culprit and settle it with a quick-draw
showdown. Bounties pay credits; credits buy suits, gear and weapon upgrades.
Act I is five live contracts. Together they pay 6,100 credits, which is the
full Outfitters: three suits, the Lucky Ray-Gun, the Hair-Trigger Holster,
the Guild Star, and the Red Bandana. The star map is twelve sectors; five
are charted, and sectors VI–XII stay blank.

- **Feel:** mostly exploring and solving (point-and-click), with short,
  simple action moments at the end of each job.
- **Look:** the site's existing style: aged pulp-magazine illustration,
  bold ink outlines, red / teal / gold / cream. The **world** leans 1950s
  Tomorrowland: chrome cities, Googie architecture, monorails, World's Fair
  optimism. The **hero** is the frontier drifter walking through it. Keep the
  cowboy flavor on the hero, not on the worlds.
- **Hero:** one main character whose face is always hidden behind a mirrored
  helmet visor. Players make them their own with suits, bandanas, hats and
  weapons.
- **Social:** the Voyages posters and Captain Cosmo react to the cases a hunter has closed; a public leaderboard and the Guild Wire (the start menu's ticker shows real hunters closing cases beside world arrivals) now; co-op bounties with friends later.

## The core loop

1. **Bounty Office:** pick a job from the Wanted board.
2. **Investigate:** search illustrated scenes for clues (they go in your
   Hunter's Notebook).
3. **Accuse:** name the suspect. A wrong guess costs nothing but pride.
4. **Showdown:** a quick-draw duel. Wait for DRAW!, then click. Better
   blasters give you more time.
5. **Get paid:** each bounty pays once per hunter. Spend it at the
   Outfitters, then climb the Top Hunters board.

## Opening and onboarding (owner's call, 2026-10-11)

The old front page (the "Retro Universe" magazine hub linking Cosmic Voyages, the
Atomic Expo and the Astro Diner) left new players unsure where to start. The game
now opens like a game, hosted by the **radio announcer**, who explains how to play
and acts as the player's helper. Aurora Sterling's broadcast stays the *story*
intro; the announcer does the *game* intro.

1. **Turn on the radio:** a one-tap screen ("Turn on the radio" or "Play without
   sound"). The tap is what lets the phone play sound, so the theme starts with it.
2. **The announcer's intro** (first launch only, skippable): the radio tunes in,
   then the "Sterling Atomic presents... Cosmic Conquest!" title card and the
   tagline.
3. **Start menu:** the magazine cover with the open-jobs badge in its corner, the
   ticker (world arrivals and the Guild Wire), **Start** (or **Continue** with
   "Welcome back" and the hunter's rank, credits and chart for a returning hunter),
   **How to play** and **Top hunters**. A new device also gets "Played on another
   device? Bring your hunter here", which takes a hunter code before any name is
   signed (also under the license).
4. **Meet your hunter:** Start opens a Bounty Hunter's License. The player signs
   their name (their name on the leaderboard) and it gets stamped "Licensed".
   "Back" (or the phone's back button) returns to the menu from here on; a player
   who signed but left before the office gets Start again, with their name filled in.
5. **The story:** the announcer introduces Aurora's broadcast, the player tunes
   in, and the announcer sends them off ("Starting today, so are you").
6. **How to play:** seven picture panels the announcer reads (take a job, search,
   puzzles, name the culprit, the quick-draw, credits and the star map, your first
   job). Skippable; also on the start menu.
7. **Bounty Office:** the first open contract carries a "Start here" tag
   (contracts open in order). The broadcast
   doesn't play again (the radio on the desk still replays it).

Players who already chose a name, or have credits, a case, gear or an item, go
straight to Continue (the same test the server uses before replacing a hunter).
The announcer's lines are text until the owner signs off their words and they are
recorded; the opening waits for reading time instead. The
three old places now live in the Bounty Office under **Around town** ("Off duty?
Have a look around between jobs."); each has a way back to the office.

**Announcer lines** are in `HOST_LINES` (`shared/game.ts`), served from
`audio/voice/host/<line>/line.mp3` and voiced by the narrator. Until they're
generated the opening runs silently on reading time; `voices.ts` makes the 13
missing lines like the others.

## Build phases

| Phase | What ships | Status |
| ----- | ---------- | ------ |
| 1. First playable bounty | Bounty Office, "The Heart of Luna Heist", quick-draw showdown, credits, shop (suits, bandana, ray-gun), leaderboard, placeholder hero art | **Done** |
| 2. Real art | ChatGPT-made hero poses (ready, firing, too slow), suspect portraits, Cookie showdown pose, showdown street and Bounty Office scenes | **Done** — plus a relaxed standing pose (Bounty Office) and every pose in red, teal and gold (2026-09-25) |
| 3. The Sterling Legacy | The story hook (below), map fragments earned from bounties, a community tracker showing how close everyone is | **Playable opening** — Aurora's broadcast, the desk radio replay, the first five of twelve map fragments and the community count. **Story approved** through the credits. The proposed memories, sectors VI–XII and finale are unbuilt. |
| 4. Puzzles & RPG | Puzzles inside investigations (safes, circuits, coded telegrams, star charts), an inventory of found items used elsewhere, hunter rank, gadgets that help with puzzles, and conversations with suspects | **Started** — puzzles: coded telegram + decoder dial (Mars), combination lock from torn-note scraps (Venus), questioning suspects and catching lies with evidence (all five cases since 2026-11-07: the culprit's lie must be caught before naming on Mars, Venus, Saturn and Neptune, and is optional on Luna; Lady Ashgrove's and Captain Brine's lies are optional red herrings; a caught lie counts as proof; Saturn and Neptune need two pieces of evidence, one for each of two questions; the new lines are text-only until they are voiced), finding a hiding place on a sea chart (Neptune); a satchel of items kept between bounties (the Brass Orrery Key opens the receipt lock on Aurelia's contracts board), and hunter rank (Greenhorn → Legend of the Spaceways; clearing the five live contracts reads as Act I charted). A collected contract replays from an empty notebook, Venus (lock combination) and Neptune (hiding place) move to a new answer on each replay, and Luna's replay re-deals the culprit (Dr. Gearhart framing Cookie; his duel shows his portrait as a wanted poster until pose art exists); it does not pay again and does not change the Clean Case seal. Saturn cannot be named until Tuttle's own lie is caught, and the notebook stays shut until the server agrees. The guestbook recording stays silent until it matches the new line |
| 5. More worlds | Tomorrowland-style planets: Mars ("Rustlers of the Red Sands"), Venus ("The Venus Fog Phantom"), each with scenes, puzzles, a fragment and a showdown | **Mars, Venus, Saturn and Neptune built** (800 CR / II, 1,200 CR / III, 1,600 CR / IV, 2,000 CR / V; Neptune's art made and the bounty released 2026-09-29) |
| 6. Deeper gear | Suits (**live**: red/teal/gold, worn in the office and in showdowns), weapons that change showdowns, gadgets, ship paint | **Started** — the Red Bandana (2,050 CR) forgives one jumpy draw and does not widen the window. The full Outfitters now costs the 6,100 CR the five contracts pay. Ray-gun and holster add draw time in every showdown; in a Standoff (phase 8) the ray-gun also deals a fifth card, the holster plays first, and the bandana forgives one costly card. |
| 7. Co-op | Team up with friends on a bounty (shared clues, split reward) | **Built as the mole bounty** (2026-12-10, phase 8 step 3): "Play with friends" on the start menu, played in turns, not live |
| 8. The Standoff | A card duel between naming the culprit and the quick-draw: the hunter's deck is their notebook (see "The Standoff" below) | **Steps 1 and 2 built** (2026-11-15, 2026-12-10): replays of every case, villain decks dealt from pools, one twist per case, Bluffs, the bandana take-back. Step 3's first part (the mole bounty, phase 7's co-op played in turns) is built; its team Standoff, where the mole slips a bad card into the hand, waits for the first play-test. |
| 9. Arcade | Each closed case opens a full adventure and a ranked chase on the Arcade chart. Only ranked chases post scores. | **Playable** (2026-12-25). Five episodes, one for each live solo case, with story pages, moving platforms, matching enemies, illustrated rivals, original music and cast audio. Phone controls and keyboard use the same simulation. |

## The Standoff (owner's direction, 2026-11-13 to 2026-11-15)

The direction: a game where **your deck is your notebook**. Deckbuilder, replays that deal
differently each time, and later social deduction, built in three steps that each stand
alone. Real-time action combat and turn-based strategy are out. (2026-12-10: the owner
reversed the first half for a separate arcade mode, phase 9. The mystery game itself stays
free of action combat.)

**Step 1 (built): Luna replays.** After naming the culprit on a replay of the Heart of
Luna, the hunter plays cards against them before the quick-draw.

- The hunter's cards: each clue found is an Evidence card, the culprit's own caught lie is
  a Gotcha, anyone else's caught lie is a Bluff, and everyone holds three basics (Stare
  Down, Steady Hand, Tip of the Hat). Hand of four, draw one after each play.
- The culprit plays five cards, one a turn: Alibi, Bluster, Alibi, Bluster, Alibi, dealt
  from a larger pool (about five Alibis and four Bluster per case variant), so a replay
  meets different lines. An Alibi's wording hints at the clue that contradicts it.
- Nerve 5, Composure 3. Against an Alibi: the right Evidence is Nerve −2, a Gotcha is
  Nerve −3, anything else costs 1 Composure. Against Bluster: Stare Down or a Gotcha is
  Nerve −1, Steady Hand wins back 1 Composure, Tip of the Hat draws 2 more, Evidence
  costs 1 Composure. A Bluff works like a Stare Down: Nerve −1 against Bluster, a free
  jab before the culprit speaks, and 1 Composure lost against an Alibi.
- How it ends changes the draw window: Nerve broken +200 ms, cards run out with neither
  broken no change, Composure broken −100 ms (never below 400 ms). Losing never blocks
  the draw (owner's call).
- Gear: the Lucky Ray-Gun deals a fifth card; the Hair-Trigger Holster gets a free card
  before the culprit speaks; the Red Bandana forgives the first card that would cost
  Composure (nothing lost, the card goes back to the hand, the culprit's next card comes up).
- One twist per case, from its own puzzle (step 2, built 2026-12-10):
  - Moon: none; its variety is the pool. First replay is Gearhart's pool, the next Cookie's.
  - Mars: Quill answers in coded telegrams. Each Standoff picks a cipher; the decoder ring
    dial on the card reads it, and stays set for his later cards.
  - Venus: fog lies over the culprit's second to fourth cards. Cards drawn then land face
    down; they can be played blind and turn up when the fog lifts.
  - Saturn: most of Tuttle's alibis make two claims. Break each with its own clue (either
    order, Nerve −1 then −2); his own caught lie breaks both.
  - Neptune: one of Coralie's five cards is played face down, and turns over when a card
    is played into it.
- Every first play is unchanged (owner's call): the Standoff runs on replays only.
- An Alibi states one or two facts that can be checked, and every clue whose own words
  say otherwise must break it (`brokenBy`): a hunter is never punished for a right answer.
  A clue that only points at the culprit, without speaking to those facts, does not.
  Recheck every Alibi against every clue of its variant whenever either is reworded
  (the rule is written out above `STANDOFF_DECKS` in `server/bounties.ts`).
- All numbers are starting values, to tune after the owner's play-test. 400 ms is a
  tight draw on a phone.
- New villain lines are text only until voiced. No new art: cards are drawn in CSS.

**Known limit.** The server cannot prove reaction time and allows 1 s of slack on every
shot, so the wider or narrower window is felt by honest players but could be dodged by
tampering with the browser. Acceptable while the Standoff is only on replays, which pay
nothing. Revisit before it reaches first plays.

**Step 2 (built 2026-12-10).** Villain decks are larger pools dealt differently each
replay; the Standoff reaches all five cases with one twist each (above); Bluff cards from
the optional red-herring lies; the bandana take-back. The Bluff numbers are starting
values for the owner's play-test.

**Step 3 (first part built 2026-12-10).** The mole bounty, "The Gala Purse": 3 to 5
hunters who have closed Luna join by an invite code (`P-` and eight characters, never a
hunter code). On a turn a hunter searches one spot or questions one suspect, and the whole
party's notebook shows it. The server secretly makes one hunter the mole, tells only them
(and whom they cover for), and lets them plant one false clue that reads exactly like a
real find; one real clue contradicts it. After three laps, or sooner if everyone is ready,
each hunter names the culprit (more than half the votes decides it; a tie names nobody)
and may name the mole. Pay is flat (50 CR for finishing, +150 for the winning side, +50
each to honest hunters who name the mole, three paid rounds a day). A turn left 12 hours
passes; a vote closes after 24 hours. Three deals: Lune, Ashgrove or Dusty. Not built yet:
the team Standoff, where the mole slips a bad card into the shared hand. The hunter code
(2026-11-16) is how a hunter is recognised across devices.

**Market check (2026-11-13/14, limited search).** No game found combining investigation,
deckbuilding and a hidden traitor. Partial relatives: Card Detective (2023) and All Will
Rise (unreleased) for evidence-shaped decks; Unfathomable (board game) for a traitor
spoiling a shared pool.

## Story bible: the Sterling Legacy

**Story approved December 25, 2026.** [Read the complete story and ending](docs/sterling-legacy.md) or [follow the proposed route through the game](docs/story-path.md). Both contain spoilers. The story is settled. Specific clues, new contracts, timing and staging in the route are proposals.

Aurora Sterling founded Sterling Atomic and made the dream of cheap space travel come true. Every passenger put a penny in her pocket. Her face is on the future, from the Moon colonies to the World's Fair of Tomorrow. Then she vanishes. Her last public broadcast plays on every radio.

> “This is Aurora Sterling. Everything I built, I built for the bold. My fortune waits among the stars. Whoever finds it inherits tomorrow.”

Every dreamer, crook and bounty hunter is after it. The rush creates work for one of the last practitioners of a profession her modern world has almost forgotten. The hunter takes cases to earn a living and get to the fortune first. His mirrored visor and the gear bought with those bounties leave room for the player. He has no personal history with Aurora.

1. **Act I · The Promise.** The golden age is happening now. Her inventions work, the admiration is sincere and the delight of traveling comes first. Each closed case turns up a piece of her star map. The five current cases all belong here.
2. **Act II · The Cracks.** Only after substantial exploration of a much larger world do familiar images take on a second meaning. Alongside the route to the fortune, the hunter uncovers what Aurora dreamed of doing and what running Sterling Atomic cost her. His own success starts to resemble hers. Hold back the reason for her departure until the player has evidence to work it out.
3. **Act III · The Truth.** The final action challenge leads to one last investigation. The player earns the meeting. The hunter has one ending. The player keeps what they earned and can go on taking contracts.

Use individual progress to unlock discoveries. The shared tracker shows community discoveries. It never accelerates another hunter's story. The first five sectors alone cannot start Act II.

Keep the warm 1950s travel posters, World's Fair machinery, Googie architecture and painted planetary vistas. Let the same wonderful things acquire a personal cost as the hunter learns who made them possible.

## Art pipeline

- **Tool:** ChatGPT's image generator. It matched the site's style best, and it
  keeps the hero consistent across poses when you stay in the same chat.
- **Characters** are drawn on a plain cream background. They're cut out
  automatically and saved as small `.webp` files in `client/public/game/`.
  **Except the villain's showdown pose:** it gives the culprit away, so it goes in
  `art/showdown/<bounty id>.webp` (e.g. `art/showdown/neptune-deep.webp`) and the
  game serves it only after the right accusation.
- **Scenes** are wide 3:2 images and are just resized.
- **Processing:** `script/art/process.py` does the cutout and resizing
  (`character`, `scene` or `portrait` mode; needs Python 3 with pillow, numpy
  and scipy). New art goes into `client/public/` as the finished `.webp`
  only; don't commit the full-size source PNGs.
- **Then run `python3 script/art/placeholders.py`.** It makes the tiny blurred
  preview each scene and portrait shows while it downloads (a test fails if one
  is missing). Replacing an existing picture? Give the new file a new name:
  phones keep art cached for a week.
- **How scenes are shown (2026-09-30):** edge to edge, no frame. On an upright
  phone the 3:2 art is drawn taller than the screen is wide and the player
  swipes sideways, with arrows at the edges counting unsearched spots, a
  "Look closer" button, and a slow establishing pan the first time. Keep
  hotspots away from the outer ~3% of the art (the printed paper border is
  cropped off) and remember only about half the width is on screen at once.

## Arcade serials (2026-12-12)

The public chart follows the case prerequisites. Two chase locations come from each contract.
The scoreboard counts the crew cleared, the duel and the time taken. Rivals warn through poses,
text and sounds. Parry a pink star for a card, then land the card during a warning to cancel
the attack. In the second phase the rival rides a flatbed. In the third, the larger
vehicle pulls in behind the bed and the driver takes the controls. A second attack changes
the safe part of the stage. The hunter can interrupt it during the warning. Each driver winds up behind
a fixed rail. A counter knocks them back. The cart and train keep their wheels
on the ground while the seat rebounds. The airborne vehicles move with the driver.
A fast volley uses shorter gestures so the driver can recover between throws.
In the last round on Normal a second counter in a row triggers a blue “Dodge!”
warning on the next attack. Cards still deal their full damage. Once that attack
launches the next warning is open to a counter again. Easy always allows a counter.
On an ordinary lift, a hard landing drives the surface down and briefly lights
the two ends on the return. Jump to either side during that rise for extra
distance. Countersteer to cancel it. The powered car still uses its own
suspension. The numbered `town-*.webp` sheets use 192-pixel cells. The first
row is the spectator, the second is the passing attraction and the rest are
hanging or floor props. Only the current episode loads its town sheet.
Each episode has its own first attack and cast of repeat enemies.
The numbered `troupe-*.webp` sheets contain 16 poses for a runner and
16 for a flyer. Each character has eight movement drawings, four attack
drawings and four for impact and landing. The first two rows belong to the
runner and the last two to the flyer. The chase loads just the local pair.
Shoot a flyer over a runner to get a double. While descending it can clear
one runner. A collision with the hunter cannot earn a double. Tumbles inherit
sideways momentum and land with the hunter's gravity. The arc ends near
the edge of the screen even on a phone. Only enemies actually cleared count.
A heavy enemy throws a pink star. On Normal the second throw winds up for
300 ms. If the star goes up, the second throw goes low. Otherwise it goes
above the star. Neither follows the hunter after release. A chime signals
the star and a separate sound announces the second throw. During the chase,
parrying a star sends it back toward the crew. It can bring down the first
enemy in its path, even a heavy one. Catching a star on the way down gives
a higher bounce when there is headroom. The catch flashes at the contact
point while the hunter and star move apart. The star and its impact use
the sixteen drawings in `deputy.webp`.
In round one the rival braces, then slides or dives across the stage. Luna, Mars
and Saturn slide first. Venus and Neptune dive first. Jump the low pass or duck
the high one. Alternatively, tap Jump a second time in the air as the pink
star reaches the hunter. The rival tumbles back from the point of contact.
This earns the usual parry card without taking health from the rival.
A card during the warning stops either attack. The hunter turns
to fire back after the rival passes. The return vault is safe and leaves the rival
open to hits. The vehicle waits until the rival lands.
Each street places striped obstacles below moving lifts. Several have an upper route.
Tap jump for a hop. Holding it starts a somersault. Once the shoulders have
turned, releasing the button shortens the ascent but the hunter finishes the turn.
A hit or dash can still interrupt it. The hunter plants a boot to turn and bends
on landing. During a retreating dash, shots leave the trailing glove.
Steering returns after the first 84 ms of recoil. The animation can continue
for 205 ms unless another action takes over. Only a hard landing makes a thud. Down ducks on the ground and drops
through a lift. A second tap in the air opens a 100 ms parry window. A successful
parry rebounds and gives one card. During the first 215 ms of the rebound, the
hunter deflects the rival’s round shots on contact. The protection ends when regular
fire resumes. A crew member, wave, machine or moving rival still hurts.
On Normal, a whistle and flashing star warn of a
returning crew member. A second tap near that crew member sends them back through
the next volley, clearing ordinary shots along their path. It leaves the machinery
and unreleased warnings intact. A return follows the rival’s chest. Contact with
the hunter holds the drawing that hit, then sends it tumbling away.

Each crew member has twelve drawings in the case’s leap sheet. The courier and
clock plant their feet before the next jump. The skater keeps rolling. The bell
and puffer bank through a low turn. Play the sound at the visible landing or
turn, panned to the character. Showers use a new offset each time. During a
shower, reserve 40 units between live warning clocks and leave a little more
time for a falling pink star to clear before reusing its column.
A press during the brief pause on impact takes effect as soon as movement resumes.
A jump pressed just before landing or just after stepping off an edge still works.
A dash tap in the last four ticks of recovery keeps its direction. Taking a hit,
dropping through a lift or parrying cancels the pending dash.
Press jump during a ground slide to trade the rest of the protected dash
for a running leap. The earliest push is five ticks into the slide.
Steering back cuts the extra sideways speed. The dash still needs to recharge.

At the end of the first round, let the interrupted jump and recoil settle.
Each rival gets sixteen drawings to brace, jump onto the moving rig and
absorb the landing. Keep the aim point over the ribs as the boots tuck.
The deck and the sound of the boots respond on the same tick.
Keep each actor at the scale used on the ground, from takeoff through
the round on the flatbed. The rail sits low enough for an overhead throw.
A shorter flight keeps the top of the leap below the score. The wheels turn
with distance. Jumping to stamp or dive lifts the rider independently of
the rail. If a card ends the round in the air, land before taking a seat.

The five gated `flatbed.webp` sheets are 640 × 256. The top half is the deck.
The lower half has 128-pixel cells with two wheel hubs, two propellers or
one clock face as needed. Neptune leaves bubbles behind its tail instead.

Build the ten Arcade lines from the original cast with the same pickup as
the unedited line. The face follows that recording. Keep one close voice
over the band. A delayed copy doubled the consonants in Quill’s challenge.

Each case loads one wide painted sheet with three backgrounds, one per stop and
one for the duel. Keep the detailed clue images in the investigation. Leave a
clear band across the lower part of the Arcade paintings for the playing field.
The first crossing with no upper lift has a car with a gold roof. Land on it
to ring the bell and ride over the hazard. The roof dips with landing speed.
The hunter bends at the knees and shifts weight as the car starts and brakes.
Jump at speed to carry momentum, or press down to drop through. Each car
runs once and leaves room to board the next lift on either screen shape.

The hunter’s boots follow the distance covered relative to the street or lift.
The knees bend as the hips move. The planted boot stays put through the first 38
pixels of each 56-pixel step on a wide screen. The other boot swings through.
The three sheets supply 12 running poses, 16 standing poses and 16 drawings for
jumps and landings from the waist up. Each leg bends around the same hip from
takeoff to impact. Pulling the feet up during the turn lets low shots pass below
them. A held jump off a moving lift inherits a little of its motion. Steering
against that drift, dashing or parrying cancels it. A lift moving up can meet
a boot just before the top of the jump. A fast landing bends the knees more.
The scarf moves at rest. The hunter uses sixteen extra helmet and torso drawings
with a separate shoulder, elbow and glove to aim while running, standing, taking off
and landing. During the tight turn in a jump, a duck, a slide or a slap, the whole
upper body moves together. The turned glove sets the origin of the shot.
Releasing jump trims lift over four ticks after the minimum 50 ms push. The
damage area grows as the boots unfold. Small incoming shots pass in front of
the suit. A hit leaves a 214 ms mark even when the last heart is lost.
The inner visor can take a round hit or meet a parry. It follows the belt
and contracts during a tuck or duck. A high hit keeps the current pose
for the brief pause before recoil and adds a metal ring. The supporting
volley arcs above a standing hunter. It still catches an early jump.

Standard gamepads work in the Arcade reel, route map, introduction and fight.
Use the directional pad to choose an episode or change difficulty on the fight card.
The bottom face button advances the story, selects a case or jumps. The right
button dashes, the left spends a card and the top switches automatic fire.
Use the left stick to vary pace. Tilt down more than sideways to duck or drop. Use Start to pause
or resume. Disconnecting pauses the fight. At the result, Start retries, the right
button returns to the map and the bottom advances after a win if another case is open.
Regular shots commit at launch. Only the card homes in. The second stretch on Normal
adds dives from the upper lane. Machine attacks on Normal also send a volley
overhead with a low escape route and a pink shot to parry. The height of a jump
or parry accounts for the room left below the score bar.

The objects in a volley spread out over 400 ms. The stars appear in front.
Tap Jump again in the air to catch a star. A catch can knock the two
nearest companions in that volley clear. Only those within 90 units count.
The catch earns one card. Falling stamps and the next attack stay in play.
Check again at contact before charging a heart when the star and an open
glove close the gap during the same tick. Apply the rebound once.

| World | Episode | Crew | First attack | Machine attack | Last attack |
| --- | --- | --- | --- | --- | --- |
| Luna | Midnight Malt | Skate Shakes and Banana Splits | Bouncing cherries | Rebounding grill wheels | Grills light across the floor |
| Mars | Return to Sender | Parcel Punks and Air Mail | Stamps over the last position | A falling wall of parcels with an open bay | Mail carts charge from both sides |
| Venus | Room Disservice | Hell's Bells and Porters | A gust across the floor | A bell that returns through the high lane | A spotlight tracks the hunter, then a bell drops and bounces |
| Saturn | The 12:01 to Titan | Tick Hoppers and Cuckoos | Orbiting gears | Two cogs turning on one arm | Three gears stop and reverse |
| Neptune | Deep Trouble | Puff Patrol and Ray Riders | Rising bubbles | A column of water under the hunter | Rising water covers the deck |

The first visit to a mode each session plays its skippable story. The Arcade preview works
before the first case closes. Intermissions hold a still from the next set with a caption.
Each of the five case folders under `art/boss/` includes a `story.webp` strip
with three 1104 × 460 stills in reading order. The two locations and the rival
each get one page. The server checks case completion before serving the strip.
Captions remain live text, and upright screens move the title above the picture.

The hunter, crew, map and effects are in `client/public/game/serial/`. Only the server
can supply each unlocked rival’s movement drawings, 32 throw, recovery
and counter poses, 12 upper-body poses with four separate leg parts,
vehicle and 16 cockpit poses. The 4 × 4 `gesture.webp` and `release.webp`
sheets share a baseline. A repeated pitch runs through the interval between
throws, with the elbow leading the hand and the next pitch loading during
recovery. The hunter tracks the ribs in both directions. A duck can evade
an ordinary shot in flight.

Each rival’s 4 × 4 `flourish.webp` has 16 drawings for the signature
move. Keep the same scale while a prop reaches beyond the body. The belt
marks the stance, the sole sits at row 312 and the hunter tracks the chest.
During the flat part of the Neptune dive, the target spreads sideways and
the legs lift clear of low shots. A leap ends at contact even when the next
stamp comes sooner. On Saturn each gear remembers the hunter’s position at
release. The first crests above that spot and the second crosses it low.
A hunter who moves still has to read the gear’s arc.

Between attacks the rival sidesteps. A planted shoe stays on the street
as the hips move past it. The other foot steps toward a point ahead of
the hips. Both knees absorb the landing. Braking, the opening call and a
hit can change the upper body while that step finishes. A rider stands
on the moving platform. Boarding, a crossing and a throw each have their
own drawings and cancel the step. The case-locked `acting.webp` holds twelve faces, four
shirts with arms, four drawings for the reach into a signature move, a
thigh, a shin and two shoes. A second spring gives the head its own
recovery after the chest takes a hit. The ranked introduction places a full figure beside the painting.
The adventure plays the whole demonstration on a television. The broadcast
level lights follow the recorded challenge. The server still accepts the old stance file for cached clients.

Name a slide or dive on the first frame of its warning. Show Jump or Duck
near the pass, allowing for the hunter’s position, the rival’s speed and
the time to reach the top of a jump. This changes the prompt only. A card
must still reach the rival before takeoff.

The 40 drawings in each case's 4 × 10 `crossing.webp` follow the outward
pass, landing, turn, return leap and reversal. The hunter aims at the moving
chest. Each rival has a different launch speed under the hunter's gravity.
A dive lands after its forward movement stops. The landing sound and the
dust wait until contact. The older `stunt.webp` remains available to earlier
clients behind the same case check.

During a wind-up, a card launches at the faster of its usual speed and the speed
needed to cross the initial distance in 320 ms. It steers without slowing down.
The interrupt still requires contact before release. A late card still costs
one card and deals the same damage. The limit on consecutive counters in
the last round on Normal stays in place.

The boots and knees keep moving under the 16 upper bodies in `gloves.webp`
and the 16 turns in `pivot.webp`. The hunter drops to one knee or stands
up over six ticks. Jump and dash take priority. A missed parry preserves
the jump. A successful one starts the rebound at the current ankle angles.
Each row of `hazards.webp` has four drawings for one case. The obstacle’s
solid center determines how much space the hunter must clear. Depending
on case and round this spans 19–40 units instead of the old fixed 18.
The crouch keeps 38% of running speed. The area exposed to incoming
shots expands as the hunter straightens over 100 ms.

The sliding triangle tracks the hunter before a stamp or tide locks. Fixed
vertical lines mark a column after release. The source clock runs out as the
hazard starts to move. The chevrons show which way it goes. Random showers
use the original offscreen flight time for that warning. A tap sounds before
a targeted drop or eruption. A successful card counter rings a chord and
displays the result beside the cards.

## Sound (owner's call, 2026-09-26)

Arcade reuses the voice cast and makes ten arrangements from existing Suno takes.
The briefing, opening page and result use the original investigation music or the
Venus resort theme. The chase joins during the last 700 ms of the opening page.
Load both short recordings before play to keep the music going during scene setup.
The opening follows the Hub, Luna and Neptune use different Aurelia choruses, Mars uses
the Office, Venus uses the resort, Saturn uses the second Aurelia take, and duels alternate
the two Showdown takes. Rebuild after a music import with `python3 script/audio/serial.py`.
That script also makes 128 effects. A rising note and a falling note mark a split.
The mail chute rustles. A steam whistle warns of incoming parcels. The hunter’s hat rustles during the bow.
After a loss, a buckle rattles as the pack hits the deck. Shots and warnings clear,
runners continue on their way and the score stays fixed.
Repeated throws, hits and dashes in the last round leave more room for the music. A boot scrape marks the landing after a counter.
Each rival has a different crash as they hit the deck after the final bell. Listen for the five different spring jumps
and the moment each rival pulls back ahead of a throw. A burst begins with a strong report and
alternates between two lighter sounds. The first, second and third rounds have
a cloth thud, a metal clang and a glass chime. Listen for the slight shift
between left and right as the hunter runs. The runners have five different impacts.
Each flyer has its own descending sound. The landing and double chime are
separate, so the landing can wait for the drop. The first hit in a flurry
is louder than the rest. The duel effects include braking, a dive landing,
takeoff, five rival landings and a reversal. Earlier effects include five short
reactions to a hit, the car bell and rush of air. Each rival has a distinct step on
landing after a stride of more than 19 full-size drawing units. A short heel scuff marks the weight shift
before a pitch or a floor sweep. Each rival plants at a different point in the warning.
In the third round a rapid string of throws gets quieter after the first, especially during a jump or dash. The five low obstacles sound like a flare, a freight
cart, a bell, a ratchet and breaking surf. Other sounds include a scarf rush on a full turn,
a street thud, a ringing deck and one arrival sound per crew. Rivals that throw
a star keep their own cue. Landing volume follows impact speed.
It packs the sounds into one bank and regenerates its index. Web Audio plays them and the ten enemies' wordless
calls. All respect the sound toggle.

- **Music (Suno Pro):** only sounds the late 1950s had (owner's call, 2026-10-07).
  The "future" comes from the era's own science fiction: theremin, vibraphone,
  early electronic tones, Twilight Zone-era scoring. Synthwave, the first plan for
  the hub and showdowns, was dropped: it is the 1980s' idea of the future, not the
  1950s'.
  - Hub: "Wonder and Possibility", space-age pop. Two takes.
  - Showdowns: "Showdown at Midnight", Twilight Zone-era western tension. Two takes.
  - Bounty Office: a brisk late-1950s TV detective theme. Still noir, but it should
    push the player to take a job, not settle in. One take.
  - Investigations: "Clues in the Fog", ominous 1950s noir jazz. Two takes.
  - Aurelia: "Welcome to Aurelia", big band. Two takes.
  - Venus resort: "Fog Show at the Aphrodite", big band (the 2:58 take).

  Each track goes in the Drive folder "Retro Futurism/Music" named after where it
  plays: `hub`, `office`, `investigate`, `showdown`, `aurelia` or `venus` (`.mp3`),
  and a second take as `<name>-2.mp3`. `script/audio/music.sh` imports them
  (silence trimmed, faded for looping, loudness-evened, AAC 128 kbps) into
  `client/public/audio/music/`. A track with one take loops; with two, the game
  plays them in turn, starting with a random one. The game's music mirrors the
  folder, so a take deleted there leaves the game on the next import. Phones keep
  music for a week, so a replaced track can take that long to reach returning
  players.

  Suno style prompts for the remade tracks (Instrumental on; exclude "synthwave,
  synth bass, EDM, 808, modern drums"):
  - Hub: *1958 space-age pop instrumental, World's Fair optimism, theremin lead
    melody, vibraphone and celesta, lush string section, wordless "ooh" choir,
    bongos, upright bass, brushed drums, warm vintage mono recording, wonder and
    possibility, medium tempo, seamless loop*
  - Showdown: *1950s western TV showdown meets sci-fi B-movie, twangy tremolo
    electric guitar, snare drum roll, ticking clock rhythm, timpani hits, theremin
    glissando stings, sparse plucked bass, rising tension, vintage recording, short
    and tight, seamless loop*
  - Office: *late-1950s TV detective theme, driving walking bass ostinato on bass and
    piano, punchy big band brass stabs, muted trumpet lead, finger snaps, crisp ride
    cymbal, upbeat swing around 150 BPM, confident and purposeful, touch of
    vibraphone and theremin for space-age color, vintage recording, seamless loop*
- **Voices (ElevenLabs Creator plan):** a noir narrator reads briefings, clues,
  outros and Aurelia; culprits voice their taunts; Aurora voices her broadcast.
  `npx tsx script/audio/voices.ts` makes missing lines (key from the macOS
  Keychain item `elevenlabs-api-key`); cast is set at the top of that script.
  Cast (owner's calls, 2026-09-29): voices should sound like the 1950s and vary by
  region the way the real world does, so the narrator is a transatlantic
  announcer ("Cam Warm Transatlantic Narration Voice", the era's broadcast
  standard) and each world has its own accents: Moon's Atomic Expo diner is New
  York (Cookie "Goodfella"), Mars's frontier depot is Texan (Quill "Rio - Warm
  Texan Male & Conversational"), Venus originally used an Italian accent.
  On December 25 Vance was recast with ElevenLabs Andrew – Fifties Announcer
  for a confident mid-Atlantic delivery. Saturn's Ring Line Express is
  British (Ashgrove "Lily - Velvety Actress", RP; Pip "John - Energetic,
  Authentic and Local", Cockney; Tuttle "Adam - Classic Scottish Storyteller"),
  Neptune's Aquacade is Hollywood (Coralie "Dahlia - Vintage Romantic Hollywood
  Star"), and Aurora is the owner's own designed voice "Sterling", which already
  sounds like a period radio. All library voices were chosen without a per-use
  surcharge ("Celeste" and "Retro Radio Man VF" carry one, so they were skipped).
  Files live in `audio/voice/` (outside the public folder) and `/api/voice/...`
  serves each one only when the hunter may read the same text.
  - **Made without the API key (2026-09-29):** all 65 lines were generated on
    the ElevenLabs website in the owner's signed-in Chrome (model Eleven
    Multilingual v2, the same one the script uses) and downloaded from the Text
    to Speech page's History panel as MP3, then re-encoded to the script's
    format (`ffmpeg -ar 22050 -ac 1 -b:a 32k`). `npx tsx script/audio/voices.ts
    --json` prints the exact list (file, voice, text) to work from; the script
    skips lines that already exist. Gotchas from that run: Chrome allows one
    script-triggered download per tab (use a fresh tab per file); the page's own
    Download button is flaky while the audio is still loading; the History panel
    reliably downloads only the row you locate by its text; and when Chrome's
    window is in the background, timers and animations stall, so drive the page
    with scripts rather than clicks. With the key in the Keychain, re-runs are
    one command: `npx tsx script/audio/voices.ts`.
- Sound is off until the player turns it on: the first screen asks ("Turn on
  the radio" or "Play without sound"), and the corner button changes it any time.
  Music ducks while someone speaks.
- The game plays well on phones (owner, 2026-09-26): check new screens at
  phone width.

## Art prompts (for ChatGPT, Grok or similar)

Paste the **style block** first, then one of the item prompts. Keep the
same style block every time so everything matches.

**Style block:**

> 1950s pulp science-fiction magazine illustration, vintage comic art,
> bold black ink outlines, halftone dot shading, heavily aged and weathered
> paper texture with worn edges, saturated retro palette of tomato red,
> teal, mustard gold and cream, painterly lighting, whimsical atomic-age
> optimism. No modern elements. No text or lettering unless asked.

**1. Hero (most important — make this first):**

> Full-body character, standing, facing the viewer, on a plain cream
> background. A space cowboy bounty hunter: a round glass bubble space
> helmet with a dark mirrored visor that completely hides the face, a
> brown cowboy hat worn on top of the helmet with a red hatband, a
> silver one-piece space suit with a chest control panel, a brown leather
> gunbelt with a gold star buckle, a holster on the right hip, brown
> gloves and boots. Confident, relaxed stance. Square image.

Then make the same character in a **red**, a **teal** and a **gold** suit
("same character, same pose, but the suit is [color]"), plus one version
wearing a **red bandana with a gold star**.

**2. Suspect portraits** (square, "wanted poster" framing, one each):

> - Dr. Otto Gearhart, a cranky elderly robot inventor with wild white hair,
>   goggles and a lab coat.
> - Madame Vela Quasar, a glamorous 1950s videophone saleswoman holding a
>   telephone receiver.
> - "Cookie" Carmichael, a sly diner fry cook in a paper cap and apron,
>   holding a spatula-shaped ray gun.

**3. Showdown scene** (wide, 3:2):

> A dusty main street on a Moon-colony frontier town at high noon, glass
> domes and rockets in the background, two long shadows facing each other.
> No people in the scene.

**4. Bounty Office** (wide, 3:2):

> Interior of a frontier sheriff's office on a space station, wanted posters
> pinned to a cork board, a big porthole window showing Saturn, a desk with
> a vintage radio and a brass star badge.

**How to hand them over:** generate and process the art through an authorized
route (an image API/connector or the background Cua Driver); foreground screen
control needs Anthony's approval first. Save the full-size PNG to the owner's
Google Drive folder "Retro Futurism" and run it through `script/art/process.py`
into `client/public/`. Don't commit full-size PNGs to the repository. ChatGPT
returns scenes at 1536×1024, portraits at 1254×1254 and full-body poses at
1024×1536.

**Site cover (the hub page):** done 2026-09-25 (title now "COSMIC CONQUEST";
original in the Drive folder as "hub cover cosmic conquest.png"). Prompt used,
with the old cover attached:

> Recreate this exact magazine cover in the same style, but change the title
> text "RETRO UNIVERSE" to "COSMIC CONQUEST". Keep everything else the same:
> the same tall portrait size, the same three illustrated bands in the same
> positions, the same banners, colors, aged paper texture and worn edges.

The bands used to be the hub's clickable areas. Since the new opening
(2026-10-11) the cover is the start menu's picture, and the three places it shows
are under "Around town" in the Bounty Office.

**Title key art (optional, not made yet):** a cover made for the start menu, with
the hero on it. Style block, then:

> A pulp magazine cover, tall portrait 2:3. Title lettering "COSMIC CONQUEST" in
> chrome block letters across the top, with a small "THRILLING TALES OF THE
> FUTURE!" banner and a "25¢" price circle. Below: the space cowboy bounty hunter
> from the reference image (same helmet, hat and silver suit) standing in the
> foreground, hand near the holster, a vintage radio microphone on a stand
> beside them, and behind them a sweep of the planets (the Moon, red Mars, misty
> Venus, ringed Saturn, blue Neptune) with a rocket streaking past.

## Mars: Rustlers of the Red Sands

Chrome Rain-Makers vanish from Sterling Atomic's Ares Valley Hydro-Dome.
Locations: the Hydro-Dome (empty pad, Sprinkles the farm robot, who gives
the **decoder ring**, Professor Venn's lab) and the Red Sands freight depot
(Dusty's sand-skiff, the Canned Sunshine crates, the **coded telegram**).
The telegram is a letter-shift code; the ring's engraving says the key is
"the number of moons of your world" (Mars: 2). Red herrings: Dusty Dunmore
(racing all night) and Professor Lyra Venn (lab log). The clues point to the
freight clerk by design. All clue text and the decoder key stay on the
server; the browser only has the coded telegram. Art was made in a separate
ChatGPT chat with an existing world scene attached as the style reference;
sources are in the Drive folder.

## Aurelia: the private planet (owner's idea, 2026-09-26)

A planet only the solar system's richest can visit, built by Aurora Sterling:
1930s Art Deco pushed into the future (stepped towers, sunburst crowns,
searchlights, black tie), rendered on the game's usual inked aged paper in an
indigo / violet / silver / gold palette. Owner's reference images: airbrushed
Art Deco night cities.

- **No bounty hunting inside.** The Bounty Guild is headquartered here (all
  contracts start here), but Aurora's charter bans serving contracts within
  the walls, so the rich live protected from the rough world outside.
- **Invitation only.** Hunters see it from the start (Bounty Office card, the
  gates art) and are invited after recovering 3 star-map pieces. The server
  gates `/api/aurelia`, and the city's text only comes from the server.
- **Places:** the Grand Staircase plaza, Bounty Guild HQ (contracts board,
  registrar, trophy case of the hunter's own cases, charter), Sterling Tower
  lobby (her portrait, fresh lilies, the sealed penthouse elevator, robot
  concierge).
- **Story.** Publicly, Aurora is still missing. The portrait, standing order for lilies and roped-off elevator preserve the wonder of the first visit. The December 25 [story decision](docs/adr/0001-sterling-ending.md) supersedes the earlier theory of her death. Keep the lobby and the Guild focused on the hunter's current progress. Save the private explanation for the later acts.

## Saturn: The Stopped Orrery

Aboard the Ring Line Express (a luxury train on Saturn's rings), the Sterling
Orrery stops and its Saturn Gear is gone. Locations: the Observatory Car
(orrery, telescope log, guestbook) and the Dining Car (table for one, galley
cocoa, baggage rack). New system: **questioning suspects.** Each suspect has
topics (some unlock after a clue); when a story contradicts a found clue,
presenting that clue is a **breakthrough**, which counts like a clue. Lady
Ashgrove's lie (the pawn ticket) is a red herring that clears her; Professor
Tuttle's lie (at the telescope all night, but the dome was shut and nobody was
there at 10:15) cracks the case. Testimony, which clues catch which lie, and
the culprit are all server-only.

## Neptune: The Golden Submarine

On the floor of Neptune's sea sits the Aquadome, a glass city of promenades and
the famous Aquacade (a mermaid show). Aurora Sterling's own golden submarine,
the *Tomorrow*, slips out of the Sterling Submarine Pen overnight. Locations: the
Submarine Pen (empty berth, decompression chamber, harbor master's sea chart) and
the Glass Promenade (sonar lookout, call box to the Beacon, Aquacade stage door).

New puzzle: **the sea chart.** A 6 × 5 grid (columns A–F, rows 1–5) with deep
water, the Beacon's light and landmarks drawn on it. Three clues narrow down where
the thief hid the sub: the sonar tape (due east of the Coral Arch, same row),
Rusty Mackerel (only the Deep is deep enough) and the Beacon keeper (nothing came
into the light). Only one square fits all three, and any two leave more than one
(a test checks this). The server only sends the diving bell down once all three
are found; the right square turns up the sub and the thief's initials. Red
herrings: Captain Brine (circling the Beacon with twenty passengers) and Rusty
Mackerel (sealed in the decompression chamber all night). Culprit, square and
clue text are server-only. The motive ties into the story: the thief wanted
Aurora's star map, and never found it (it's in the ship's wheel).

**Art: done 2026-09-29** (one ChatGPT chat, "saturn observatory car.png" attached as
the style reference; sources in the Drive folder as "neptune pen.png", "neptune
promenade.png", "captain silas brine.png", "rusty mackerel.png", "coralie finn.png",
"coralie finn showdown pose.png" and "neptune showdown promenade.png"). Hotspots are set
on the finished scenes and the bounty is released. The prompts used, and the files they
became in `client/public/`:

1. `scenes/neptune-pen.webp` (wide, 3:2): *Interior of a grand 1950s atomic-age
   submarine dock on the sea floor, under a huge riveted glass dome with deep blue
   ocean and fish outside. Center-left: an empty berth, a pool of rippling water
   with mooring ropes coiled neatly on brass cleats and a gold nameplate reading
   "TOMORROW". Right: a round riveted decompression chamber with a porthole door,
   a grumpy bearded face peering out of the porthole. Lower-left foreground: a
   harbor master's wooden chart table with a sea chart spread out, a brass diving
   bell hanging from a crane above it. No other people.*
2. `scenes/neptune-promenade.webp` (wide, 3:2): *A curving glass-walled Googie
   boulevard inside an undersea city. Through the glass: deep blue ocean, fish,
   and far away a lighthouse-like beacon tower glowing on the seabed. Left: a sonar
   lookout station, a round console with a green sonar screen and a friendly
   vintage robot operator wearing headphones. Center, against the glass: a brass
   call-box telephone on a post, the distant beacon beyond it. Right: the stage
   door of the Aquacade theater, with a seashell marquee and a star on the door.
   No people.*
3. `game/suspect-brine.webp` (square portrait): *Captain Silas Brine, a grizzled
   old tour-submarine captain with a white sea-captain's beard, a navy captain's
   cap with a gold anchor badge, a pipe and a double-breasted pea coat, scowling.*
4. `game/suspect-rusty.webp` (square portrait): *"Rusty" Mackerel, a burly salvage
   diver with a bushy red beard, a canvas diving suit and a brass diving helmet
   under one arm, grinning slyly.*
5. `game/suspect-coralie.webp` (square portrait): *Coralie Finn, a glamorous 1950s
   aquacade swimming star with a flowered white swim cap, red lipstick, a teal
   swimsuit trimmed with shimmering green mermaid-scale sequins and a dazzling
   showbiz smile.*
6. `game/coralie-showdown.webp` (full body on a plain cream background, facing
   left): *Coralie Finn in a sleek teal diving suit with green mermaid-scale
   sequin trim, her flowered swim cap in one hand, aiming a pearl-handled harpoon
   pistol in a quick-draw stance.*
7. `game/showdown-promenade-neptune.webp` (wide, 3:2): *The Glass Promenade at
   night: a long, empty, curving glass corridor on the sea floor, deep ocean
   outside with fish and glowing jellyfish, a clear open floor for a duel, two
   long shadows facing each other. No people.*

## Venus: The Venus Fog Phantom

During the Aphrodite Sky Resort's fog show, a masked thief takes the Star of
Venus. Locations: the Grand Lounge (empty jewel case, bandstand, reception key
board) and the Orchid Conservatory (fog machine, orchid bed, locked staff
locker). Puzzle: three torn scraps of a note (left edge, middle, right edge),
each with one digit, give the locker's combination in edge order; the server
only opens the lock once all three scraps are found. Red herrings: Maestro
Lune (live radio broadcast) and Dr. Fenwick (banquet, forty witnesses).
Culprit and combination are server-only. Art: separate ChatGPT chat, same
style reference; sources in the Drive folder.

## Economy

- **Prices outrun a single bounty on purpose** (owner decision, 2026-09-25):
  the first bounty pays 500 credits once, so a hunter can't buy everything
  from it (ray-gun 300 + gold suit 250 = 550). The better gear is a reason to
  keep exploring and take on new bounties as they arrive. Purchases are final.
- **Act I spends what it pays.** Five live contracts pay 6,100 credits, and
  the full Outfitters costs 6,100. A hunter who buys everything finishes at
  zero. Replay does not pay again. The ray-gun and holster add draw time.
  The Red Bandana forgives one early shot (and, in a Standoff, one costly card) and does not change the painting.
  Party rounds (the mole bounty) pay outside this sum: small flat amounts, at most three
  paid rounds a day, so the Outfitters can be bought sooner by hunters who play with friends.

## Hosting (2026-09-29)

- **Public game:** https://cosmic-conquest-ten.vercel.app (Vercel project `cosmic-conquest`,
  team "anthonyhinojosa77's projects", Hobby plan). Every push to GitHub `main` builds and
  goes live in about a minute; the GitHub commit gets a Vercel status you can click.
- **Data:** Turso database `cosmic-conquest-db` (US East, Starter/free plan) installed from
  the Vercel Marketplace and connected to the project as `DATABASE_TURSO_DATABASE_URL` /
  `DATABASE_TURSO_AUTH_TOKEN`. Hunters, credits, claims, clue finds and the leaderboard live
  there. The Vercel dashboard's Storage tab opens it ("Open in Turso Cloud" has a SQL shell).
- **How it runs:** the client is static files on Vercel's CDN; the API is one function
  (`api/index.ts`) with the voice MP3s bundled in. See README "Vercel (the public game)".
- **Offline copy:** the Desktop launcher "Play Cosmic Conquest" still runs the latest `main`
  on the MacBook at http://localhost:5055 with its own local database; its saves are separate.

## Known limits

- **Anonymous players:** a hunter is one browser's cookie, with no account. Since
  2026-11-16 a hunter code (under the hunter card in the Bounty Office) brings a hunter
  back after cookies are cleared, on another phone, or in the iPhone Home Screen app. A
  player who never saved their code and loses the cookie still starts over, and could
  collect a bounty again, capped by the rate limit.
- **The server is the referee:** clue text, puzzle answers and culprits live
  only on the server. It records each clue a hunter finds, checks decoder keys,
  hands out items only when the right spot is searched, refuses accusations
  until enough clues are on record, and pays out only after a correct
  accusation and a showdown that took at least as long as the shortest DRAW!.
- **Reaction time can't be proven:** the quick-draw itself still runs in the
  player's browser, so an auto-clicker could win it. No web or downloaded game
  can fully stop that; the server makes sure the duel actually happened.
- **Animation:** the showdown and scenes stay mostly still, like
  storybook panels. Frame-by-frame animation belongs to the arcade mode
  (phase 9) only.

## Survey of 2026-11-15: fixed, and still open

Fixed the same day (owner's pick, "stability fixes"):
- The three public feeds return their newest 50 entries (`FEED_LIMIT`), read by id, so a
  flooded table costs 50 row reads, not the whole table. Predictions and dishes are shown
  most-voted first as before. An entry with 50 newer than it is no longer shown, votes
  or not; keeping the best-voted ones on the page belongs with the moderation work below.
- Open pages re-read a feed every 25 seconds, not every 5 (`FEED_REFRESH_MS`). The page
  that sends a post re-reads at once, and a new post is always among the newest 50.
- A database that can't be reached at start-up is tried again by the next request
  (before, that server instance answered errors until it was recycled).
- Unknown `/api` paths, broken request bodies and anything thrown inside the server now
  answer `{ error }` JSON with nothing internal in it, and the browser shows a plain
  line, never a host's error page or a database message. (The voice and art routes still
  answer a bare 404.)
- `body-parser` updated to 2.4.0 (a denial-of-service fix).

Built on 2026-11-16 (owner's pick: a lasting code):
- **Keep-your-hunter code.** Under the hunter card: "Show my hunter code" gives a
twelve-character code (like ABCD-EFGH-JKLM, no look-alike characters) that the player
  can look at again any time. (The example shown to the owner when choosing had sixteen
  characters and spoke of the hunter card itself; the build uses twelve, in a panel
  directly under the card.) Typed into another browser or device, it makes that browser
  the same hunter. "Make a new code" replaces it and the old one stops working.
  - Entering a code does not merge hunters. The hunter that device had is left behind,
    reachable only by its own code. If that hunter has done anything (credits, a case
    started, gear, an item, or a chosen callsign), the server answers the first request
    with a question instead of switching, and switches only when the page sends the code
    again from its Replace button. The server decides this from its own record, so a page
    showing old news (a second tab, say) cannot skip the question.
  - Anyone who has a hunter's code can play as that hunter, and the panel says so. Wrong
    tries are limited to ten per quarter hour (per server instance, like the other limits);
    the code's length is the real guard against guessing.
  - Another website cannot switch a visitor's hunter or use up their ten tries: the code
    routes turn away anything another site caused before doing anything or counting a try.
    (The general allowance of 600 requests per quarter hour per address still counts such
    requests, as it does for the whole API.)
  - Found and fixed on the way: a form posted from another site arrives without the
    visitor's cookie, and the server used to answer any such request with a brand-new
    cookie, which replaced the visitor's hunter with a blank one. A request another site
    caused is now never given a cookie (`fromElsewhere` in `server/middleware.ts`).
  - A new code stops the old code working, but a device that already used the old code is
    that hunter by its cookie and stays so. There is no way to sign another device out.
  - The iPhone install tip now says the Home Screen app may start with a fresh hunter.
    Whether it does depends on the iOS version; this was not tested on a device.
  - This is the "recognise a hunter across devices" piece the mole bounty needs.

Fixed on 2026-11-16: the hunter cookie used to run out one year after the first visit,
however often the hunter played, and the browser then started a new hunter. Loading the
game on any page now gives the cookie a fresh year (the app reads the profile once per
load, and that read renews it; moving between pages without reloading does not read again).

Still open, not started (the owner has seen the list):
- **Rate limits on Vercel** are counted per server instance and reset on a cold start, so
  they hold back far less than their numbers say. They need a shared store.
- **Votes without a cookie** each count as a new voter.
- **No moderation.** Posts on the public pages cannot be hidden or deleted, names are
  free text, and the arrivals log accepts any `world` and `action` text.
- **Throwaway profiles** can script first-run answers onto the leaderboard and the wire.
- **Link preview.** `client/index.html` has no preview picture, and its description still
  mentions a "Time Capsule".
- **Phone Back** leaves a case rather than closing the open sheet or stage.
- **Libraries:** `npm audit` still lists other advisories. Some have non-breaking fixes
  (`proxy-addr`, `nanoid`, `postcss` and others; only `body-parser` was in the approved
  scope). `drizzle-orm` below 0.45.2 and `zod` need breaking upgrades. The survey judged
  none of them triggered by this code as configured; that judgment has not been
  independently checked.
- **The repository is public** and `server/bounties.ts` holds every answer (already an
  open owner question below).

## Carried over from the 2026-10-04 handoff (moved 2026-11-09)

Ruled out (do not retry):
- Hosting the game on GitHub Pages (needs a live server and database).
- `better-sqlite3` and the default `@libsql/client` entry on Vercel (native binary missing from the function bundle); the server uses the web client for hosted databases.
- A service worker, AVIF, or 960 px image variants (poor value; zoomed phone scenes need the full-width art).
- Forcing or asking for landscape (iPhones cannot lock orientation from a web page).
- Constantly pulsing hotspot dots and full-height edge arrows (replaced by glints, a "Look closer" button and small arrow tabs).
- Taking Suno audio from its streaming addresses; use the Download button. Do not download more from Suno without asking; the ten chosen takes are in Drive ("Retro Futurism/Music") and are the source for `script/audio/music.sh`.
- An agent deleting rows in the live database (blocked by safety checks; the owner runs or approves it).

Decisions made:
- Music is prepared for looping by `script/audio/music.sh`: silence trimmed, 0.8 s fade in, 3 s fade out, -18 LUFS, AAC 128 kbps.
- Scenes on phones are drawn about 1.85 times the screen width and swiped sideways (`VISIBLE_SHARE = 0.54` in `client/src/components/Scene.tsx`).
- Art in `/scenes` and `/game` is cached 7 days and not fingerprinted, so replaced art needs a new file name.
- Villain showdown pictures live in `art/showdown/<bounty id>.webp` behind `/api/art/showdown/:bounty`.
- Voices: 1950s transatlantic announcer narrator, regional accents per world, Aurora's voice untreated and unchanged.
- Audio must feel like 1950s radio; the game is phone-first (pictures fill the screen, loading animated).

Open owner questions (as of 2026-10-08):
- Approve the live music by ear at phone size, and say whether to apply a lighter old-time-radio treatment (narrower range, tape warmth, faint crackle) to all music at import (recommended yes; if yes, add it to `script/audio/music.sh`, re-import from Drive, run the checks, push).
- Results of his QA play-through (Google Doc "Cosmic Conquest QA Checklist - 30 Sept 2026 build"), including whether the zoomed art is sharp enough on his phone.
- The live leaderboard shows a test hunter "Vercel Tester"; clearing it means deleting rows of `bounty_claims`, `clue_finds`, `showdowns`, `player_items` and `players` in the Turso console.
- The repository is public, so case answers in `server/bounties.ts` and villain art are readable; keep public or make private?
