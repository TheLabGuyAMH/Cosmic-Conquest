import { shiftLetters, type CaseSolution } from "../shared/game.js";

// Server-only bounty solutions — kept out of shared/ so they don't ship to the browser.
// The showdown/outro name the culprit, so they're only sent after a correct accusation.
// `proof`: the found clues (or caught lies) that back up naming the culprit; an
// accusation needs the right suspect AND one of these.
// `proofGroups`: late cases want two pieces of evidence, one from each group, answering
// the two questions in the case's shared `proofPrompts` (in the same order).
export type Solution = {
  suspect: string;
  proof: readonly string[];
  beforeAccusation?: readonly string[];
  proofGroups?: readonly [readonly string[], readonly string[]];
} & CaseSolution;

export const BOUNTY_SOLUTIONS: Record<string, Solution> = {
  "heart-of-luna": {
    suspect: "cookie",
    // Every clue but the videophone log (Madame Vela's alibi) points at Cookie: the malt
    // syrup and moon dust, the diner cap and fry oil, the clogged mixer, Servo, the cap.
    proof: ["dome", "robot", "mixer", "servo", "jukebox", "breakthrough-1"],
    outro: "The Heart of Luna is back under the Expo dome, and Cookie is cooling off in the Lunar lock-up.",
    showdown: {
      opponent: "\"Cookie\" Carmichael",
      image: "/api/art/showdown/heart-of-luna",
      taunt: "Cookie backs against the grill, hand hovering over his spatula blaster. \"You'll never take me alive, hunter!\"",
    },
  },
  "saturn-orrery": {
    suspect: "tuttle",
    // The locked case, the caught lie, and the two clues that break his alibi:
    // the telescope log and the cocoa that came back because he was not there.
    // Naming him also takes his own caught lie. Lady Ashgrove's lie does not stand in for it.
    proof: ["luggage", "breakthrough-2", "telescope", "galley", "guestbook"],
    beforeAccusation: ["breakthrough-2"],
    // Where the gear is now, and what breaks his alibi.
    proofGroups: [["luggage"], ["telescope", "galley", "guestbook", "breakthrough-2"]],
    outro: "The Saturn Gear clicks back onto its spindle and the Sterling Orrery chimes again. Professor Tuttle will be lecturing on Titan after all, from the inside of the Titan lock-up.",
    showdown: {
      opponent: "Professor Orson Tuttle",
      image: "/api/art/showdown/saturn-orrery",
      scene: "./game/showdown-platform-saturn.webp",
      taunt: "Tuttle snaps his pocket watch shut and reaches for his brass spyglass-pistol. \"Aurora's gears belong to those who understand them, hunter!\"",
    },
  },
  "venus-fog": {
    suspect: "vance",
    // The signed log names him. So do the wet footprints toward the gondola dock,
    // and the fog log signed "Dock Control."
    proof: ["locker", "orchids", "fog-machine", "breakthrough-1"],
    beforeAccusation: ["breakthrough-1"],
    outro: "The Star of Venus is back around its owner's neck, the fog show runs on schedule again, and Captain Vance is taking the long gondola ride down to the Venus lock-up.",
    showdown: {
      opponent: "Captain Teddy Vance",
      image: "/api/art/showdown/venus-fog",
      scene: "./game/showdown-deck-venus.webp",
      taunt: "Vance swirls his fog-grey cape and flashes that famous grin. \"Nobody catches the Fog Phantom, hunter. Nobody!\"",
    },
  },
  "neptune-deep": {
    suspect: "coralie",
    // Her stage-door log and dripping tail missing its scales, and the "C.F." note and
    // sequinned mask left aboard the Tomorrow. The berth's lone sequin alone names no one.
    proof: ["stage-door", "chart", "breakthrough-1"],
    beforeAccusation: ["breakthrough-1"],
    // What ties her to the stolen sub, and what puts her out of the Aquacade that night.
    proofGroups: [["chart"], ["stage-door", "breakthrough-1"]],
    outro: "The Tomorrow is back in her berth, polished and gleaming, and the Aquacade is holding auditions for a new mermaid. Coralie Finn is practicing her breath-holding in the Triton lock-up.",
    showdown: {
      opponent: "Coralie Finn",
      image: "/api/art/showdown/neptune-deep",
      scene: "./game/showdown-promenade-neptune.webp",
      taunt: "Coralie Finn peels off her flowered swim cap and levels a pearl-handled harpoon pistol. \"Aurora's fortune belongs to whoever dives deepest, hunter!\"",
    },
  },
  "red-sands": {
    suspect: "quill",
    // The crates and the telegram signed "Q." name the freight clerk. So do the
    // monorail freight-dolly tracks leaving the empty pad.
    proof: ["crates", "telegram", "pad", "breakthrough-1"],
    beforeAccusation: ["breakthrough-1"],
    outro: "The Rain-Makers are back on their pads, the Ares Valley crops are drinking again, and Rigby Quill is filing his own paperwork in the Phobos lock-up.",
    showdown: {
      opponent: "Rigby Quill",
      image: "/api/art/showdown/red-sands",
      scene: "./game/showdown-street-mars.webp",
      taunt: "Quill tucks his clipboard under one arm, fingers twitching over his stamp-blaster. \"Everything was properly filed, hunter!\"",
    },
  },
};

// Server-only clue text, sent to a hunter when they search that spot (so reading the
// browser code reveals nothing). A clue with a `key` is in code: its text is only
// released when the hunter decodes it with that key.
// A clue with a `code` is behind a combination lock, or hidden on a sea chart (then the
// code is the square, like "C3"); `needs` lists the clues that reveal the combination
// or the square, which must be found before the lock will open or the dive will go.
export const CLUES: Record<string, Record<string, { text: string; key?: number; code?: string; needs?: string[] }>> = {
  "heart-of-luna": {
    dome: { text: "The glass dome is intact, but the base panel was unscrewed and put back crooked. There's a sticky smear of malt syrup on the screws — and a trail of glittering moon dust leading toward the exit." },
    robot: { text: "You rewind the Robot Butler's memory tape. 11:52 PM: 'Good evening, sir. The Expo is closed.' The late visitor wore a paper diner cap and smelled strongly of fry oil. Dr. Gearhart, RB-9's inventor, had locked up and gone home at six." },
    videophone: { text: "The booth's call log shows Madame Vela Quasar on a single call to Mars from 10:15 PM to 1:40 AM — the light-delay charges alone cost her a fortune. She never left the booth." },
    mixer: { text: "The Moon Malt mixer is clogged with something that glitters. Moon dust, and plenty of it. Whoever was back here last night wasn't making milkshakes." },
    servo: { text: "Servo's eyes flicker. 'Cookie clocked out early last night, sir. He took his lunchbox — it looked very heavy. He hasn't come in for his shift today.'" },
    jukebox: { text: "Tucked behind the jukebox: a paper diner cap with 'COOKIE' stitched on the band, dusted with moon glitter. Someone left in a hurry." },
  },
  "saturn-orrery": {
    orrery: { text: "The Sterling Orrery stands frozen, its little planets stopped mid-orbit. Where the Saturn Gear should turn there's an empty brass spindle. The gear came off cleanly, with no scratches: someone opened the case with the orrery's own key." },
    telescope: { text: "The telescope log, in Professor Tuttle's neat hand: \"Ring storm approaching. Dome SHUT 9:05 PM. Reopened 12:40 AM.\" The lens cap is frosted with ring ice that never melted. Nobody looked through this telescope last night." },
    guestbook: { text: "Last night's entries: \"Lady V. Ashgrove, 8:30 PM. A divine little machine!\" and \"P. Kettleby, porter, 10:15 PM. Cocoa for the Professor. Nobody here. Brought it back.\" Tucked between the pages: a pawn ticket from a Titan clock dealer, made out to V. Ashgrove." },
    table: { text: "Lady Ashgrove's table, still set for one. Her dinner check: the seven-course Ring Tasting, ordered at 9:00 PM, signed at 11:50. The waiter robot confirms it. \"Madam never left her seat. Not even for the flambé. She was most insistent.\"" },
    galley: { text: "In the galley sits Pip's cocoa tray with one cold, untouched cup. His order slip reads: \"Observatory, 10:15, for Prof. Tuttle. Nobody there. Brought it back.\"" },
    luggage: { text: "In the rack above the Professor's seat: a long velvet case with a claim tag for the Titan Transfer, where the train stops tomorrow. It's locked, and the lining bulges around something round and heavy." },
  },
  "venus-fog": {
    case: { text: "The Star of Venus is gone from its velvet case. The lights dimmed for the fog show at 11:40, and when they came up, the necklace had vanished. On the table: one wet orchid petal. Wedged under the case: a torn scrap of paper, the LEFT edge of a note, with the digit 4 on it." },
    bandstand: { text: "Maestro Lune's sheet music is still on the stands. His orchestra played straight through the fog show, and the resort radio broadcast it live across Venus: every song from 11 until 1, with his baton tapping between numbers. He never left the stage." },
    keys: { text: "The starlet's suite key was borrowed and quietly put back. Only staff can reach behind this desk, and the night clerk remembers \"one of the uniforms\" leaning over it around 11:30. Tucked behind the board: a scrap of paper torn on BOTH sides, with the digit 1." },
    "fog-machine": { text: "Dr. Fenwick's fog log shows one gentle fog show, set for midnight. But last night someone moved it to 11:40, made it extra thick, and signed the change \"Dock Control.\" Dr. Fenwick was at the botanists' banquet in the Sun Room until 1 AM, with forty witnesses." },
    orchids: { text: "A stem is freshly snapped: the petal on the jewel table came from here. Stuck to the damp soil: a scrap of paper, the RIGHT edge of a note, with the digit 8. Wet footprints lead toward the gondola dock." },
    locker: { text: "The padlock clicks open. Inside: a fog-grey cape, a black velvet domino mask, the Star of Venus itself, and a gondola pilot's logbook. Last night's entry reads: \"Fog show moved to 11:40. Quick trip. Back on shift by midnight. - T.V.\"", code: "418", needs: ["case", "keys", "orchids"] },
  },
  "neptune-deep": {
    berth: { text: "The Tomorrow's berth is empty, the water still rocking against her gold nameplate. Her mooring lines weren't cut: they were untied and coiled, neat as a bow, by someone who knew exactly what they were doing. Snagged on a cleat is one shimmering green sequin, shaped like a fish scale." },
    chamber: { text: "The dock doctor's stamp on the decompression chamber log reads \"R. Mackerel, sealed in 11:00 PM, out 7:00 AM.\" Rusty Mackerel presses his whiskers to the porthole. \"Wasn't me, pal! But I'll tell you for free: a sub as tall as the Tomorrow can't hide in the shallows. She's down in the Deep, the dark water on the harbor chart.\"" },
    chart: {
      text: "The diving bell sinks through the dark to square C3, and its lamp catches a gleam of gold: the Tomorrow, parked in the Deep just beyond the Beacon's light. Every chart drawer aboard has been pulled out and rifled. On the captain's chair lies a lady's diving mask trimmed with green sequins, and across the periscope, in lipstick: \"Map's not in the drawers. Back tomorrow night. - C.F.\"",
      code: "C3",
      needs: ["chamber", "sonar", "beacon"],
    },
    sonar: { text: "Old Ping, the sonar robot, prints last night's tape: \"2:12 AM: large contact leaves the Sterling Pen, running silent. 2:31 AM: contact stops due east of the Coral Arch, on the very same row of the harbor chart. No further echoes.\"" },
    beacon: { text: "You ring the Beacon keeper on the brass call box. \"Busy night! The Neptune Belle's moonlight tour circled my light from midnight to three, Captain Brine at the wheel and twenty passengers waving at my window. But nothing else came into my light all night. Whoever you're after kept to the dark.\"" },
    "stage-door": { text: "The Aquacade's stage door log: \"C. Finn out 1:55 AM, midnight swim.\" No time back in. Inside her dressing room a green sequined mermaid tail hangs dripping seawater, a patch of scales missing. On the vanity sits a dog-eared copy of \"Where Did Aurora Sterling Hide Her Fortune?\"" },
  },
  "red-sands": {
    pad: { text: "Where a Rain-Maker stood last night there's only bare concrete. The four bolts were undone neatly with a proper wrench, not ripped out. Narrow paired wheel tracks lead to the dome's freight door: a monorail freight dolly." },
    sprinkles: { text: "Sprinkles plays back his memory tape: \"The Rain-Makers always go missing on a Friday night, sir, just before the 2:10 freight monorail leaves for Phobos.\" Then he pops open his chest drawer and hands you something from the lost-and-found: a brass decoder ring." },
    lab: { text: "Professor Venn has been asking Sterling Atomic to scrap the old Rain-Makers for her new design, which looks bad. But the lab's door log shows she badged in at 8 PM last Friday and didn't leave until sunrise, and the night camera shows her at her bench the whole time." },
    skiff: { text: "Dusty Dunmore's racing skiff is caked in dust and its engine is stone cold. On the seat: a race ticket for the Olympus Mons Rally, last Friday from 9 PM to dawn. He finished second. Besides, a skiff this size couldn't haul a Rain-Maker." },
    crates: { text: "The crates say CANNED SUNSHINE, but one is far too heavy, and a chrome fin pokes through the slats. The shipping label: \"To Phobos Station. Checked and sealed by the freight clerk on duty.\"" },
    telegram: { text: "TEN MORE RAIN-MAKERS READY FRIDAY. CRATE THEM AS CANNED SUNSHINE. PHOBOS BUYER PAYS DOUBLE. SIGNED, Q.", key: 2 },
  },
};

type ClueSecret = { text: string; key?: number; code?: string; needs?: string[] };

// Replays change the puzzles. Run 0 is the case as first played (and as voiced); each
// replay moves on to the next variant, so the answer is never the one you remember.
// A variant only overrides text or codes; which clues reveal the answer stays the same.
function venusScraps(left: number, middle: number, right: number): Record<string, Partial<ClueSecret>> {
  const v = CLUES["venus-fog"];
  return {
    case: { text: v.case.text.replace("the digit 4", `the digit ${left}`) },
    keys: { text: v.keys.text.replace("the digit 1", `the digit ${middle}`) },
    orchids: { text: v.orchids.text.replace("the digit 8", `the digit ${right}`) },
    locker: { code: `${left}${middle}${right}` },
  };
}

// On the Beacon's own row, B4 and C4 are deep and dark (D4 is lit); "just past the edge
// of the light" is C4. The keeper's word that nothing entered the light rules out D4.
const NEPTUNE_BEACON_ROW: Record<string, Partial<ClueSecret>> = {
  sonar: { text: CLUES["neptune-deep"].sonar.text.replace("contact stops due east of the Coral Arch, on the very same row of the harbor chart.", "contact stops on the Beacon's own row of the harbor chart, west of the Beacon, in the first dark square past the edge of its light.") },
  chart: { text: CLUES["neptune-deep"].chart.text.replace("square C3", "square C4"), code: "C4" },
};

// C1 is the only deep square on the Aquadome's row (the Beacon's light never reaches row 1).
const NEPTUNE_DOME: Record<string, Partial<ClueSecret>> = {
  sonar: { text: CLUES["neptune-deep"].sonar.text.replace("due east of the Coral Arch", "due west of the Aquadome") },
  chart: {
    text: CLUES["neptune-deep"].chart.text
      .replace("square C3", "square C1")
      .replace("parked in the Deep just beyond the Beacon's light", "parked in the Deep in the shadow of the Aquadome"),
    code: "C1",
  },
};

// Luna, re-dealt: Dr. Gearhart takes the crystal and tries to frame Cookie. Every clue
// that pointed at Cookie still points at him at first glance; read closely, each one
// is planted, and the real tells (the wiped tape, the robot oil) lead to the inventor.
const LUNA_GEARHART: Record<string, Partial<ClueSecret>> = {
  dome: { text: "The base panel was unscrewed and put back perfectly square, every screw turned to the same snug quarter-inch. A bead of blue robot lubricant sits on one screw head. A trail of glitter runs toward the exit, too neat, like it was poured from a cup." },
  robot: { text: "You rewind RB-9's memory tape. It is blank from 6:02 PM to 6:00 AM: twelve hours wiped with a maintenance key. RB-9's maintenance key never leaves its inventor's watch chain." },
  mixer: { text: "The Moon Malt mixer is clogged with glitter, but not moon dust: it's the cheap souvenir sparkle the Expo gift shop sells by the scoop. Real moon dust is grey. Somebody wanted this mixer to look guilty." },
  servo: { text: "Servo's eyes flicker. 'Cookie worked until close, sir, and took his lunchbox home, same as always. At 11:48 PM a gentleman in a lab coat bought a coffee to go and asked whether the Expo's service door still sticks.'" },
  jukebox: { text: "Tucked behind the jukebox: a paper diner cap with 'COOKIE' stitched on the band. It's brand new, still creased from the packet, and the stitching is machine-perfect. Cookie's caps are grease-stained and lettered by hand." },
};

export const VARIANTS: Record<string, Record<string, Partial<ClueSecret>>[]> = {
  "heart-of-luna": [{}, LUNA_GEARHART],
  // One variant each: a replay deals the villain's cards afresh, but the case reads the same.
  "red-sands": [{}],
  "saturn-orrery": [{}],
  "venus-fog": [{}, venusScraps(7, 3, 5), venusScraps(2, 9, 6)],
  "neptune-deep": [{}, NEPTUNE_BEACON_ROW, NEPTUNE_DOME],
};

export function variantIndex(bountyId: string, run: number): number {
  const variants = VARIANTS[bountyId];
  return variants ? run % variants.length : 0;
}

// A clue's secret for this run of the case.
export function secretFor(bountyId: string, clueId: string, run = 0): ClueSecret | undefined {
  const base = CLUES[bountyId]?.[clueId];
  if (!base) return undefined;
  const over = VARIANTS[bountyId]?.[variantIndex(bountyId, run)]?.[clueId];
  return over ? { ...base, ...over } : base;
}

// Some replays change who did it. The culprit's solution and testimony for that run
// replace the case's own, at the same variant index as the clue words.
export const SOLUTION_VARIANTS: Record<string, (Solution | undefined)[]> = {
  "heart-of-luna": [undefined, {
    suspect: "gearhart",
    // The wiped tape (only the inventor holds the key), the robot oil on the screws,
    // Servo's man in the lab coat, and his own caught lie.
    proof: ["robot", "dome", "servo", "breakthrough-1"],
    // The frame only falls apart once his own story does.
    beforeAccusation: ["breakthrough-1"],
    outro: "The Heart of Luna is back under the dome, RB-9 has a fresh memory tape, and Dr. Gearhart is redesigning the Lunar lock-up's door from the inside. Cookie got a new cap out of it, and a free Rocket Burger from the Committee.",
    showdown: {
      opponent: "Dr. Otto Gearhart",
      // No pose art for this variant yet: the duel shows his wanted poster instead.
      image: "./game/suspect-gearhart.webp",
      framed: true,
      taunt: "Gearhart raises a soldering-iron ray gun, goggles down. \"They gave a rock a dome and my butler a corner, hunter. I gave the rock a purpose!\"",
    },
  }],
};

type Testimony = Record<string, Record<string, { text: string; caughtBy?: string[]; breakthrough?: { id: string; text: string } }>>;

export const TESTIMONY_VARIANTS: Record<string, (Testimony | undefined)[]> = {
  "heart-of-luna": [undefined, {
    gearhart: {
      night: {
        text: "I locked the Expo at six sharp and went home to my workshop, where a man can think. RB-9 kept the doors. RB-9 always keeps the doors.",
        caughtBy: ["robot", "servo"],
        breakthrough: { id: "breakthrough-1", text: "Gearhart polishes his goggles far longer than goggles need. \"Fine. I came back at midnight to run diagnostics on RB-9. A routine wipe of his tape. Routine!\" RB-9's tape had never been wiped before, and the Heart of Luna went missing during those twelve blank hours." },
      },
      robot: { text: "RB-9 remembers every face and every word, which is more than the Expo Committee can say. They gave my butler a corner. They gave a rock a dome." },
      dome: { text: "Whoever opened it knew what they were doing, I'll grant them that. Square as a ruler. Not like the Committee's work." },
    },
    vela: {
      night: { text: "On the line to Mars, darling, from a quarter past ten until the small hours. My sister. The light delay makes every argument twice as long." },
      crystal: { text: "Pretty, but it doesn't ring. Though I'll tell you who sulked at it all week: that inventor. Stood at the dome every afternoon, muttering about 'wasted wattage.'" },
    },
    cookie: {
      night: { text: "Worked my whole shift, start to close, flipping Rocket Burgers. Ask Servo. Ask anybody. I walked home at midnight with my lunchbox and my feet hurting." },
      lunchbox: { text: "Meatloaf. Same as every night. You want to look? Go on, look. It's meatloaf." },
      glitter: { text: "That's gift-shop glitter! Somebody dumped a scoop of it in my mixer. You know what that does to a milkshake? It ruins it, that's what." },
    },
  }],
};

export function solutionFor(bountyId: string, run = 0): Solution | undefined {
  return SOLUTION_VARIANTS[bountyId]?.[variantIndex(bountyId, run)] ?? BOUNTY_SOLUTIONS[bountyId];
}

export function testimonyFor(bountyId: string, run = 0): Testimony | undefined {
  return TESTIMONY_VARIANTS[bountyId]?.[variantIndex(bountyId, run)] ?? TESTIMONY[bountyId];
}

// This run has a different culprit, so the recorded taunt, ending and testimony don't fit.
export function culpritChanged(bountyId: string, run: number): boolean {
  return SOLUTION_VARIANTS[bountyId]?.[variantIndex(bountyId, run)] !== undefined;
}

// A recording speaks run 0's words. A clue whose words change in this run stays silent.
export function voicedInRun(bountyId: string, clueId: string, run: number): boolean {
  return VARIANTS[bountyId]?.[variantIndex(bountyId, run)]?.[clueId]?.text === undefined;
}

// What suspects say when questioned. A statement with `caughtBy` is a lie: presenting
// one of those found clues is a breakthrough (recorded like a clue, with its own text).
export const TESTIMONY: Record<string, Testimony> = {
  "heart-of-luna": {
    gearhart: {
      night: { text: "I locked the Expo at six sharp and went home to my workshop, where a man can think. RB-9 kept the doors. RB-9 always keeps the doors." },
      robot: { text: "RB-9 remembers every face and every word, which is more than the Expo Committee can say. They gave my butler a corner. They gave a rock a dome." },
      dome: { text: "The base panel comes off with an ordinary screwdriver. I told the Committee so in writing. Twice. Anyone with sticky fingers and ten minutes could have done it." },
    },
    vela: {
      night: { text: "On the line to Mars, darling, from a quarter past ten until the small hours. My sister. The light delay makes every argument twice as long." },
      crystal: { text: "Pretty, but it doesn't ring. Give me a videophone any day. Now, a little bird in a paper hat told me he was retiring somewhere shiny. Funny, isn't it?" },
    },
    cookie: {
      night: {
        text: "Worked my whole shift, start to close, flipping Rocket Burgers. Ask anybody. I never set foot outside the diner.",
        caughtBy: ["servo", "robot"],
        breakthrough: { id: "breakthrough-1", text: "Cookie wipes his hands on his apron, slowly. \"Okay, so I clocked out a little early. I had a delivery. A late milkshake, over to the Expo, for the night guard.\" The Expo has no night guard. RB-9 is the night guard." },
      },
      lunchbox: { text: "Meatloaf. Heavy meatloaf. My mother's recipe. You want a bite? No? Then quit looking at my lunchbox." },
      glitter: { text: "Moon dust? In my mixer? Must've blown in off the Expo floor. It gets everywhere. It's the Moon." },
    },
  },
  "red-sands": {
    dusty: {
      night: { text: "Racing! The Olympus Mons Rally, nine to dawn. I came second, which still stings. Check the results board if you don't believe me." },
      water: { text: "Those domes drink half of Mars's water and give nothing back to the rest of us. But stealing a Rain-Maker? I couldn't tow one with my skiff. I tried. As a joke." },
    },
    venn: {
      night: { text: "At my bench, all night, like every Friday. The night camera has a better view of my work than the Board of Directors ever will." },
      "rain-makers": { text: "They're thirty years old and they leak. I want them scrapped and replaced with my design. A stolen tower just gets replaced with another old one. Theft doesn't help me at all." },
    },
    quill: {
      night: {
        text: "Nothing ships Fridays, sir. The depot shuts at six and nothing moves until Monday morning. Quiet as a tomb.",
        caughtBy: ["sprinkles", "crates"],
        breakthrough: { id: "breakthrough-1", text: "Quill's stamp hand freezes over his clipboard. \"The 2:10 to Phobos. Right. That one. I may have stayed late to see it off. Somebody has to sign the manifests.\" He looks at the crate of Canned Sunshine and doesn't look away fast enough." },
      },
      crates: { text: "Every crate I seal is checked twice and stamped once. That's the system. The system is never wrong." },
      rounds: { text: "A man can't buy his friends a root beer? I came into a little money. An aunt. On Phobos. She was very old." },
    },
  },
  "venus-fog": {
    lune: {
      night: { text: "On my bandstand, darling, from eleven until one, live on the radio for all of Venus. A conductor does not leave mid-number. The orchestra would fall apart." },
      star: { text: "I saw it sparkle from the stage just before the fog rolled in. Then the lights dimmed, and when they came up, nothing. My trumpets played a very sad note." },
    },
    fenwick: {
      night: { text: "The botanists' banquet in the Sun Room, until one. Forty witnesses and an extremely dry soufflé." },
      fog: { text: "Not me. My show runs at midnight, gentle, for the orchids. And I sign my changes \"Dr. F.\", always. \"Dock Control\" is what the gondola pilots call their radio shack." },
    },
    vance: {
      night: {
        text: "Down at the gondola dock, sweetheart, the whole fog show. Quiet as a church. Nobody came down from the terrace and nobody went up. I'd have seen them.",
        caughtBy: ["orchids"],
        breakthrough: { id: "breakthrough-1", text: "The famous grin slips, just for a second. \"All right, somebody came down from the terrace in the fog. Me. Every pilot sneaks up for the fog show, it's the best view on Venus. I was back at the dock before the lights came up.\" His boots are still damp." },
      },
      dock: { text: "Dock Control? That's just the radio shack at the gondola dock. Any pilot could walk in. Any guest, too, if they wanted to badly enough." },
    },
  },
  "neptune-deep": {
    brine: {
      night: {
        text: "Tour? Cancelled, too rough. I was tucked in my bunk by eleven, snoring like a whale. Didn't see a thing all night.",
        caughtBy: ["beacon"],
        breakthrough: { id: "breakthrough-2", text: "Brine scowls into his beard. \"Fine. I ran the moonlight tour. Off the books, cash only, twenty passengers who'd rather not be in your notebook. The harbor master needn't hear about it. But I never left the Beacon's light all night. Ask the keeper.\"" },
      },
      berth: { text: "That gold-plated bathtub hogs the best berth in the Pen. Sure, I wanted it. But I'd never take her. You can't sell a sub that famous, and you can't hide one that shiny." },
      deep: { text: "That echo at 2:31? Not the Belle. My girl is lit up like a Christmas tree; the Beacon keeper would've seen her leave. Whoever went into the Deep went dark." },
    },
    rusty: {
      night: { text: "Sealed in that tin can of a decompression chamber, eleven to seven, doc's orders. Ask the stamp. Ask my aching knees." },
      gold: { text: "Finders keepers, sure, that's the law of the sea. But you've got to find it first, and I was busy finding my knees." },
    },
    coralie: {
      night: {
        text: "Asleep in my dressing room by midnight, darling. A mermaid needs her beauty rest. I didn't leave the Aquacade all night.",
        caughtBy: ["stage-door"],
        breakthrough: { id: "breakthrough-1", text: "Coralie's stage smile doesn't move, but her fingers tighten on her flowered swim cap. \"Fine. A midnight swim. I swim when I can't sleep. That isn't a crime on Neptune, is it?\" She doesn't say where she swam to, or when she came back." },
      },
      sequin: { text: "Sequins? Half the Aquacade sheds them. You'll find them in the soup. You'll find them in the Beacon keeper's beard." },
      book: { text: "Every girl on Neptune has read that book. Aurora's fortune is the only story anybody tells down here. It doesn't mean anything." },
    },
  },
  "saturn-orrery": {
    ashgrove: {
      night: { text: "I dined, darling. Seven courses, each more divine than the last. I didn't leave the dining car from nine until nearly midnight." },
      orrery: { text: "An exquisite machine. I'd have bought it years ago if Aurora Sterling had ever sold anything to anyone." },
      money: {
        text: "My fortune? Perfectly intact, thank you. I've never set foot in a pawn shop in my life.",
        caughtBy: ["guestbook"],
        breakthrough: { id: "breakthrough-1", text: "Lady Ashgrove lowers her lorgnette. \"Fine. I pawned my grandmother's carriage clock on Titan. I'm broke, darling, and I travel first class on credit. But steal from Aurora's orrery? I'd sooner ride in coach. Ask the waiter robot. I never left my table.\"" },
      },
    },
    pip: {
      night: { text: "Run off my feet, sir! Cocoa to the observatory at a quarter past ten, but nobody was there, so I brought it back to the galley." },
      tuttle: { text: "The Professor? Kind old gent. Said he'd be at the telescope all night, watching the ring storm. Funny thing, though: the dome was shut when I went up." },
      chime: { text: "It chimes every hour, sir, regular as anything. I set my watch by it. Only last night it never chimed at eleven." },
    },
    tuttle: {
      night: {
        text: "I was at the telescope from nine until well past midnight, observing the ring storm. I never left the observatory. Not once.",
        caughtBy: ["telescope", "galley", "guestbook"],
        breakthrough: { id: "breakthrough-2", text: "Professor Tuttle's pipe goes out. \"The dome was shut, yes. I... stepped out. To the baggage car, only for a moment. For some air.\" He won't meet your eye, and his hand goes to the brass key on its ribbon." },
      },
      "the-key": { text: "Only I carry the orrery's key. Thirty years, and it's never once left this ribbon." },
      case: { text: "My lecture slides, for a talk on Titan. Nothing that would interest a bounty hunter." },
    },
  },
};

// The Standoff: the culprit's cards in the duel between the accusation and the draw.
// An Alibi falls to one of its `brokenBy` clues (or to any of the culprit's own caught
// lies); Bluster needs a basic card, a caught lie or a Bluff. A two-part alibi
// (`andBrokenBy`) makes two claims: one clue from each list, in either order, breaks it.
// Server-only: which clue breaks which alibi is an answer, and the cards name the culprit.
// A card reaches the browser only when it is face up.
export type VillainCard =
  | { kind: "alibi"; text: string; brokenBy: readonly string[]; andBrokenBy?: readonly string[] }
  | { kind: "bluster"; text: string };

// Each case's own trick at the table, taken from its puzzle:
// - coded: the culprit's lines are in a cipher; the decoder ring reads them (Mars).
// - fog: while the fog is over the table, cards the hunter draws land face down (Venus).
// - hidden: one of the culprit's cards is played face down (Neptune).
// Saturn's two-part alibis are in its cards. The Moon has no trick: its variety is the pool.
export type StandoffTwist = "coded" | "fog" | "hidden";
export const STANDOFF_TWISTS: Record<string, StandoffTwist> = {
  "red-sands": "coded",
  "venus-fog": "fog",
  "neptune-deep": "hidden",
};

// One pool per variant, at the same index as the clue words and the culprit. Each Standoff
// deals three Alibis and two Bluster from it, so a replay meets different lines.
//
// Writing an Alibi: it states one or two facts that can be checked, and `brokenBy` lists
// every clue of that variant whose own words say otherwise. No clue that says otherwise may be left
// out, or a hunter is punished for a right answer. A clue that only points at the culprit,
// without speaking to the fact the line claims, does not break it. Keep each line true to
// what the culprit has already said when questioned (and, where the lie must be caught
// before naming them, to what they then admitted). Recheck every Alibi against every clue
// of its variant whenever either is reworded. A coded case's lines are in capitals, with
// no apostrophes, because the cipher only turns the letters A to Z.
const LUNA_COOKIE: readonly VillainCard[] = [
  // The claim: nothing links the diner's kitchen and the dome. Malt syrup is on the
  // dome's screws, moon dust is in his mixer and on his cap, and a man in a diner cap,
  // smelling of fry oil, was let into the Expo. (Servo speaks to his hours, not to the dome.)
  { kind: "alibi", text: "\"There's not one thing tying my kitchen to that dome, hunter. Not one.\"", brokenBy: ["dome", "mixer", "jukebox", "robot"] },
  { kind: "bluster", text: "\"You want to accuse a working man on an empty stomach? Sit down. Have a burger. Think it over.\"" },
  // The claim: his cap is where it always is. It was behind the jukebox, and one like
  // it was on the Expo's late visitor.
  { kind: "alibi", text: "\"My cap's on its hook in the kitchen, where it hangs every night. I haven't lost a cap in twenty years.\"", brokenBy: ["jukebox", "robot"] },
  { kind: "bluster", text: "\"Twenty years I've fed this colony, hunter. Who are they going to believe? Me, or a drifter in a fishbowl?\"" },
  // The claim: he worked today. Servo says he never came in.
  { kind: "alibi", text: "\"I was at my grill today, same as every day. Does that sound like a guilty man to you?\"", brokenBy: ["servo"] },
  // The claim: he never leaves early, and Servo would say so. Servo says he clocked out early.
  { kind: "alibi", text: "\"Twenty years, and I have never once clocked out early. Ask Servo. Not once.\"", brokenBy: ["servo"] },
  { kind: "bluster", text: "\"I've flipped burgers for mayors and moon miners alike. A drifter with a notebook doesn't scare me.\"" },
  // The claim: his malt syrup never leaves the diner. It is on the dome's screws.
  { kind: "alibi", text: "\"My malt syrup stays locked in my kitchen. Not one drop of it has ever left this diner.\"", brokenBy: ["dome"] },
  { kind: "bluster", text: "\"Go on, write it in your little book. I'll still be making malts long after you've caught the last rocket home.\"" },
];

// Gearhart did it and framed Cookie. By now he has admitted wiping RB-9's tape
// ("routine"), so his cards shrink that admission and point at the cook.
const LUNA_GEARHART_CARDS: readonly VillainCard[] = [
  // The claim: he wiped ten minutes. The tape is blank for twelve hours.
  { kind: "alibi", text: "\"So I wiped a little tape. Ten minutes of an empty hall, a test loop. Hardly a crime, hunter.\"", brokenBy: ["robot"] },
  { kind: "bluster", text: "\"Thirty years of patents, hunter, and you come at me with a notebook? Put it away before you embarrass yourself.\"" },
  // The claims: the cap is the cook's, and the glitter is moon dust. The cap is new and
  // machine-stitched; the glitter is gift-shop sparkle.
  { kind: "alibi", text: "\"That is the cook's own cap behind the jukebox, and that is moon dust in his mixer. Explain those away.\"", brokenBy: ["jukebox", "mixer"] },
  { kind: "bluster", text: "\"They gave a rock a dome and my butler a corner. You would understand, if you had ever built anything.\"" },
  // The claims: he used the front door, and he kept away from the dome. He asked Servo
  // about the service door; his robot oil is on the dome's screws.
  { kind: "alibi", text: "\"I came in by the front door with my own key, saw to my butler, and left. I never went near that dome.\"", brokenBy: ["servo", "dome"] },
  // The claim: he never goes into the diner. Servo sold him a coffee there at 11:48.
  { kind: "alibi", text: "\"I haven't set foot in that greasy diner in years. The coffee alone would kill a man.\"", brokenBy: ["servo"] },
  { kind: "bluster", text: "\"I designed half the machines in this Expo, hunter. Including the sign that told you where the exit is.\"" },
  // The claim: the cap has lain there for weeks. It is brand new, still creased from the packet.
  { kind: "alibi", text: "\"That cap has been lying behind the jukebox for weeks. Ask anyone who eats there.\"", brokenBy: ["jukebox"] },
  { kind: "bluster", text: "\"Do you know what RB-9 cost? More than you will earn in a lifetime of chasing cooks.\"" },
];

// Quill did it. He has admitted staying late to see off the 2:10 to Phobos. He answers
// in coded telegrams, in capitals.
const MARS_QUILL: readonly VillainCard[] = [
  // The claim: every crate holds Canned Sunshine. One holds a Rain-Maker, and the
  // telegram says to crate them as Canned Sunshine.
  { kind: "alibi", text: "EVERY CRATE ON THAT PLATFORM HOLDS CANNED SUNSHINE STOP CHECKED TWICE STAMPED ONCE STOP", brokenBy: ["crates", "telegram"] },
  { kind: "bluster", text: "FORMS IN TRIPLICATE HUNTER STOP YOU HAVE NOT FILED A SINGLE ONE STOP" },
  // The claim: nobody here writes in code. The telegram is in code (and he says so in code).
  { kind: "alibi", text: "NOBODY ON MARS WRITES IN CODE STOP WHAT WOULD BE THE POINT STOP", brokenBy: ["telegram"] },
  { kind: "bluster", text: "THE SYSTEM IS NEVER WRONG STOP THEREFORE I AM NEVER WRONG STOP" },
  // The claim: a Rain-Maker cannot be moved without a crane. Its bolts were undone with a
  // wrench and a freight dolly wheeled it off.
  { kind: "alibi", text: "A RAIN MAKER IS BOLTED DOWN TIGHT STOP NO CLERK COULD SHIFT ONE WITHOUT A CRANE STOP", brokenBy: ["pad"] },
  // The claim: his money came from an aunt, and no buyer paid him. The telegram he signed
  // promises a Phobos buyer paying double.
  { kind: "alibi", text: "MY AUNT ON PHOBOS LEFT ME THAT MONEY STOP NO BUYER EVER PAID ME A CENT STOP", brokenBy: ["telegram"] },
  { kind: "bluster", text: "NINE THOUSAND MANIFESTS STAMPED STOP YOURS WILL BE NINE THOUSAND AND ONE STOP" },
  // The claim: the dome's freight door stays shut all weekend. Dolly tracks run from the
  // empty pad to that door.
  { kind: "alibi", text: "THE DOME FREIGHT DOOR STAYS SEALED FROM FRIDAY SIX TO MONDAY STOP NOTHING ROLLS THROUGH IT STOP", brokenBy: ["pad"] },
  { kind: "bluster", text: "ROOT BEER IS ON ME HUNTER STOP UNLESS YOU KEEP ASKING QUESTIONS STOP" },
];

// Vance did it. He has admitted slipping up to the terrace in the fog and coming back.
// The same cards fit all three of the case's variants: none of them names a digit.
const VENUS_VANCE: readonly VillainCard[] = [
  // The claim: he never touched the fog schedule. His own logbook says he moved it.
  { kind: "alibi", text: "\"I never laid a finger on that fog schedule, sweetheart. Not my department.\"", brokenBy: ["locker"] },
  { kind: "bluster", text: "\"Folks who ask too many questions miss the last gondola down, hunter. Just a friendly word.\"" },
  // The claim: nobody in uniform went near the front desk. The night clerk saw one of the
  // uniforms leaning over it at 11:30.
  { kind: "alibi", text: "\"Nobody in a uniform went near that front desk last night. I'd have heard about it.\"", brokenBy: ["keys"] },
  { kind: "bluster", text: "\"Smile for the society pages, sweetheart. This is the closest you'll ever get to a famous man.\"" },
  // The claim: the fog show ran at midnight. It was moved to 11:40: the fog log, the
  // dimmed lights at 11:40, and his own logbook all say so.
  { kind: "alibi", text: "\"That fog show ran at midnight, same as every night. Ask the good doctor.\"", brokenBy: ["fog-machine", "case", "locker"] },
  // The claim: "Dock Control" only signs for the dock's machines. It signed the change to
  // the resort's fog show.
  { kind: "alibi", text: "\"Dock Control signs for the dock's machines, sweetheart. The resort's fog is somebody else's business.\"", brokenBy: ["fog-machine"] },
  { kind: "bluster", text: "\"I've flown through a thousand fogs, hunter. You're just the first one that talks back.\"" },
  // The claim: he came back down empty-handed. The Star was in his locker, with his logbook.
  { kind: "alibi", text: "\"Up for the view and straight back down, sweetheart. Empty-handed both ways.\"", brokenBy: ["locker"] },
  { kind: "bluster", text: "\"I've got a gondola leaving in five minutes, and you're standing on my dock.\"" },
];

// Tuttle did it. He has admitted the dome was shut and that he stepped out to the baggage
// car "for some air". Most of his alibis make two claims, and each must be broken.
const SATURN_TUTTLE: readonly VillainCard[] = [
  // Two claims: the case was forced, and nothing from it is in his luggage. It was opened
  // cleanly with its own key; his case bulges around something round and heavy.
  { kind: "alibi", text: "\"Some brute forced the orrery's case, hunter, and nothing from it is anywhere near my luggage.\"", brokenBy: ["orrery"], andBrokenBy: ["luggage"] },
  { kind: "bluster", text: "\"I have lectured on Saturn's rings at four universities. You could not find Saturn with a map and a lantern.\"" },
  // Two claims: Lady Ashgrove was at the orrery at ten, and he was back under his dome by a
  // quarter past. She never left her table; at a quarter past ten nobody was there.
  { kind: "alibi", text: "\"I saw Lady Ashgrove at the orrery at ten o'clock, and I was back under my dome by a quarter past.\"", brokenBy: ["table"], andBrokenBy: ["galley", "guestbook"] },
  { kind: "bluster", text: "\"Thirty years I have tended Aurora's machines, hunter. Thirty years. And this is my thanks.\"" },
  // Two claims: nobody came up to the observatory, and the case was pried open. Lady
  // Ashgrove signed its guestbook at 8:30 and Pip brought cocoa at 10:15; the case was
  // opened with its own key.
  { kind: "alibi", text: "\"Not a soul came up to my observatory all evening, and that orrery was pried open while we all slept.\"", brokenBy: ["galley", "guestbook"], andBrokenBy: ["orrery"] },
  // One claim: his case is light. It bulges around something round and heavy.
  { kind: "alibi", text: "\"My velvet case holds a few lecture slides. It's light as a feather. Lift it yourself.\"", brokenBy: ["luggage"] },
  { kind: "bluster", text: "\"You'd accuse a professor on the word of a porter and a pawn ticket? Remarkable.\"" },
  { kind: "bluster", text: "\"Do mind the orrery's glass on your way out. Some of us respect fine instruments.\"" },
];

// Coralie did it. She has admitted a midnight swim, without saying where. The same cards
// fit all three variants: none of them names the square or the sonar's bearing.
const NEPTUNE_CORALIE: readonly VillainCard[] = [
  // The claim: she has never been aboard. Her sequinned mask and "C.F." are on board.
  { kind: "alibi", text: "\"I've never set foot aboard the Tomorrow, darling. I've never even seen her up close.\"", brokenBy: ["chart"] },
  { kind: "bluster", text: "\"I hold my breath for four minutes, twice nightly. I can certainly outlast you, darling.\"" },
  // The claim: her tail has hung dry since the evening show. It is dripping seawater.
  { kind: "alibi", text: "\"My tail has hung bone dry in my dressing room since the evening show.\"", brokenBy: ["stage-door"] },
  { kind: "bluster", text: "\"You're dripping on my costume, hunter. Do you know what sequins cost on Neptune?\"" },
  // The claim: she cares nothing for Aurora's fortune. Her book is dog-eared, and her note
  // aboard the sub is about the map.
  { kind: "alibi", text: "\"Aurora's silly fortune? I haven't the faintest interest in it, darling.\"", brokenBy: ["stage-door", "chart"] },
  // The claim: the thief went past the Beacon. Nothing else came into its light all night.
  { kind: "alibi", text: "\"Whoever took that sub sailed right out past the Beacon, bold as brass. Ask the keeper.\"", brokenBy: ["beacon"] },
  { kind: "bluster", text: "\"Every mermaid in the Aquacade has a secret, darling. Mine is that you bore me.\"" },
  // The claim: the sub was gone before midnight. Sonar heard it leave the Pen at 2:12.
  { kind: "alibi", text: "\"That sub slipped her moorings before midnight, darling. Everyone at the Pen says so.\"", brokenBy: ["sonar"] },
  { kind: "bluster", text: "\"Smile, darling. The audience is watching, and you're losing.\"" },
];

export const STANDOFF_DECKS: Record<string, (readonly VillainCard[] | undefined)[]> = {
  // Variant 0: Cookie did it. Variant 1: Gearhart did it and framed Cookie.
  "heart-of-luna": [LUNA_COOKIE, LUNA_GEARHART_CARDS],
  "red-sands": [MARS_QUILL],
  // The culprit and his story are the same in every variant: only the note's digits change.
  "venus-fog": [VENUS_VANCE, VENUS_VANCE, VENUS_VANCE],
  "saturn-orrery": [SATURN_TUTTLE],
  // Only the chart square and the sonar's bearing change between variants.
  "neptune-deep": [NEPTUNE_CORALIE, NEPTUNE_CORALIE, NEPTUNE_CORALIE],
};

export function standoffDeckFor(bountyId: string, run = 0): readonly VillainCard[] | undefined {
  return STANDOFF_DECKS[bountyId]?.[variantIndex(bountyId, run)];
}

// --- Party cases (the mole bounty) -----------------------------------------------------
// Server-only, like every case's answers. Each deal is a version of the case with its own
// culprit: what each spot turns up, what each suspect says (the culprit lies about the
// night, and the listed clues catch it), and the mole's false clue. The false clue frames
// an innocent and is written to fit any spot; one real clue (`contradictedBy`) shows it is
// false. The mole can't plant it on that spot, nor on the spot that first catches the
// culprit's lie, so the case can always be solved.
export interface PartyDeal {
  culprit: string;
  clues: Record<string, string>;
  testimony: Record<string, Record<string, { text: string; caughtBy?: string[]; breakthrough?: string }>>;
  fake: { text: string; frames: string; contradictedBy: string };
  outro: string;
}

const GALA_VELA = {
  night: { text: "On the line to Mars, darling, from half past eleven until one. My sister. The light delay makes every argument twice as long." },
  call: { text: "I saw nothing, but I heard plenty. Something heavy rolled past my booth on squeaky wheels, right as the clock struck twelve." },
};
const GALA_BOOTH = "Booth 3's call log: Madame Vela Quasar, one call to Mars, 11:28 PM to 1:02 AM, without a break. The operator listened in, as operators do. \"Forty minutes on her sister's husband alone.\"";
const GALA_COATCHECK_EARLY = "The coat-check ledger: Lady Ashgrove's mink, checked at 8:02 PM and collected at 11:41 PM, twenty minutes before the purse went missing. The attendant saw her driver hand her into the car.";
const GALA_HATCH_BAND = "The cook at the service hatch had a clear view of the bandstand all night. \"Twelve numbers, no break, and the Maestro never put his baton down. Sweated through his tails by the waltz.\"";
const GALA_LUGGAGE_FUEL = "The luggage cart holds a racing helmet and a crate stencilled RACING FUEL, tagged for the morning shuttle to Mars. It sloshes when you tip it, and smells like a skiff's exhaust.";

export const PARTY_DEALS: Record<string, readonly PartyDeal[]> = {
  "gala-purse": [
    {
      culprit: "lune",
      clues: {
        bandstand: "The velvet stand is empty. Pressed into the velvet beside it: three small round dents, the feet of a drum stand that sat there during the last number. The band packed up at ten past twelve.",
        coatcheck: GALA_COATCHECK_EARLY,
        hatch: "The cook at the service hatch: \"At five to twelve the Maestro sent his drummer for a crate of ice, 'for the timpani.' I've worked forty galas. Timpani don't take ice.\"",
        booth: GALA_BOOTH,
        desk: "The 1 AM freighter manifest: one bass drum case, FRAGILE, DO NOT OPEN, consigned by F. Lune to the Venus resort. Weighed at the desk: twice what a bass drum weighs.",
        luggage: GALA_LUGGAGE_FUEL,
      },
      testimony: {
        vela: GALA_VELA,
        dusty: {
          night: { text: "At the Voyages desk, arguing about my fuel crate till they shut at half past eleven. Then I sat on that crate till midnight so nobody'd touch it." },
          crate: { text: "That's fuel for my skiff. Big race at dawn. Sniff it if you want. Smells like winning." },
        },
        lune: {
          night: {
            text: "The band played until half past twelve without a break, and I never left the podium. Ask any dancer.",
            caughtBy: ["desk", "bandstand"],
            breakthrough: "Lune straightens his cuffs. \"Very well. I stepped down for the encore. A maestro sees to his instruments himself.\" One of his instruments left on the 1 AM freighter, weighing as much as a strongbox full of credits.",
          },
          stand: { text: "A drum stand by the purse? My percussionist moves it about like furniture. Artists, hunter. Artists." },
        },
        ashgrove: {
          night: { text: "I left at a quarter to twelve. My driver can tell you. Galas are tedious after the second speech." },
          coat: { text: "Mink, darling, and vintage. I never let it out of my sight for long. Unlike some people's purses." },
        },
      },
      fake: {
        text: "Caught in a seam: a silver hairpin set with the initials V. A. in paste diamonds, and a fresh smear of strongbox polish on its tip.",
        frames: "ashgrove",
        contradictedBy: "coatcheck",
      },
      outro: "The purse came back from Venus in a bass drum case, and Maestro Lune is conducting the Lunar lock-up's choir.",
    },
    {
      culprit: "ashgrove",
      clues: {
        bandstand: "The velvet stand is empty. Caught on its clasp: a long, silky white hair. Mink, by the feel of it.",
        coatcheck: "The coat-check ledger: Lady Ashgrove's mink, checked at 8:02 PM and collected at 12:06 AM, five minutes after the purse went missing. The attendant: \"It hung heavier going out than coming in.\"",
        hatch: GALA_HATCH_BAND,
        booth: GALA_BOOTH,
        desk: "Sterling Voyages sold one first-class berth to Titan on the 1 AM liner, at 12:20 AM, paid in crisp Guild credits. Name on the booking: V. Ashgrove.",
        luggage: GALA_LUGGAGE_FUEL,
      },
      testimony: {
        vela: GALA_VELA,
        dusty: {
          night: { text: "At the Voyages desk, arguing about my fuel crate till they shut at half past eleven. Then I sat on that crate till midnight so nobody'd touch it." },
          crate: { text: "That's fuel for my skiff. Big race at dawn. Sniff it if you want. Smells like winning." },
        },
        lune: {
          night: { text: "Twelve numbers without a pause, and my baton never rested. The dancers will tell you. So will my shirt." },
          stand: { text: "Someone came close to the stand during the waltz. A lady in fur. I notice fur, hunter. It is very bad for the brass." },
        },
        ashgrove: {
          night: {
            text: "I left at a quarter to twelve. My driver can tell you. Galas are tedious after the second speech.",
            caughtBy: ["coatcheck", "desk"],
            breakthrough: "Lady Ashgrove's smile slips. \"I may have lingered. One does, for the raffle.\" There was no raffle. There was only the purse, and the mink that carried it out.",
          },
          coat: { text: "My mink is vintage, and heavy. All the best things are." },
        },
      },
      fake: {
        text: "A sheet of band music, folded small: on the back, a pencil map of the Expo hall with the velvet stand circled, and MIDNIGHT written in a conductor's flourish.",
        frames: "lune",
        contradictedBy: "hatch",
      },
      outro: "The Titan liner was turned around mid-orbit, the purse was in the mink's lining, and Lady Ashgrove's clocks are being auctioned for charity.",
    },
    {
      culprit: "dusty",
      clues: {
        bandstand: "The velvet stand is empty, and the floor around it is dusted with fine red grit. Mars sand. It crunches underfoot all the way to the side door.",
        coatcheck: GALA_COATCHECK_EARLY,
        hatch: GALA_HATCH_BAND,
        booth: GALA_BOOTH,
        desk: "The Voyages clerk shut the desk at 11:05 PM, not half past. \"Quietest close I've had. Nobody argued with me tonight, hunter. Nobody at all.\"",
        luggage: "The crate stencilled RACING FUEL on the luggage cart is far too light to hold fuel, and it rattles like a tin of coins. The tag: Morning shuttle, Ares Valley. KEEP UPRIGHT.",
      },
      testimony: {
        vela: GALA_VELA,
        dusty: {
          night: {
            text: "At the Voyages desk, arguing about my fuel crate till they shut at half past eleven. Then I sat on that crate till midnight so nobody'd touch it.",
            caughtBy: ["desk", "luggage"],
            breakthrough: "Dusty scuffs a boot. \"Okay, the desk was shut. I was out back with the crate. Somebody's got to load it.\" A crate of fuel doesn't rattle like a strongbox full of coins.",
          },
          crate: { text: "It's fuel. Premium. Light premium. New formula. Don't shake it." },
        },
        lune: {
          night: { text: "Twelve numbers without a pause, and my baton never rested. The dancers will tell you. So will my shirt." },
          stand: { text: "The stand? Someone tracked sand across my dance floor during the foxtrot. Red sand. Barbarians." },
        },
        ashgrove: {
          night: { text: "I left at a quarter to twelve. My driver can tell you. Galas are tedious after the second speech." },
          coat: { text: "Mink, darling, and vintage. I never let it out of my sight for long. Unlike some people's purses." },
        },
      },
      fake: {
        text: "A Quasar Videophone sales card, the corner torn off. On the back, in Madame Vela's purple ink: the strongbox's combination, and \"call me when it's done.\"",
        frames: "vela",
        contradictedBy: "booth",
      },
      outro: "The purse never made the Mars shuttle. Dusty is racing laps of the Lunar lock-up's exercise yard instead.",
    },
  ],
};

// The spots where the mole can't plant the false clue in this deal.
export function protectedSpots(deal: PartyDeal): string[] {
  const catches = deal.testimony[deal.culprit]?.night?.caughtBy ?? [];
  return [deal.fake.contradictedBy, ...catches.slice(0, 1)];
}
