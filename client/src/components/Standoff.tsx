import { useEffect, useRef, useState } from "react";
import { ArtImage } from "@/components/ArtImage";
import { Sheet } from "@/components/Sheet";
import { errorMessage, playStandoffCard } from "@/lib/game";
import {
  STANDOFF_BASICS,
  STANDOFF_BLUFF_RULE,
  STANDOFF_COMPOSURE,
  STANDOFF_NERVE,
  shiftLetters,
  type StandoffBasicId,
  type StandoffCardKind,
  type StandoffHandCard,
  type StandoffOutcome,
  type StandoffPlay,
  type StandoffVillainCard,
  type StandoffView,
} from "@shared/game";

// The card duel between naming the culprit and the draw. The server holds the villain's
// deck and decides every turn; this screen shows the face-up card and the hunter's hand.

type Entry = { id: string; label: string; text: string };

const KIND_NAME: Record<StandoffCardKind | "fogged", string> = { evidence: "Evidence", gotcha: "Gotcha", bluff: "Bluff", basic: "Basic", fogged: "Face down" };
// The same inks as the spines on the cards
const KIND_TONE: Record<StandoffCardKind | "fogged", { tone: string; title?: string }> = {
  evidence: { tone: "hsl(195 65% 38%)" },
  gotcha: { tone: "hsl(45 80% 52%)", title: "hsl(25 40% 12%)" },
  bluff: { tone: "hsl(280 32% 42%)" },
  basic: { tone: "hsl(0 72% 48%)" },
  fogged: { tone: "hsl(210 12% 46%)" },
};

// A hand card's face: the notebook entry it came from, a basic card's rule, or nothing
// at all for a card face down in the fog.
function faceOf(card: StandoffHandCard, entries: Entry[]): { title: string; text: string } {
  if (card.kind === "fogged") return { title: "Lost in the fog", text: "You drew this card in the fog and can't see it. Play it blind, or wait for the fog to lift." };
  if (card.kind === "basic") {
    const basic = STANDOFF_BASICS[card.id as StandoffBasicId];
    return { title: basic?.name ?? card.id, text: basic?.rule ?? "" };
  }
  const entry = entries.find((e) => e.id === card.id);
  const title = (entry?.label ?? card.id).replace(/^Breakthrough: /, "");
  const text = entry?.text ?? "";
  return { title, text: card.kind === "bluff" ? `${text}\n\n${STANDOFF_BLUFF_RULE}` : text };
}

const minus = (n: number) => `−${Math.abs(n)}`;
const KIND_WORD = { alibi: "an Alibi", bluster: "Bluster" } as const;

// What the last card did, in a line.
function lastLine(last: StandoffPlay): string {
  const nerve = last.nerve < 0 ? ` Nerve ${minus(last.nerve)}.` : "";
  const composure = last.composure < 0 ? ` Composure ${minus(last.composure)}.` : last.composure > 0 ? ` Composure +${last.composure}.` : "";
  // A Standoff saved before cards carried their kind: a caught lie is the only card that hits this hard
  const kind = last.kind ?? (last.card in STANDOFF_BASICS ? "basic" : last.nerve <= -3 ? "gotcha" : "evidence");
  if (last.forgiven) return "Your red bandana steadies you. No Composure lost, and the card goes back in your hand.";
  if (last.against === "opening") return last.hit ? `A jab before they can speak.${nerve}` : "You set that card aside and take another.";
  if (last.against === "alibi") {
    if (last.split) return `That knocks out half the alibi. The other half still stands.${nerve}`;
    if (!last.hit) return kind === "bluff" ? `A bluff won't shake an alibi.${composure}` : `That doesn't touch the alibi.${composure}`;
    return kind === "gotcha" ? `Their own lie breaks the alibi.${nerve}` : `That breaks the alibi.${nerve}`;
  }
  if (!last.hit) return `Bluster doesn't care about evidence.${composure}`;
  if (kind === "gotcha") return `You throw their own lie back at them.${nerve}`;
  if (kind === "bluff") return `You bluff right back.${nerve}`;
  if (last.card === "steady-hand") return `You let it roll off you.${composure || " Composure is already full."}`;
  if (last.card === "tip-of-the-hat") return "You tip your hat and take two more cards.";
  return `You stare it down.${nerve}`;
}

// The words on the villain's face-up card, read through the decoder ring where they're in code.
function wordsOf(villain: StandoffVillainCard, dial: number): string {
  if (villain.kind === "hidden") return "";
  return villain.coded ? shiftLetters(villain.text, -dial) : villain.text;
}

const VERDICT: Record<StandoffOutcome, { title: string; line: (name: string) => string }> = {
  broke: { title: "Their nerve broke", line: (name) => `${name} flinches first. You'll have longer on the draw.` },
  held: { title: "Nobody blinked", line: (name) => `${name} ran out of things to say. The draw is even.` },
  rattled: { title: "They got under your skin", line: (name) => `${name} talked you off balance. You'll draw rushed.` },
};

function Pips({ label, value, max, tone, testId }: { label: string; value: number; max: number; tone: "nerve" | "composure"; testId: string }) {
  return (
    <span className="inline-flex items-center gap-2" role="img" aria-label={`${label} ${value} of ${max}`} data-testid={testId} data-value={value}>
      <span className="pulp-title text-sm tracking-wider">{label}</span>
      <span className={`standoff-pips is-${tone}`} aria-hidden>
        {Array.from({ length: max }, (_, i) => (
          <i key={i} className={`standoff-pip ${i < value ? "is-full" : ""}`} />
        ))}
      </span>
    </span>
  );
}

export function Standoff({
  bountyId,
  view,
  entries,
  opponent,
  portrait,
  windowMs,
  baseMs,
  onDone,
}: {
  bountyId: string;
  view: StandoffView;
  // The hunter's notebook: where Evidence and Gotcha cards get their words
  entries: Entry[];
  opponent: string;
  portrait?: string;
  // The draw window as it stands now, and what gear alone would give
  windowMs: number;
  baseMs: number;
  onDone: () => void;
}) {
  // The place in the hand of the card picked (a card face down in the fog has no name)
  const [selected, setSelected] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  // The decoder ring's setting. It stays put between cards: once the code is cracked, it reads.
  const [dial, setDial] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // The accusation above was a long page; the cards start at the top of the screen,
  // and the keyboard starts at the heading.
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  // After a card is played it is gone from the hand, so keyboard focus moves to what
  // happened next: the result line, or the way into the street once it's over.
  const lastRef = useRef<HTMLParagraphElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const turnAtMount = useRef(view.turn);
  useEffect(() => {
    if (view.turn === turnAtMount.current) return;
    (view.outcome ? continueRef.current : lastRef.current)?.focus({ preventScroll: true });
  }, [view.turn, view.outcome]);

  // Picking a card opens its sheet; the keyboard goes straight to the Play button
  // (Escape closes the sheet and hands focus back to the card).
  const playRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (selected !== null) playRef.current?.focus({ preventScroll: true });
  }, [selected]);

  // A new turn deals a new hand: nothing stays picked.
  useEffect(() => setSelected(null), [view.turn]);

  const picked = selected === null ? null : view.hand[selected] ?? null;
  const pickedFace = picked ? faceOf(picked, entries) : null;
  const cardTestId = (card: StandoffHandCard, slot: number) =>
    card.kind === "fogged" ? `button-standoff-card-fogged-${slot}` : `button-standoff-card-${card.id}`;

  const play = async () => {
    if (selected === null || !picked || pending) return;
    setPending(true);
    setError(null);
    try {
      await playStandoffCard(bountyId, selected, view.turn);
      setSelected(null);
    } catch (err) {
      setError(`That card didn't reach the table: ${errorMessage(err)}`);
    } finally {
      setPending(false);
    }
  };

  const change = windowMs - baseMs;
  const verdict = view.outcome ? VERDICT[view.outcome] : null;

  return (
    <section className="standoff" data-testid="panel-standoff" data-outcome={view.outcome ?? ""}>
      <h2 ref={headingRef} tabIndex={-1} className="standoff-heading pulp-title text-2xl text-center text-[hsl(45,80%,58%)] tracking-wider drop-shadow-lg">The Standoff</h2>

      <div className="standoff-villain">
        {portrait && (
          <ArtImage src={portrait} alt={`Portrait of ${opponent}`} className="standoff-mug" imgClassName="object-cover" eager />
        )}
        <div className="min-w-0">
          <p className="pulp-title text-xl leading-tight text-[hsl(38,40%,92%)]">{opponent}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-[hsl(38,40%,88%)]">
            <Pips label="Nerve" value={view.nerve} max={STANDOFF_NERVE} tone="nerve" testId="text-standoff-nerve" />
            {!view.outcome && (
              <span className="marker-text text-xs" data-testid="text-standoff-turn">
                {view.opening ? "Your move first" : `Card ${view.round} of ${view.rounds}`}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* What the last card did, then what the villain says next */}
      <p ref={lastRef} tabIndex={-1} className="standoff-last text-sm text-center" role="status" aria-live="polite" data-testid="text-standoff-last">
        {view.last ? lastLine(view.last) : ""}
      </p>
      {view.last?.revealed && (
        <p className="standoff-revealed text-sm text-center" data-testid="text-standoff-revealed">
          The face-down card was {KIND_WORD[view.last.revealed.kind]}: {view.last.revealed.text}
        </p>
      )}

      {verdict ? (
        <div className="comic-panel bg-[hsl(38,35%,90%)] p-4 animate-slide-up" style={{ color: "hsl(25,40%,15%)" }} data-testid="panel-standoff-result">
          <p className="pulp-title text-2xl text-[hsl(0,72%,42%)]">{verdict.title}</p>
          <p className="text-sm leading-relaxed mt-1">{verdict.line(opponent)}</p>
          <p className="pulp-title text-lg mt-3" data-testid="text-standoff-window">
            {windowMs} ms to draw
            {change !== 0 && <span className="text-[hsl(25,15%,38%)]"> ({change > 0 ? `+${change}` : minus(change)} ms)</span>}
          </p>
          <button ref={continueRef} className="retro-btn gold mt-3 w-full sm:w-auto" onClick={onDone} data-testid="button-standoff-continue">
            Step into the street
          </button>
        </div>
      ) : (
        <VillainCard view={view} opponent={opponent} dial={dial} setDial={setDial} />
      )}

      {!view.outcome && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[hsl(38,40%,88%)]">
            <Pips label="Your composure" value={view.composure} max={STANDOFF_COMPOSURE} tone="composure" testId="text-standoff-composure" />
            <span className="marker-text text-xs">
              {view.deckLeft === 0 ? "No cards left to draw" : `${view.deckLeft} more in your notebook`}
            </span>
          </div>
          {view.bandana && (
            <p className="standoff-bandana marker-text text-xs" data-testid="text-standoff-bandana">
              Red bandana: the first card that would cost you Composure costs nothing.
            </p>
          )}
          {view.fog && (
            <p className="standoff-fog marker-text text-xs" data-testid="text-standoff-fog">
              Fog over the table. Cards you draw land face down until it lifts.
            </p>
          )}

          <div className="standoff-hand" role="group" aria-label="Your hand">
            {view.hand.map((card, slot) => {
              const face = faceOf(card, entries);
              return (
                <button
                  key={card.id ?? `fogged-${slot}`}
                  className={`standoff-card is-${card.kind}`}
                  aria-pressed={slot === selected}
                  disabled={pending}
                  onClick={() => {
                    setSelected(slot === selected ? null : slot);
                    setError(null);
                  }}
                  data-testid={cardTestId(card, slot)}
                  data-kind={card.kind}
                  data-slot={slot}
                >
                  <span className="standoff-card-kind">{KIND_NAME[card.kind]}</span>
                  <span className="standoff-card-title">{face.title}</span>
                </button>
              );
            })}
          </div>

          <p className="marker-text text-xs text-center text-[hsl(38,30%,75%)]">Tap a card to read it, then play it.</p>

          {picked && pickedFace && (
            // The card's words slide up from the bottom, so the villain's card stays in view above
            <Sheet
              title={`${KIND_NAME[picked.kind]}: ${pickedFace.title}`}
              onClose={() => {
                setSelected(null);
                setError(null);
              }}
              tone={KIND_TONE[picked.kind].tone}
              titleColor={KIND_TONE[picked.kind].title}
              testId="sheet-standoff-card"
              returnFocusTo={cardTestId(picked, selected!)}
            >
              <p className="text-sm leading-relaxed whitespace-pre-line" data-testid="text-standoff-card">{pickedFace.text}</p>
              {view.villain && (
                // On a small phone this sheet covers the table, so their words come along
                <p className="standoff-against" data-testid="text-standoff-against">
                  {view.villain.kind === "hidden" ? (
                    <strong>Against a card face down.</strong>
                  ) : (
                    <>
                      <strong>Against their {view.villain.kind === "alibi" ? "Alibi" : "Bluster"}:</strong> {wordsOf(view.villain, dial)}
                    </>
                  )}
                </p>
              )}
              {/* Stays at the foot of the sheet however long the card's words run */}
              <div className="standoff-play">
                {error && (
                  <p className="text-sm text-[hsl(0,65%,40%)] mb-2" role="alert" data-testid="text-standoff-error">{error}</p>
                )}
                <button
                  ref={playRef}
                  className="retro-btn gold w-full disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={play}
                  disabled={pending}
                  data-testid="button-standoff-play"
                >
                  {pending ? "Playing…" : "Play this card"}
                </button>
              </div>
            </Sheet>
          )}
        </>
      )}
    </section>
  );
}

// The villain's face-up card: what they said, stamped with its kind; a card face down; or,
// before a Holster's free play, the hunter's move. Coded words come with a decoder dial.
function VillainCard({ view, opponent, dial, setDial }: { view: StandoffView; opponent: string; dial: number; setDial: (fn: (d: number) => number) => void }) {
  const villain = view.villain;
  const key = `${view.round}-${view.opening ? "open" : "said"}-${villain && "twoPart" in villain ? villain.twoPart?.broken : ""}`;
  if (!villain) {
    return (
      <div key={key} className="standoff-said animate-slide-up" data-testid="panel-standoff-villain-card" data-kind="opening">
        <span className="standoff-stamp is-opening">Your move</span>
        <p className="standoff-words">Your Hair-Trigger Holster gets a card on the table before {opponent} can speak.</p>
        <p className="marker-text text-xs mt-2 text-[hsl(25,15%,38%)]">A Stare Down or a lie you caught lands a jab. Any other card is swapped for a new one.</p>
      </div>
    );
  }
  if (villain.kind === "hidden") {
    return (
      <div key={key} className="standoff-said is-hidden animate-slide-up" data-testid="panel-standoff-villain-card" data-kind="hidden">
        <span className="standoff-stamp is-hidden">Face down</span>
        <p className="standoff-words">{opponent} slides a card across the table and keeps a hand on it.</p>
        <p className="marker-text text-xs mt-2 text-[hsl(25,15%,38%)]">It could be an Alibi or Bluster. You'll find out when you play into it.</p>
      </div>
    );
  }
  const twoPart = villain.kind === "alibi" ? villain.twoPart : undefined;
  return (
    <div key={key} className="standoff-said animate-slide-up" data-testid="panel-standoff-villain-card" data-kind={villain.kind}>
      <span className={`standoff-stamp ${villain.kind === "bluster" ? "is-bluster" : ""}`}>
        {villain.kind === "alibi" ? (twoPart ? "Two-part alibi" : "Alibi") : "Bluster"}
      </span>
      <p className={`standoff-words ${villain.coded ? "is-coded" : ""}`} data-testid="text-standoff-words">{wordsOf(villain, dial)}</p>
      {villain.coded && (
        <div className="flex flex-wrap items-center gap-3 mt-3" role="group" aria-label="Decoder ring">
          <button className="retro-btn teal text-sm px-3" onClick={() => setDial((d) => (d + 25) % 26)} aria-label="Turn the decoder ring back" data-testid="button-standoff-dial-down">◀</button>
          <span className="pulp-title text-lg w-20 text-center" data-testid="text-standoff-dial">Key {dial}</span>
          <button className="retro-btn teal text-sm px-3" onClick={() => setDial((d) => (d + 1) % 26)} aria-label="Turn the decoder ring forward" data-testid="button-standoff-dial-up">▶</button>
          <span className="marker-text text-xs text-[hsl(25,15%,38%)]">He answers in code. Turn your decoder ring until it reads.</span>
        </div>
      )}
      {twoPart && (
        <p className="standoff-claims marker-text text-xs mt-2" data-testid="text-standoff-two-part" data-broken={twoPart.broken}>
          {twoPart.broken === 0 ? "Two claims in one. Break each with the clue that contradicts it." : "One claim broken. Break the other."}
        </p>
      )}
      <p className="marker-text text-xs mt-2 text-[hsl(25,15%,38%)]">
        {villain.kind === "alibi"
          ? "Needs the clue that contradicts it, or their own lie you caught."
          : "Clues are no use. Needs a basic card, or any lie you caught."}
      </p>
    </div>
  );
}
