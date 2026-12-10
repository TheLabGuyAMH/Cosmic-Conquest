import {
  STANDOFF_BASICS,
  STANDOFF_COMPOSURE,
  STANDOFF_NERVE,
  shiftLetters,
  type StandoffBasicId,
  type StandoffCardKind,
  type StandoffOutcome,
  type StandoffPlay,
  type StandoffView,
  type StandoffVillainCard,
  type StandoffVillainKind,
} from "../shared/game.js";
import { standoffDeckFor, type StandoffTwist, type VillainCard } from "./bounties.js";

// The Standoff's rules. Pure: no database, no hunter ids, and no randomness after the
// deal, so a saved state always plays out the same way. Server-only, because the state
// holds the villain's whole deck and which clue breaks each alibi.

// Where a Standoff runs: replays of any case with a villain's deck. A first play goes
// straight to the quick-draw.
export function standoffApplies(bountyId: string, run: number): boolean {
  return run >= 1 && Boolean(standoffDeckFor(bountyId, run)?.length);
}

export interface StandoffState {
  // The run of the case this was dealt for. One left over from an earlier run is re-dealt.
  run: number;
  // Cards the hunter has played. Saved beside the state so a double tap plays once.
  turn: number;
  nerve: number;
  composure: number;
  hand: string[];
  draw: string[];
  // Which of the hunter's cards are the culprit's caught lies, and which are other
  // people's (Bluffs). The rest are clues or basics.
  gotchas: string[];
  bluffs?: string[];
  // The villain's dealt cards, copied in so a later edit can't change a duel in progress.
  villain: VillainCard[];
  // The villain's face-up card.
  at: number;
  // Which claims of a two-part alibi face up are already broken (0: `brokenBy`, 1: `andBrokenBy`).
  broken?: number[];
  // The Hair-Trigger Holster's free play before the villain's first card.
  opening: boolean;
  // The Red Bandana: the first card that would cost Composure costs nothing and comes back.
  bandana?: boolean;
  // Mars: the cipher the villain's lines are in. Never sent.
  key?: number;
  // Venus: the villain's cards (by index, first and last) over which the fog lies, and the
  // hunter's cards that are face down in it.
  fog?: [number, number];
  fogged?: string[];
  // Neptune: the villain's card that is face down until a card is played into it.
  hidden?: number;
  last?: StandoffPlay;
  outcome?: StandoffOutcome;
}

const HAND_SIZE = 4;
const BASIC_IDS = Object.keys(STANDOFF_BASICS) as StandoffBasicId[];
const isBasic = (id: string): id is StandoffBasicId => id in STANDOFF_BASICS;

// The villain's hand: Alibi, Bluster, Alibi, Bluster, Alibi.
const PATTERN: readonly StandoffVillainKind[] = ["alibi", "bluster", "alibi", "bluster", "alibi"];
// The Venus fog rolls in over the villain's second card and lifts before the last.
const FOG: [number, number] = [1, 3];

// A small seeded generator (mulberry32), so a deal can be repeated from its seed.
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], next: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Three Alibis and two Bluster from the villain's pool, in the villain's order.
function dealVillain(pool: readonly VillainCard[], next: () => number): VillainCard[] {
  const alibis = shuffled(pool.filter((c) => c.kind === "alibi"), next);
  const bluster = shuffled(pool.filter((c) => c.kind === "bluster"), next);
  return PATTERN.flatMap((kind) => {
    const card = (kind === "alibi" ? alibis : bluster).shift();
    return card ? [{ ...card }] : [];
  });
}

// The notebook becomes the deck: every clue found, every lie caught, and the three basics.
// The Lucky Ray-Gun deals one more card; the Hair-Trigger Holster plays before the villain;
// the Red Bandana forgives one costly card. `villain` is the pool the villain's cards come from.
export function dealStandoff(opts: {
  clues: readonly string[];
  gotchas: readonly string[];
  bluffs?: readonly string[];
  villain: readonly VillainCard[];
  twist?: StandoffTwist;
  owned: readonly string[];
  seed: number;
  run: number;
}): StandoffState {
  const bluffs = opts.bluffs ?? [];
  const cards = shuffled([...opts.clues, ...opts.gotchas, ...bluffs, ...BASIC_IDS], seeded(opts.seed));
  const size = HAND_SIZE + (opts.owned.includes("raygun") ? 1 : 0);
  // The villain's cards and the case's trick come from a second stream of the same seed.
  const next = seeded(opts.seed ^ 0x5bd1e995);
  const villain = dealVillain(opts.villain, next);
  return {
    run: opts.run,
    turn: 0,
    nerve: STANDOFF_NERVE,
    composure: STANDOFF_COMPOSURE,
    hand: cards.slice(0, size),
    draw: cards.slice(size),
    gotchas: [...opts.gotchas],
    ...(bluffs.length ? { bluffs: [...bluffs] } : {}),
    villain,
    at: 0,
    opening: opts.owned.includes("holster"),
    ...(opts.owned.includes("bandana") ? { bandana: true } : {}),
    ...(opts.twist === "coded" ? { key: 1 + Math.floor(next() * 25) } : {}),
    ...(opts.twist === "fog" ? { fog: FOG, fogged: [] } : {}),
    ...(opts.twist === "hidden" ? { hidden: Math.floor(next() * villain.length) } : {}),
  };
}

function kindOf(state: StandoffState, id: string): StandoffCardKind {
  if (isBasic(id)) return "basic";
  if (state.gotchas.includes(id)) return "gotcha";
  return state.bluffs?.includes(id) ? "bluff" : "evidence";
}

const fogOver = (state: StandoffState, at: number) => state.fog !== undefined && at >= state.fog[0] && at <= state.fog[1];

type Effect = { hit: boolean; nerve: number; composure: number; extra: number; part?: number };
const MISS: Effect = { hit: false, nerve: 0, composure: -1, extra: 0 };

// What one card does against the villain's face-up card: changes to Nerve and Composure,
// extra cards drawn, whether the card did its job, and which half of a two-part alibi it broke.
function effectOf(kind: StandoffCardKind, id: string, facing: VillainCard | null, broken: readonly number[]): Effect {
  // A caught lie of anyone's, or a hard stare, rattles a blowhard.
  const jab = kind === "gotcha" || kind === "bluff" || id === "stare-down";
  if (!facing) {
    // The free opening play: a jab lands, anything else just cycles.
    return { hit: jab, nerve: jab ? -1 : 0, composure: 0, extra: 0 };
  }
  if (facing.kind === "alibi") {
    if (kind === "gotcha") return { hit: true, nerve: -3, composure: 0, extra: 0 };
    if (kind !== "evidence") return MISS;
    const claims = facing.andBrokenBy ? [facing.brokenBy, facing.andBrokenBy] : [facing.brokenBy];
    const part = claims.findIndex((clues, i) => !broken.includes(i) && clues.includes(id));
    if (part < 0) return MISS;
    // The first half of a two-part alibi; the second (or a plain alibi) breaks it.
    if (claims.length === 2 && broken.length === 0) return { hit: true, nerve: -1, composure: 0, extra: 0, part };
    return { hit: true, nerve: -2, composure: 0, extra: 0 };
  }
  if (jab) return { hit: true, nerve: -1, composure: 0, extra: 0 };
  if (id === "steady-hand") return { hit: true, nerve: 0, composure: 1, extra: 0 };
  if (id === "tip-of-the-hat") return { hit: true, nerve: 0, composure: 0, extra: 2 };
  return MISS;
}

function play(state: StandoffState, cardId: string): StandoffState | null {
  if (state.outcome || !state.hand.includes(cardId)) return null;
  const facing = state.opening ? null : state.villain[state.at] ?? null;
  const kind = kindOf(state, cardId);
  const effect = effectOf(kind, cardId, facing, state.broken ?? []);
  const split = effect.part !== undefined;
  // The bandana takes the first card that would cost Composure: nothing lost, card kept.
  const forgiven = effect.composure < 0 && state.bandana === true;
  const nerve = Math.max(0, state.nerve + effect.nerve);
  const composure = Math.min(STANDOFF_COMPOSURE, Math.max(0, state.composure + (forgiven ? 0 : effect.composure)));
  // Half of a two-part alibi breaks and the rest stands; anything else turns the next card.
  const at = state.opening || split ? state.at : state.at + 1;
  const held = forgiven ? state.hand : state.hand.filter((id, i) => i !== state.hand.indexOf(cardId));
  const drawn = state.draw.slice(0, forgiven ? 0 : 1 + effect.extra);
  const hand = [...held, ...drawn];
  // Cards drawn while the fog is over the table land face down; when it lifts, all turn up.
  const fogged = state.fog === undefined ? undefined
    : !state.opening && at > state.fog[1] ? []
    : [...(state.fogged ?? []).filter((id) => hand.includes(id)), ...(!state.opening && fogOver(state, state.at) ? drawn : [])];
  // A face-down card is turned over by the first card played into it.
  const revealed = facing && !state.opening && state.hidden === state.at ? { kind: facing.kind, text: facing.text } : undefined;
  const outcome: StandoffOutcome | undefined =
    nerve <= 0 ? "broke"
    : composure <= 0 ? "rattled"
    : at >= state.villain.length || hand.length === 0 ? "held"
    : undefined;
  const next: StandoffState = {
    ...state,
    turn: state.turn + 1,
    nerve,
    composure,
    hand,
    draw: state.draw.slice(drawn.length),
    at,
    broken: split ? [...(state.broken ?? []), effect.part!] : [],
    opening: false,
    ...(forgiven ? { bandana: false } : {}),
    ...(fogged ? { fogged } : {}),
    last: {
      card: cardId,
      kind,
      against: facing ? facing.kind : "opening",
      hit: effect.hit,
      nerve: nerve - state.nerve,
      composure: composure - state.composure,
      ...(split ? { split: true } : {}),
      ...(forgiven ? { forgiven: true } : {}),
      ...(revealed ? { revealed } : {}),
    },
    ...(outcome ? { outcome } : {}),
  };
  if (revealed) delete next.hidden;
  return next;
}

// Play one card from the hand, named. Null if it isn't there, if it is face down in the
// fog (so a guess can't learn what a face-down card is), or if the Standoff is over.
export function playCard(state: StandoffState, cardId: string): StandoffState | null {
  if (state.fogged?.includes(cardId)) return null;
  return play(state, cardId);
}

// Play the card in one place of the hand: the only way to play a card face down in the fog.
export function playSlot(state: StandoffState, slot: number): StandoffState | null {
  const cardId = state.hand[slot];
  return cardId === undefined ? null : play(state, cardId);
}

// The villain's face-up card as the browser may see it.
function faceOf(state: StandoffState, card: VillainCard): StandoffVillainCard {
  if (state.hidden === state.at) return { kind: "hidden" };
  const twoPart = card.kind === "alibi" && card.andBrokenBy ? { twoPart: { broken: state.broken?.length ?? 0 } } : {};
  if (state.key !== undefined) return { kind: card.kind, text: shiftLetters(card.text, state.key), coded: true, ...twoPart };
  return { kind: card.kind, text: card.text, ...twoPart };
}

// The only part of a Standoff the browser sees.
export function viewOf(state: StandoffState): StandoffView {
  const over = state.outcome !== undefined;
  const facing = over || state.opening ? null : state.villain[state.at] ?? null;
  return {
    turn: state.turn,
    round: Math.min(state.at + 1, state.villain.length),
    rounds: state.villain.length,
    nerve: state.nerve,
    composure: state.composure,
    hand: state.hand.map((id) => (state.fogged?.includes(id) ? { kind: "fogged" as const } : { id, kind: kindOf(state, id) })),
    deckLeft: state.draw.length,
    villain: facing ? faceOf(state, facing) : null,
    ...(state.opening && !over ? { opening: true } : {}),
    ...(!over && !state.opening && fogOver(state, state.at) ? { fog: true as const } : {}),
    ...(!over && state.bandana ? { bandana: true as const } : {}),
    ...(state.last ? { last: state.last } : {}),
    ...(over ? { outcome: state.outcome } : {}),
  };
}
