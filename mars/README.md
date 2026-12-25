# Return to Sender • Mars screenings

Open the extracted **Start Here.html** on a Mac. Each A, B or C file also opens on its own. The games use local HTML, scripts, artwork, sound and fonts. They need no server or sign-in. The launcher’s **Match the action across editions** switch keeps each edition’s art and music and uses A’s investigation, combat, health, timing and seed. Keep the screen orientation and difficulty the same for a visual comparison.

| Edition | What to notice | First victory | Main risk |
| --- | --- | --- | --- |
| A • Living Pulp | New painted cover, resort and ending with the detailed original cast | Lure the falling stamp to the blue seal and step away after it locks | The cargo clue has little lasting effect |
| B • Atomic Frontier | New angular hunter, clerk, moonlit rail yard, cover and ending | Use the parcel’s weight and destination to choose a siding. A correct route gives a longer opening and a stronger burst. A bypass leaves a straight gunfight. | Eight hunter poses and four clerk poses show less of the motion between actions |
| C • Cosmic Outlaws | Familiar resort, cast and story illustration with a tighter attack sequence | Dash within 485 ms before impact on Normal or 760 ms on Easy to trigger the seal | Players who miss the timing can lose the reason for finding the cargo |

Each starts with the same leaking 410 lb Rain-Maker. The chase crosses Ares Valley and the freight depot. Quill fights on foot, on the mail wagon and in the cab. Each of the three seals can clear danger once in its round. The burst cannot skip a round or land the winning shot. To reverse the alternate route in B, choose the switch again before boarding.

## Controls

Use Enter to start and confirm, 1–3 to inspect, E at the title to change difficulty. Arrows or A/D move, Down ducks, Space jumps and a second tap near a pink star catches it. Shift dashes, X spends a card, F changes automatic fire, Z holds manual fire, M toggles audio, P pauses and R reduces motion. The game also accepts touch and controller inputs. Best scores use browser storage when available, separate from the live game.

## Rebuild and check

With the project dependencies installed, run `npm run mars:check` and `npm run mars:build`. The four files go to `dist/mars/`, outside `dist/public/`. Run the ordinary production build first when doing both, because it cleans dist. Keep the four files together when copying the launcher.

The [tests](episode.test.ts) replay [button changes](inputs.json) from the train boarding onward. Tokens give the frame followed by the held buttons. All replays use seed 210, automatic fire and the correctly routed shipment. The episodes share the existing Arcade simulation, then apply the trap to stamps that actually cross the seal. These tests do not manipulate health or positions during the replays.

On December 24, all 12 replays won across both layouts and difficulties. The packaged Normal runs on the wide screen ended as follows.

| Edition | Game clock | Hearts left | Successful seals | Local points |
| --- | ---: | ---: | ---: | ---: |
| A | 58 s | 5 of 7 | 3 | 19,433 |
| B | 52 s | 7 of 8 | 3 | 20,335 |
| C | 65 s | 1 of 6 | 3 | 18,104 |

The complete films include the investigation and closing frames. They render every other simulation step at 30 frames per second and mix the game’s own sound cues at their scheduled times. The separate 45-second comparison lines up seven scenes, shifting audio focus between editions. The guide includes the same scenes as stills and two audio samples per game.

The playable files, guide and videos are in OneDrive under **Codex / Cosmic Conquest / Arcade / 2026-12-24**. Chrome checks covered the launcher, matched rules, keyboard, simulated touch and gamepad inputs, retries and the Normal endings. The Easy runs with decisions made in groups allowed pauses. Neither scripted victories nor short frame timing samples predict a new player’s experience. Physical controller and phone checks and a listening comparison remain open.

## Direction chosen on December 24

Anthony chose the hunter and rival animation shared by Living Pulp and Cosmic Outlaws as the foundation for Cosmic Conquest. The full Mars episode should smooth out transitions, give the characters more expressive reactions and make investigation change what the player can do in combat, as in Atomic Frontier. These three standalone builds remain the original comparison.

For the separate animation study, [build 37a6d5b](https://github.com/TheLabGuyAMH/Cosmic-Conquest/tree/37a6d5b23b70cde6c79193a169598e9f15d6883b/mars) pins the art, code and inputs. The [character sheet](art/castB.webp) has four columns and three rows. The [renderer](paint.ts) uses cells 0 through 7 for the hunter and 8 through 11 for Quill. The running poses advance every 24 units traveled. See the wide Normal B run in [the recorded inputs](inputs.json) for timing.
