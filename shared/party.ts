// The mole bounty: one case solved by a party of 3 to 5 hunters, taking turns. One of
// them is secretly the mole, working for the culprit. Only the case's public shape is
// here (places, spots, suspects, questions); what each spot turns up, what each suspect
// says, who did it and the mole's false clue are server-only (server/bounties.ts).
// Party cases are kept out of BOUNTIES: they never appear on the Wanted board, in the
// contract order or the solo routes, and they pay outside Act I's sums.

export interface PartySpot {
  id: string;
  label: string;
}

export interface PartyPlace {
  id: string;
  name: string;
  image: string;
  spots: PartySpot[];
}

export interface PartyTopic {
  id: string;
  label: string;
  // Only askable once the party has searched this spot
  after?: string;
}

export interface PartySuspect {
  id: string;
  name: string;
  title: string;
  portrait: string;
  topics: PartyTopic[];
}

export interface PartyCase {
  id: string;
  title: string;
  briefing: string;
  places: PartyPlace[];
  suspects: PartySuspect[];
}

export const GALA_PURSE: PartyCase = {
  id: "gala-purse",
  title: "The Gala Purse",
  briefing:
    "The Bounty Guild's anniversary gala, under the Solar Expo dome. At midnight the charity purse, a silver strongbox of Guild credits, vanished from its velvet stand by the bandstand. Four guests from your old cases were there, and one of them took it. One of you is working for them.",
  places: [
    {
      id: "hall",
      name: "The Expo hall",
      image: "./scenes/expo-scene.webp",
      spots: [
        { id: "bandstand", label: "The velvet stand" },
        { id: "coatcheck", label: "The coat check" },
      ],
    },
    {
      id: "cafe",
      name: "The Cosmo Cafe",
      image: "./scenes/diner-scene.webp",
      spots: [
        { id: "hatch", label: "The service hatch" },
        { id: "booth", label: "Videophone booth 3" },
      ],
    },
    {
      id: "voyages",
      name: "Sterling Voyages",
      image: "./scenes/voyages-scene.webp",
      spots: [
        { id: "desk", label: "The ticket desk" },
        { id: "luggage", label: "The luggage cart" },
      ],
    },
  ],
  suspects: [
    {
      id: "vela",
      name: "Madame Vela Quasar",
      title: "Videophone Saleswoman",
      portrait: "./game/suspect-vela.webp",
      topics: [
        { id: "night", label: "Where were you at midnight?" },
        { id: "call", label: "The call from booth 3", after: "booth" },
      ],
    },
    {
      id: "dusty",
      name: "\"Dusty\" Dunmore",
      title: "Sand-Skiff Racer",
      portrait: "./game/suspect-dusty.webp",
      topics: [
        { id: "night", label: "Where were you at midnight?" },
        { id: "crate", label: "The crate on the luggage cart", after: "luggage" },
      ],
    },
    {
      id: "lune",
      name: "Maestro Felix Lune",
      title: "Lounge Bandleader",
      portrait: "./game/suspect-lune.webp",
      topics: [
        { id: "night", label: "Where were you at midnight?" },
        { id: "stand", label: "The velvet stand", after: "bandstand" },
      ],
    },
    {
      id: "ashgrove",
      name: "Lady Vivienne Ashgrove",
      title: "Society Collector",
      portrait: "./game/suspect-ashgrove.webp",
      topics: [
        { id: "night", label: "Where were you at midnight?" },
        { id: "coat", label: "The mink at the coat check", after: "coatcheck" },
      ],
    },
  ],
};

export const PARTY_CASES: readonly PartyCase[] = [GALA_PURSE];
export const partyCaseById = (id: string) => PARTY_CASES.find((c) => c.id === id);
export const partySpots = (c: PartyCase) => c.places.flatMap((p) => p.spots);

export const PARTY_MIN_SEATS = 3;
export const PARTY_MAX_SEATS = 5;
// Each hunter takes this many turns before the vote (unless all agree to vote sooner)
export const PARTY_LAPS = 3;
// A turn left this long passes to the next hunter; votes not cast by then don't count
export const PARTY_TURN_MS = 12 * 60 * 60 * 1000;
export const PARTY_VOTE_MS = 24 * 60 * 60 * 1000;
// How often an open party page asks whether anything changed
export const PARTY_POLL_MS = 15_000;
// The case a hunter must have closed to join a party
export const PARTY_REQUIRES = "heart-of-luna";

// Small flat pay: everyone who sees a round through, more for the winning side, and a
// little more for honest hunters who name the mole. Paid at most this many rounds a day.
export const PARTY_PAY = { finish: 50, win: 150, unmask: 50, roundsPerDay: 3 } as const;

// Invite codes: "P-" and eight letters or digits that can't be mistaken for each other.
// Not a hunter code: it only lets a hunter ask to join.
export const PARTY_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const PARTY_CODE_PATTERN = /^P-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;

export type PartyStatus = "lobby" | "playing" | "voting" | "done";

export interface PartySeat {
  seat: number;
  name: string;
  host: boolean;
  // Asked to vote now rather than after every turn is taken
  ready: boolean;
  voted: boolean;
}

// One entry in the shared notebook. Every search looks the same, whoever made it.
export type PartyEntry =
  | { n: number; seat: number; kind: "search"; spot: string; text: string }
  | { n: number; seat: number; kind: "ask"; suspect: string; topic: string; text: string; cracked: boolean }
  | { n: number; seat: number; kind: "pass" };

export interface PartyOutcome {
  culprit: string;
  // Each seat's vote, shown once the votes are counted
  votes: { seat: number; suspect: string | null; mole: number | null }[];
  // The party's answer: the suspect named by more than half the votes, or null
  named: string | null;
  honestWin: boolean;
  moleSeat: number;
  unmasked: boolean;
  // Which entry was the false clue, if one was planted
  plantedEntry: number | null;
  outro: string;
  pay: { seat: number; amount: number; capped: boolean }[];
}

// What every hunter in a party sees: the same shape for the mole as for everyone else.
export interface PartyView {
  code: string;
  caseId: string;
  status: PartyStatus;
  version: number;
  seats: PartySeat[];
  // The asker's own seat, or null for someone who isn't in the party
  you: number | null;
  turnSeat: number | null;
  turnEndsAt: number | null;
  turnsTaken: number;
  turnsTotal: number;
  voteEndsAt: number | null;
  notebook: PartyEntry[];
  outcome: PartyOutcome | null;
}

// Only for the asker: their own role. The mole's is the same shape with `mole: true`,
// and names the suspect they're covering for; everyone else's `culprit` is null.
export interface PartyMe {
  seat: number;
  mole: boolean;
  // The mole's false clue is still to plant
  canPlant: boolean;
  culprit: string | null;
}

export interface PartySummary {
  code: string;
  status: PartyStatus;
  yourTurn: boolean;
  seats: number;
}
