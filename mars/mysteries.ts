import type { Stop } from "./story";
type Choice = [label: string, detail: string];
export interface Mystery {
  id: string;
  world: number;
  planet: string;
  rival: string;
  title: string;
  opening: string;
  subtitle: string;
  locations: [string, string];
  leads: [Stop, Stop];
  puzzle: { title: string; question: string; choices: Choice[]; answer: number; hint: string };
  device: { title: string; question: string; choices: Choice[]; answer: number };
  action: string;
  burst: string;
  shortcut: string;
  stage: string;
  finale: string;
  rescue: string;
  epilogue: string;
  intro: string;
  theme: string;
  tint: [string, string, string, string, string];
}
export const mysteries: Mystery[] = [
  {
    id: "heart-of-luna",
    world: 0,
    planet: "Luna",
    rival: "Cookie",
    title: "Midnight Malt",
    opening:
      "The Heart of Luna vanished without breaking the glass. A trail of syrup leads to the all-night diner.",
    subtitle: "A crystal on the night shift",
    locations: ["expo-scene", "diner-scene"],
    intro: "investigate",
    theme: "encore-malt",
    tint: ["#291a29", "#fff1cb", "#ffbc47", "#aa3028", "#66eee0"],
    leads: [
      {
        place: "Lunar Expo • 11:52 PM",
        next: "Follow the syrup",
        prompt:
          "The case is spotless. Somebody knew how to open it from below. Find the trail out of the Expo.",
        leads: [
          {
            x: 0.45,
            y: 0.58,
            title: "The glass dome",
            text: "One crooked screw in the base. Malt syrup on the threads. Moon dust glitters in the sticky trail.",
          },
          {
            x: 0.76,
            y: 0.55,
            title: "Butler’s memory",
            text: "“Last visitor, 11:52. White paper cap. Aroma of fry oil. I offered him a napkin.”",
          },
          {
            x: 0.89,
            y: 0.55,
            title: "Long-distance call",
            text: "Madame Quasar stayed on the line to Mars all night. The booth’s clock agrees. The thief came from the kitchen.",
          },
        ],
      },
      {
        place: "Astro Diner • Midnight",
        next: "Check the counter",
        prompt:
          "The kitchen is closed. Something in the mixer is still turning. Find what Cookie carried out.",
        leads: [
          {
            x: 0.49,
            y: 0.65,
            title: "The mixer",
            text: "Moon dust jams the mixer. The soda line feeds a cherry chute. The cook ducks to load the kitchen machines.",
          },
          {
            x: 0.92,
            y: 0.56,
            title: "Servo’s last order",
            text: "“Cookie left early with his lunchbox. I packed a sandwich. He needed two hands to lift it.”",
          },
          {
            x: 0.09,
            y: 0.49,
            title: "Behind the jukebox",
            text: "A paper cap dusted with moon glitter. COOKIE is stitched inside. A diagram shows the cherry return below the counter.",
          },
        ],
      },
    ],
    puzzle: {
      title: "What left with Cookie?",
      question: "Find the container that carried the missing crystal out of the diner.",
      choices: [
        ["Syrup jug", "Sticky enough, but still sealed under the mixer."],
        ["Sugar tin", "Full of ordinary sugar. It never left the counter."],
        ["Lunchbox", "The clasp is bent. Something much heavier than a sandwich went inside."],
      ],
      answer: 2,
      hint: "Servo saw Cookie carry the heavy lunchbox.",
    },
    device: {
      title: "Switch the soda line",
      question: "Which pipe sends a bouncing cherry back under Cookie’s grill?",
      choices: [
        ["Milk", "Feeds the shake glasses above the counter."],
        ["Return", "Catches cherries at floor level and sends them back to the grill."],
        ["Drain", "Empties into a tank under the street."],
      ],
      answer: 1,
    },
    action: "Duck on the blue grate as a cherry bounces past. Hold Down to send it back under the grill.",
    shortcut: "Hold Down on blue for the cherry",
    burst: "returns",
    stage: "The diner is on wheels. Jump the rolling malts and watch for a second pitch.",
    finale: "Breakfast is served!",
    rescue: "The grill rolls to a stop. A crystal drops out of Cookie’s lunchbox and lands in a malt glass.",
    epilogue:
      "The Heart is back under glass. Servo puts a new item on the menu. “One malt. Hold the moon dust.”",
  },
  {
    id: "venus-fog",
    world: 2,
    planet: "Venus",
    rival: "Vance",
    title: "Room Disservice",
    opening: "The fog show came twenty minutes early. When it cleared, the Star of Venus was gone.",
    subtitle: "A jewel in the clouds",
    locations: ["venus-lounge", "venus-conservatory"],
    intro: "encore-resort",
    theme: "encore-mist",
    tint: ["#182036", "#fff0d8", "#ffc455", "#af3051", "#75ffee"],
    leads: [
      {
        place: "Cloud Lounge • 11:40 PM",
        next: "Follow the petal",
        prompt: "Music still plays across the ballroom. A few seconds of thick fog gave the thief cover.",
        leads: [
          {
            x: 0.48,
            y: 0.8,
            title: "The velvet case",
            text: "A wet orchid petal and a torn slip lie under the empty case. The left edge of the slip bears a 4.",
          },
          {
            x: 0.91,
            y: 0.46,
            title: "The key board",
            text: "A uniformed guest returned the suite key. A scrap torn on both sides shows the middle digit, 1.",
          },
          {
            x: 0.16,
            y: 0.42,
            title: "Live on Venus",
            text: "The broadcast carries every tap of Maestro Lune’s baton through the blackout. The orchestra played on.",
          },
        ],
      },
      {
        place: "Glass Gardens • 11:53 PM",
        next: "Try the padlock",
        prompt: "A cold draught blows through the orchids. The footprints end at a pilot’s locker.",
        leads: [
          {
            x: 0.31,
            y: 0.42,
            title: "Snapped stem",
            text: "The missing blossom matches the petal. In the soil lies the right edge of a slip marked 8.",
          },
          {
            x: 0.13,
            y: 0.57,
            title: "Fog timer",
            text: "Dock Control changed the show from midnight to 11:40. Fog hid a service runway above the dock. A row of three blaster lights shines through.",
          },
          {
            x: 0.92,
            y: 0.56,
            title: "Gondola dock",
            text: "Vance’s locker has three dials. A safety plate reads, “Reverse thrust clears the pilot lane.”",
          },
        ],
      },
    ],
    puzzle: {
      title: "Open the pilot’s locker",
      question: "Join the three scraps from left to right. Which combination opens the lock?",
      choices: [
        ["4 • 1 • 8", "The left digit comes first, the double tear in the middle, then the garden scrap."],
        ["8 • 1 • 4", "The garden scrap would sit on the left."],
        ["4 • 8 • 1", "The scrap torn on both sides would sit on the right."],
      ],
      answer: 0,
      hint: "The key board scrap goes between 4 and 8.",
    },
    device: {
      title: "Clear the flight path",
      question:
        "Vance’s cape and the Star are inside. Which fan setting will blow the fog back at his gondola?",
      choices: [
        ["Idle", "Let the fog settle in the lounge."],
        ["Exhaust", "Blow away from the dock, toward the hunter."],
        ["Reverse", "Send the crosswind back toward the pilot lane."],
      ],
      answer: 2,
    },
    action: "Stand on the blue fan. Dash right when the wind starts to blast Vance with his own fog.",
    shortcut: "Dash right from blue in a gust",
    burst: "reversals",
    stage: "The bell crew has taken to the air. Dash through the wind and duck under low flights.",
    finale: "Clear skies over Venus",
    rescue: "The pilot makes one last emergency landing. The hunter retrieves the Star from the locker.",
    epilogue: "The necklace catches the first light. Tonight’s fog show starts at midnight, right on cue.",
  },
  {
    id: "saturn-orrery",
    world: 3,
    planet: "Saturn",
    rival: "Tuttle",
    title: "The 12:01 to Titan",
    opening:
      "The planets of the Sterling Orrery have stopped. Its brass heart is already on the sleeper train.",
    subtitle: "A race against the rings",
    locations: ["saturn-observatory", "saturn-dining"],
    intro: "encore-case",
    theme: "encore-clock",
    tint: ["#201d39", "#fff1cc", "#ffca55", "#a53535", "#76ebff"],
    leads: [
      {
        place: "Ring Observatory • 11:35 PM",
        next: "Board the sleeper",
        prompt:
          "The model solar system is silent. Professor Tuttle says he spent the evening at the telescope.",
        leads: [
          {
            x: 0.61,
            y: 0.5,
            title: "Empty spindle",
            text: "The Saturn Gear lifted straight off its spindle. The brake catches a turning gear. The sketch shows lifts stopping and arrows pointing backward.",
          },
          {
            x: 0.88,
            y: 0.29,
            title: "Frozen telescope",
            text: "The dome shut at 9:05 for a ring storm. Ice still covers the lens cap. Nobody used it tonight.",
          },
          {
            x: 0.15,
            y: 0.65,
            title: "Guest book",
            text: "10:15. Pip brought cocoa for the professor, found the observatory empty and carried it back.",
          },
        ],
      },
      {
        place: "Dining car • 11:55 PM",
        next: "Check the luggage",
        prompt:
          "The train waits for its midnight signal. A cold cup and a claim tag may tell you where the gear is going.",
        leads: [
          {
            x: 0.24,
            y: 0.72,
            title: "Dinner for one",
            text: "Lady Ashgrove signed her dinner bill at 11:50. The waiter saw her at the table through all seven courses.",
          },
          {
            x: 0.41,
            y: 0.43,
            title: "Cold cocoa",
            text: "Pip’s untouched cup has a slip for 10:15. The professor’s story has lost an hour.",
          },
          {
            x: 0.82,
            y: 0.2,
            title: "Luggage rack",
            text: "Over Tuttle’s seat, a velvet case bulges around a heavy disc. The tag reads Titan Transfer.",
          },
        ],
      },
    ],
    puzzle: {
      title: "Which bag goes to Titan?",
      question: "Match the missing gear to its shape, covering and destination.",
      choices: [
        ["Hat box", "A round box with a satin lining. The ticket says Ring Hotel."],
        ["Velvet case", "A round brass rim presses against the lining. Transfer at Titan."],
        ["Tool roll", "Soft canvas with tools inside. Also bound for Titan."],
      ],
      answer: 1,
      hint: "Look for a brass disc in a velvet case.",
    },
    device: {
      title: "Set the watchmaker’s brake",
      question: "The diagram shows the brake catches a gear only while it turns. When should it engage?",
      choices: [
        ["In orbit", "Catch the teeth as the gear circles its spindle."],
        ["At rest", "Lock an empty spindle while it is still."],
        ["After release", "Let the gear fly free of the mechanism."],
      ],
      answer: 0,
    },
    action: "Stand on the blue dial. Play a Card when the gears start circling to jam the clockwork.",
    shortcut: "Use Card on blue during orbit",
    burst: "gear jams",
    stage: "The dining car is running fast. Cuckoos dive through the rows of bouncing clocks.",
    finale: "Right on time",
    rescue:
      "Tuttle’s velvet case springs open. The hunter catches the Saturn Gear before it rolls off the train.",
    epilogue: "The model planets start to turn. At the first chime, Pip finally delivers a hot cup of cocoa.",
  },
  {
    id: "neptune-deep",
    world: 4,
    planet: "Neptune",
    rival: "Finn",
    title: "Deep Trouble",
    opening:
      "The golden submarine Tomorrow slipped its moorings. Follow a silent echo into the midnight sea.",
    subtitle: "A mystery below the lights",
    locations: ["neptune-pen", "neptune-promenade"],
    intro: "encore-preview",
    theme: "encore-diver",
    tint: ["#0d2738", "#fff0d0", "#ffc355", "#b63a4e", "#69f8ee"],
    leads: [
      {
        place: "Sterling Pen • 2:12 AM",
        next: "Trace the echo",
        prompt: "The berth is empty. Find the clues that narrow the search for a submarine in the dark.",
        leads: [
          {
            x: 0.45,
            y: 0.56,
            title: "Empty berth",
            text: "The mooring lines lie in perfect coils. Whoever took the Tomorrow knew the release sequence.",
          },
          {
            x: 0.86,
            y: 0.47,
            title: "Pressure chamber",
            text: "Rusty has been sealed in here since eleven. “She’s too tall for the shallows. Try deep water.”",
          },
          {
            x: 0.21,
            y: 0.79,
            title: "Harbor chart",
            text: "The Coral Arch sits at A3. The rows run east and west. The vents let swimmers float. A downward kick sends them diving.",
          },
        ],
      },
      {
        place: "Aquacade • 2:31 AM",
        next: "Plot a dive",
        prompt: "One performer vanished after the late show. Find where her trail meets the sonar echo.",
        leads: [
          {
            x: 0.13,
            y: 0.55,
            title: "Old Ping",
            text: "A large contact left the pen at 2:12. At 2:31 it stopped due east of the Coral Arch, on the same row.",
          },
          {
            x: 0.56,
            y: 0.53,
            title: "Beacon keeper",
            text: "“No submarine crossed my beam.” The Tomorrow stayed in darkness beyond the Beacon.",
          },
          {
            x: 0.89,
            y: 0.49,
            title: "Stage door",
            text: "Coralie Finn signed out for a swim at 1:55. Her green costume is still dripping, with a patch of sequins missing.",
          },
        ],
      },
    ],
    puzzle: {
      title: "Where did the echo stop?",
      question: "Find deep, unlit water east of the Coral Arch on row 3.",
      choices: [
        ["B3", "Shallow water east of the arch. No light reaches this shelf."],
        ["D3", "Deep water on the right row. The Beacon sweeps it every ten seconds."],
        ["C3", "A deep trench east of the arch, just outside the Beacon’s light."],
      ],
      answer: 2,
      hint: "Choose the dark trench on row 3.",
    },
    device: {
      title: "Rig the pressure vents",
      question:
        "Green sequins on the periscope! Which valve will drive a rising pearl up into Finn’s machine?",
      choices: [
        ["Lift", "Release pressure upward when a swimmer jumps off the vent."],
        ["Intake", "Draw water down beneath the diving bell."],
        ["Bypass", "Send pressure out to sea, away from the submarine."],
      ],
      answer: 0,
    },
    action: "Stand on a blue vent. Jump when a pearl lights up under your boots to launch it at Finn.",
    shortcut: "Jump from blue at the pearl flash",
    burst: "launches",
    stage: "The promenade is taking on water. Rays skim overhead. Keep moving as the deck lights up.",
    finale: "Home with the tide",
    rescue:
      "The last pearl sinks into the sand. The hunter takes the wheel and guides the Tomorrow out of the trench.",
    epilogue:
      "Gold glints in the Sterling Pen. The Aquacade puts up a sign in the morning. “Mermaid wanted. Must swim.”",
  },
];
