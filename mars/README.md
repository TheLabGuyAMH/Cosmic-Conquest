# Return to Sender

## Full Mars adventure · December 24, 2026

After closing Rustlers of the Red Sands, open [Mars in the Arcade](https://cosmic-conquest-ten.vercel.app/?mars=1#/arcade) and choose **Play adventure**. **Ranked chase** keeps the original rules and leaderboard. The standalone file **Return to Sender.html** carries the entire episode, including music, voices, fonts and art. Open the extracted file in a desktop browser for offline play.

The hunter and Quill use A and C’s shared drawings. The chase crosses C’s panoramic valley and depot before arriving at A’s painted showdown. B’s freight switch affects the action through the finale.

1. Inspect the farm and the depot. Use Sprinkles’ account, the working tower and the decoded message to tag the shipment.
2. Choose a line that can carry the load and keep it on Mars. You can reroute the freight or board without the water trap.
3. Jump the striped carts, ride the lifts and catch pink stars. On the local line, stand over blue until a stamp locks on. Step clear to prime the valve and earn a card. Try this once in each chase.
4. On foot, on the wagon and in the cab, lure a stamp onto the new seal. A burst clears incoming shots, interrupts Quill for 2.4 seconds and deals up to 103 damage once per round. The hunter must land the last shot.
5. Win to send the Rain-Makers home. Full chase wins save a local best by route and difficulty. Retrying from the depot or Quill gives a fresh supply of hearts in practice. Only a run from the first chase can set a best.

On touchscreens use the marked clues and the buttons below the action. On a controller move with the stick or direction pad. The bottom button confirms or jumps, right dashes, left spends a card, top fires in manual mode, and Start pauses. The pause menu also controls automatic fire and reduced motion.

## Original comparison editions

Open the extracted **Start Here.html** in a desktop browser. Each A, B or C file also opens on its own. The games use local HTML, scripts, artwork, sound and fonts. They need no server or sign-in. The launcher’s **Match the action across editions** switch keeps each edition’s art and music and uses A’s investigation, combat, health, timing and seed. Keep the screen orientation and difficulty the same for a visual comparison.

| Edition | What to notice | First victory | Main risk |
| --- | --- | --- | --- |
| A • Living Pulp | New painted cover, resort and ending with the detailed original cast | Lure the falling stamp to the blue seal and step away after it locks | The cargo clue has little lasting effect |
| B • Atomic Frontier | New angular hunter, clerk, moonlit rail yard, cover and ending | Use the parcel’s weight and destination to choose a siding. A correct route gives a longer opening and a stronger burst. A bypass leaves a straight gunfight. | Eight hunter poses and four clerk poses show less of the motion between actions |
| C • Cosmic Outlaws | Familiar resort, cast and story illustration with a tighter attack sequence | Dash within 485 ms before impact on Normal or 760 ms on Easy to trigger the seal | Players who miss the timing can lose the reason for finding the cargo |

Each starts with the same leaking 410 lb Rain-Maker. The chase crosses Ares Valley and the freight depot. Quill fights on foot, on the mail wagon and in the cab. Each of the three seals can clear danger once in its round. The burst cannot skip a round or land the winning shot. To reverse the alternate route in B, choose the switch again before boarding.

## Controls

Use Enter to start and confirm, 1–3 to inspect, E at the title to change difficulty. Arrows or A/D move, Down ducks, Space jumps and a second tap near a pink star catches it. Shift dashes, X spends a card, F changes automatic fire, Z holds manual fire, M toggles audio, P pauses and R reduces motion. The game also accepts touch and controller inputs. Best scores use browser storage when available, separate from the live game.

## Rebuild and check

With the project dependencies installed, run `npm run mars:check` and `npm run mars:build`. The four comparison files and one full adventure go to `dist/mars/`, outside `dist/public/`. Run the ordinary production build first when doing both, because it cleans dist. Keep the three comparison files and launcher together. The full adventure can travel alone. The production build also writes a private web document at `dist/mars-story/episode.html`. The server checks the case before sending it.

The [tests](episode.test.ts) replay [button changes](inputs.json) from the train boarding onward. Tokens give the frame followed by the held buttons. The twelve studies use seed 210, automatic fire and the correctly routed shipment. The [eight adventure runs](adventure.json) cover both switch outcomes, screen sizes and difficulties with the same seed and automatic fire. The episodes share the existing Arcade simulation, then apply the trap to stamps that actually cross the seal. These tests do not manipulate health or positions during the replays.

The extracted adventure finished all eight runs in Chrome with networking disabled. The two Normal runs on a wide screen took 136 seconds with the valves and 154 seconds on the bypass, counting from boarding. The full recording includes the investigation and ending, for a total of 3 minutes 35 seconds. Both checkpoint retries were exercised after losses. Tests used simulated phone layouts, touch and controller inputs.

### Comparison results

On December 24, all 12 comparison replays won across both layouts and difficulties. The packaged Normal runs on the wide screen ended as follows.

| Edition | Game clock | Hearts left | Successful seals | Local points |
| --- | ---: | ---: | ---: | ---: |
| A | 58 s | 5 of 7 | 3 | 19,433 |
| B | 52 s | 7 of 8 | 3 | 20,335 |
| C | 65 s | 1 of 6 | 3 | 18,104 |

The complete films include the investigation and closing frames. They render every other simulation step at 30 frames per second and mix the game’s own sound cues at their scheduled times. The separate 45-second comparison lines up seven scenes, shifting audio focus between editions. The guide includes the same scenes as stills and two audio samples per game.

The playable files, guide and videos are in OneDrive under **Codex / Cosmic Conquest / Arcade / 2026-12-24**. Chrome checks covered the launcher, matched rules, keyboard, simulated touch and gamepad inputs, retries and the Normal endings. The Easy runs with decisions made in groups allowed pauses. Neither scripted victories nor short frame timing samples predict a new player’s experience. Physical controller and phone checks and a listening comparison remain open.

## Direction chosen on December 24

Anthony chose the hunter and rival animation shared by Living Pulp and Cosmic Outlaws as the foundation for Cosmic Conquest. The full episode uses Quill’s boarding, recoil and fall drawings, the moving cab and the switch from Atomic Frontier. These three standalone builds remain the original comparison.

For the separate animation study, [build 37a6d5b](https://github.com/TheLabGuyAMH/Cosmic-Conquest/tree/37a6d5b23b70cde6c79193a169598e9f15d6883b/mars) pins the art, code and inputs. The [character sheet](art/castB.webp) has four columns and three rows. The [renderer](paint.ts) uses cells 0 through 7 for the hunter and 8 through 11 for Quill. The running poses advance every 24 units traveled. See the wide Normal B run in [the recorded inputs](inputs.json) for timing.
