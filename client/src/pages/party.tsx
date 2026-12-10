import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { BackButton } from "@/components/BackButton";
import { ArtImage } from "@/components/ArtImage";
import { SceneBackdrop } from "@/components/SceneBackdrop";
import { errorMessage, usePlayer } from "@/lib/game";
import { useMusic } from "@/lib/sound";
import { hostParty, inviteLink, partyAction, tidyCode, timeLeft, useMyParties, useParty } from "@/lib/party";
import {
  GALA_PURSE,
  PARTY_CODE_PATTERN,
  PARTY_MAX_SEATS,
  PARTY_MIN_SEATS,
  PARTY_PAY,
  PARTY_REQUIRES,
  partyCaseById,
  partySpots,
  type PartyCase,
  type PartyEntry,
  type PartyMe,
  type PartySeat,
  type PartyView,
} from "@shared/party";

// Play with friends: the mole bounty. One case, 3 to 5 hunters taking turns, and one of
// them secretly working for the culprit. Everything here is drawn from what the server
// says; the case's answers never reach this page.

export default function PartyPage({ code }: { code?: string }) {
  useMusic("investigate");
  return (
    <div className="party-page">
      <SceneBackdrop src="./scenes/expo-scene.webp" tint="hsl(222 45% 6% / 0.7)" />
      <header className="party-top">
        <BackButton />
      </header>
      {code ? <PartyTable code={code.toUpperCase()} /> : <PartyHome />}
    </div>
  );
}

const nameOf = (seats: PartySeat[], seat: number | null) => seats.find((s) => s.seat === seat)?.name ?? `Seat ${seat}`;
const suspectOf = (c: PartyCase, id: string | null) => c.suspects.find((s) => s.id === id);
const spotLabel = (c: PartyCase, id: string) => partySpots(c).find((s) => s.id === id)?.label ?? id;
// "The coat check" reads "the coat check" in the middle of a sentence
const midSentence = (label: string) => label.replace(/^The /, "the ");
const topicLabel = (c: PartyCase, suspect: string, topic: string) =>
  suspectOf(c, suspect)?.topics.find((t) => t.id === topic)?.label ?? topic;

function Problem({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="party-problem" role="alert">
      {text}
    </p>
  );
}

// --- The front door: host a party, or follow an invite ---------------------------------

function PartyHome() {
  const [, navigate] = useLocation();
  const { data: player, isPending: loadingPlayer } = usePlayer();
  const canPlay = !!player?.completedBounties.includes(PARTY_REQUIRES);
  const mine = useMyParties(canPlay);
  const [invite, setInvite] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const host = async () => {
    setBusy(true);
    setProblem(null);
    try {
      navigate(`/party/${await hostParty()}`);
    } catch (err) {
      setProblem(errorMessage(err));
      setBusy(false);
    }
  };
  const follow = (e: React.FormEvent) => {
    e.preventDefault();
    const code = tidyCode(invite);
    if (!PARTY_CODE_PATTERN.test(code)) return setProblem("An invite code is P- and eight letters or numbers.");
    navigate(`/party/${code}`);
  };

  return (
    <main className="gala-card rise-in" data-testid="screen-party-home">
      <h1 className="gala-title pulp-title">Play with friends</h1>
      <p className="gala-lede">
        {GALA_PURSE.title}: one case for {PARTY_MIN_SEATS} to {PARTY_MAX_SEATS} hunters, one turn each. One of you is secretly the
        mole, working for the culprit.
      </p>
      {loadingPlayer ? (
        <p className="gala-note marker-text">Checking your license…</p>
      ) : !canPlay ? (
        <p className="gala-note">
          Close your first case to play with friends.{" "}
          <Link href="/bounties" className="underline">
            Open the Bounty Office
          </Link>
        </p>
      ) : (
        <>
          <button className="retro-btn gold gala-go" onClick={host} disabled={busy} data-testid="button-host-party">
            {busy ? "Sending invites…" : "Host a party"}
          </button>
          <form className="gala-invite" onSubmit={follow}>
            <label htmlFor="invite-code">Got an invite? Enter its code</label>
            <div className="gala-invite-row">
              <input
                id="invite-code"
                value={invite}
                onChange={(e) => setInvite(e.target.value)}
                placeholder="P-ABCD2345"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                data-testid="input-invite-code"
              />
              <button className="retro-btn teal" type="submit" data-testid="button-follow-invite">
                Go
              </button>
            </div>
          </form>
          {(mine.data?.parties.length ?? 0) > 0 && (
            <section className="gala-mine" aria-label="Your parties">
              <h2 className="gala-subtitle pulp-title">Your parties</h2>
              <ul>
                {mine.data!.parties.map((p) => (
                  <li key={p.code}>
                    <Link href={`/party/${p.code}`} className="gala-mine-link" data-testid={`link-party-${p.code}`}>
                      <span className="gala-mine-code">{p.code}</span>
                      <span>
                        {p.status === "lobby" ? "Waiting to start" : p.status === "voting" ? "Voting" : "Taking turns"}, {p.seats} hunters
                      </span>
                      {p.yourTurn && <span className="gala-stamp">Your turn</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      <Problem text={problem} />
    </main>
  );
}

// --- One party, whatever stage it's at ---------------------------------------------------

function PartyTable({ code }: { code: string }) {
  const valid = PARTY_CODE_PATTERN.test(code);
  const { view, me } = useParty(code);
  if (!valid || view.isError) {
    const missing = !valid || /^404/.test(view.error?.message ?? "");
    return (
      <main className="gala-card rise-in" data-testid="screen-party-missing">
        <h1 className="gala-title pulp-title">{missing ? "No such party" : "The line's down"}</h1>
        <p className="gala-lede">{missing ? `Nobody is hosting ${code}. Check the invite with whoever sent it.` : errorMessage(view.error)}</p>
        <div className="gala-row">
          {!missing && (
            <button className="retro-btn gold" onClick={() => view.refetch()}>
              Try again
            </button>
          )}
          <Link href="/party" className="retro-btn teal">
            Play with friends
          </Link>
        </div>
      </main>
    );
  }
  if (!view.data) return <p className="party-loading marker-text">Finding your table…</p>;
  const party = view.data;
  const c = partyCaseById(party.caseId) ?? GALA_PURSE;
  if (party.you === null) return <Outsider party={party} c={c} />;
  if (party.status === "lobby") return <Lobby party={party} c={c} />;
  if (party.status === "done") return <Reveal party={party} c={c} />;
  return <Round party={party} c={c} me={me.data} />;
}

// Seats as gala place cards; the hunter whose turn it is sits in the spotlight.
function PlaceCards({ party, highlight, children }: { party: PartyView; highlight?: number | null; children?: (s: PartySeat) => React.ReactNode }) {
  return (
    <ol className="place-cards" aria-label="Seats">
      {party.seats.map((s) => (
        <li
          key={s.seat}
          className={`place-card${s.seat === highlight ? " is-up" : ""}${s.seat === party.you ? " is-you" : ""}`}
          data-testid={`seat-${s.seat}`}
        >
          <span className="place-card-seat">Seat {s.seat}</span>
          <span className="place-card-name marker-text">{s.name}</span>
          <span className="place-card-note">{s.seat === party.you ? "You" : s.host ? "Host" : " "}</span>
          {children?.(s)}
        </li>
      ))}
    </ol>
  );
}

function Outsider({ party, c }: { party: PartyView; c: PartyCase }) {
  const { data: player } = usePlayer();
  const canPlay = !!player?.completedBounties.includes(PARTY_REQUIRES);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const open = party.status === "lobby" && party.seats.length < PARTY_MAX_SEATS;
  const join = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await partyAction(party.code, "join");
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="gala-card rise-in" data-testid="screen-party-invite">
      <p className="gala-kicker pulp-title">You're invited</p>
      <h1 className="gala-title pulp-title">{c.title}</h1>
      <p className="gala-lede">{c.briefing}</p>
      <PlaceCards party={party} />
      {!open ? (
        <p className="gala-note">{party.status === "lobby" ? "This party is full." : "This round started without you."}</p>
      ) : canPlay ? (
        <button className="retro-btn gold gala-go" onClick={join} disabled={busy} data-testid="button-join-party">
          {busy ? "Taking a seat…" : "Take a seat"}
        </button>
      ) : (
        <p className="gala-note">
          Close your first case to join.{" "}
          <Link href="/bounties" className="underline">
            Open the Bounty Office
          </Link>
        </p>
      )}
      <Problem text={problem} />
    </main>
  );
}

// --- The lobby: invite friends, then the host starts the round ---------------------------

function Lobby({ party, c }: { party: PartyView; c: PartyCase }) {
  const [, navigate] = useLocation();
  const host = party.you === 1;
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  const run = async (key: string, action: string, body?: object, after?: () => void) => {
    setBusy(key);
    setProblem(null);
    try {
      await partyAction(party.code, action, body);
      after?.();
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };
  const share = async () => {
    const url = inviteLink(party.code);
    try {
      if (navigator.share) await navigator.share({ title: c.title, text: `Join my party in Cosmic Conquest: ${party.code}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setShared(true);
      }
    } catch {
      // closed the share sheet, or no clipboard: the code is on screen to read out
    }
  };
  const short = PARTY_MIN_SEATS - party.seats.length;
  return (
    <main className="gala-card rise-in" data-testid="screen-party-lobby">
      <p className="gala-kicker pulp-title">{c.title}</p>
      <h1 className="gala-title pulp-title">The guest list</h1>
      <div className="gala-code">
        <span className="gala-code-label">Invite code</span>
        <span className="gala-code-value" data-testid="text-party-code">
          {party.code}
        </span>
        <button className="retro-btn teal" onClick={share} data-testid="button-share-invite">
          {shared ? "Link copied" : "Send the invite"}
        </button>
      </div>
      <PlaceCards party={party}>
        {(s) =>
          host && s.seat !== 1 ? (
            <button
              className="place-card-remove"
              onClick={() => run(`remove-${s.seat}`, "remove", { seat: s.seat })}
              disabled={busy !== null}
              aria-label={`Ask ${s.name} to leave`}
              data-testid={`button-remove-${s.seat}`}
            >
              Remove
            </button>
          ) : null
        }
      </PlaceCards>
      <p className="gala-note">
        {short > 0
          ? `Waiting for ${short} more ${short === 1 ? "hunter" : "hunters"}. A round needs ${PARTY_MIN_SEATS} to ${PARTY_MAX_SEATS}.`
          : host
            ? "Everyone's seated. Start when your table is ready."
            : `Waiting for ${nameOf(party.seats, 1)} to start the round.`}
      </p>
      <div className="gala-row">
        {host ? (
          <button
            className="retro-btn gold gala-go"
            onClick={() => run("start", "start")}
            disabled={busy !== null || short > 0}
            data-testid="button-start-party"
          >
            {busy === "start" ? "Dealing the case…" : "Start the round"}
          </button>
        ) : (
          <button
            className="retro-btn teal"
            onClick={() => run("leave", "leave", {}, () => navigate("/party"))}
            disabled={busy !== null}
            data-testid="button-leave-party"
          >
            Leave the party
          </button>
        )}
      </div>
      <HowItGoes />
      <Problem text={problem} />
    </main>
  );
}

function HowItGoes() {
  return (
    <ul className="gala-rules">
      <li>On your turn, search one spot or question one suspect. Everyone sees what you find.</li>
      <li>One of you is the mole. They can plant one false clue that looks like any other find.</li>
      <li>After three turns each, or sooner if everyone's ready, name the culprit. You can name the mole too.</li>
      <li>
        Everyone who sees the round through earns {PARTY_PAY.finish} credits. The winning side earns {PARTY_PAY.win} more, and naming the
        mole adds {PARTY_PAY.unmask}. Up to {PARTY_PAY.roundsPerDay} paid rounds a day.
      </li>
    </ul>
  );
}

// --- Your role, in a sealed envelope (tap to open, tap to seal) --------------------------

function Envelope({ me, c }: { me: PartyMe | undefined; c: PartyCase }) {
  const [open, setOpen] = useState(false);
  if (!me) return null;
  return (
    <button
      className={`envelope${open ? " is-open" : ""}`}
      onClick={() => setOpen(!open)}
      aria-expanded={open}
      data-testid="button-envelope"
    >
      {open ? (
        me.mole ? (
          <span className="envelope-letter" data-testid="text-role">
            <span className="envelope-role pulp-title">You're the mole</span>
            <span>
              You're covering for {suspectOf(c, me.culprit)?.name ?? "the culprit"}. Steer the party wrong.
              {me.canPlant ? " On one turn you can plant a false clue instead of searching." : ""}
            </span>
          </span>
        ) : (
          <span className="envelope-letter" data-testid="text-role">
            <span className="envelope-role pulp-title">You're an honest hunter</span>
            <span>Find the culprit. One of the others isn't on your side.</span>
          </span>
        )
      ) : (
        <span className="envelope-front">
          <span className="envelope-seal" aria-hidden>
            CC
          </span>
          <span>Your role. Tap to open, out of sight of the others.</span>
        </span>
      )}
    </button>
  );
}

// --- The round: turns, then the vote -----------------------------------------------------

function Round({ party, c, me }: { party: PartyView; c: PartyCase; me: PartyMe | undefined }) {
  const now = useClock();
  const mine = party.turnSeat === party.you;
  const ready = party.seats.filter((s) => s.ready).length;
  const youReady = !!party.seats.find((s) => s.seat === party.you)?.ready;
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toggleReady = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await partyAction(party.code, "ready", { ready: !youReady });
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="gala-card rise-in" data-testid={party.status === "voting" ? "screen-party-vote" : "screen-party-round"}>
      <p className="gala-kicker pulp-title">{c.title}</p>
      <PlaceCards party={party} highlight={party.turnSeat} />
      <Envelope me={me} c={c} />
      {party.status === "playing" ? (
        <>
          <p className="gala-turn" aria-live="polite" data-testid="text-turn">
            <span className="pulp-title">{mine ? "Your turn" : `${nameOf(party.seats, party.turnSeat)}'s turn`}</span>
            <span>
              Turn {party.turnsTaken + 1} of {party.turnsTotal}
              {party.turnEndsAt ? `. ${mine ? "You have" : "They have"} ${timeLeft(party.turnEndsAt, now)}.` : "."}
            </span>
          </p>
          {mine ? <TurnActions party={party} c={c} me={me} /> : <details className="gala-briefing"><summary>The case</summary><p>{c.briefing}</p></details>}
          <div className="gala-ready">
            <button className={`retro-btn ${youReady ? "gold" : "teal"}`} onClick={toggleReady} disabled={busy} data-testid="button-ready">
              {youReady ? "Ready to vote: yes" : "Ready to vote?"}
            </button>
            <span>
              {ready} of {party.seats.length} ready. The vote opens when everyone is, or after the last turn.
            </span>
          </div>
          <Problem text={problem} />
        </>
      ) : (
        <Ballot party={party} c={c} now={now} />
      )}
      <Notebook party={party} c={c} />
    </main>
  );
}

function useClock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function TurnActions({ party, c, me }: { party: PartyView; c: PartyCase; me: PartyMe | undefined }) {
  const [tab, setTab] = useState<"search" | "ask">("search");
  const [plant, setPlant] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const searched = new Set(party.notebook.flatMap((e) => (e.kind === "search" ? [e.spot] : [])));
  const run = async (key: string, action: string, body: object) => {
    setBusy(key);
    setProblem(null);
    try {
      await partyAction(party.code, action, body);
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className="turn-actions" aria-label="Your turn">
      <div className="turn-tabs" role="tablist">
        {(["search", "ask"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={`turn-tab pulp-title${tab === t ? " is-on" : ""}`}
            onClick={() => setTab(t)}
            data-testid={`tab-${t}`}
          >
            {t === "search" ? "Search a spot" : "Question a suspect"}
          </button>
        ))}
      </div>
      {tab === "search" ? (
        <div role="tabpanel">
          {me?.canPlant && (
            <label className={`plant-switch${plant ? " is-on" : ""}`}>
              <input type="checkbox" checked={plant} onChange={(e) => setPlant(e.target.checked)} data-testid="switch-plant" />
              Plant your false clue at the spot you pick, instead of searching it
            </label>
          )}
          {c.places.map((place) => (
            <div key={place.id} className="turn-place">
              <h3 className="turn-place-name pulp-title">{place.name}</h3>
              <div className="turn-choices">
                {place.spots.map((spot) => (
                  <button
                    key={spot.id}
                    className={`retro-btn ${plant ? "" : "teal"}`}
                    onClick={() => run(spot.id, "search", plant ? { spot: spot.id, plant: true } : { spot: spot.id })}
                    disabled={busy !== null || searched.has(spot.id)}
                    data-testid={`button-search-${spot.id}`}
                  >
                    {searched.has(spot.id) ? `${spot.label}: searched` : busy === spot.id ? "Searching…" : plant ? `Plant at ${spot.label}` : spot.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div role="tabpanel">
          {c.suspects.map((s) => (
            <div key={s.id} className="turn-suspect">
              <ArtImage src={s.portrait} alt="" className="turn-suspect-face" />
              <div>
                <h3 className="turn-place-name pulp-title">{s.name}</h3>
                <div className="turn-choices">
                  {s.topics.map((t) => {
                    const open = !t.after || searched.has(t.after);
                    const key = `${s.id}-${t.id}`;
                    return (
                      <button
                        key={t.id}
                        className="retro-btn teal"
                        onClick={() => run(key, "ask", { suspect: s.id, topic: t.id })}
                        disabled={busy !== null || !open}
                        data-testid={`button-ask-${key}`}
                      >
                        {busy === key ? "Asking…" : open ? t.label : `${t.label} (after someone searches ${midSentence(spotLabel(c, t.after!))})`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <Problem text={problem} />
    </section>
  );
}

// --- The shared notebook: newest first ---------------------------------------------------

function Notebook({ party, c, planted }: { party: PartyView; c: PartyCase; planted?: number | null }) {
  const entries = [...party.notebook].reverse();
  return (
    <section className="party-notebook" aria-label="The party's notebook">
      <h2 className="gala-subtitle pulp-title">The notebook</h2>
      {entries.length === 0 ? (
        <p className="gala-note">Nothing yet. The first turn is {nameOf(party.seats, party.turnSeat)}'s.</p>
      ) : (
        <ol className="party-entries">
          {entries.map((e) => (
            <NotebookEntry key={e.n} e={e} party={party} c={c} planted={planted === e.n} />
          ))}
        </ol>
      )}
    </section>
  );
}

function NotebookEntry({ e, party, c, planted }: { e: PartyEntry; party: PartyView; c: PartyCase; planted: boolean }) {
  const who = nameOf(party.seats, e.seat);
  return (
    <li className={`party-entry${planted ? " is-planted" : ""}`} data-testid={`entry-${e.n}`}>
      <span className="party-entry-n pulp-title">{e.n}</span>
      <div>
        <p className="party-entry-head">
          {e.kind === "search"
            ? `${who} searched ${midSentence(spotLabel(c, e.spot))}`
            : e.kind === "ask"
              ? `${who} asked ${suspectOf(c, e.suspect)?.name ?? e.suspect}: ${topicLabel(c, e.suspect, e.topic)}`
              : `${who}'s turn ran out`}
        </p>
        {e.kind !== "pass" && <p className="party-entry-text">{e.text}</p>}
        {e.kind === "ask" && e.cracked && <span className="gala-stamp is-red">Cracked</span>}
        {planted && <span className="gala-stamp is-red">Planted by the mole</span>}
      </div>
    </li>
  );
}

// --- The vote ---------------------------------------------------------------------------

function Ballot({ party, c, now }: { party: PartyView; c: PartyCase; now: number }) {
  const voted = !!party.seats.find((s) => s.seat === party.you)?.voted;
  const [suspect, setSuspect] = useState<string | null>(null);
  const [mole, setMole] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const waiting = party.seats.filter((s) => !s.voted).length;
  const closes = party.voteEndsAt ? ` The vote closes in ${timeLeft(party.voteEndsAt, now)}.` : "";
  if (voted) {
    return (
      <p className="gala-turn" aria-live="polite" data-testid="text-voted">
        <span className="pulp-title">Your vote is in</span>
        <span>
          Waiting on {waiting} {waiting === 1 ? "hunter" : "hunters"}.{closes} Nobody sees a vote until they're all counted.
        </span>
      </p>
    );
  }
  const cast = async () => {
    if (!suspect) return;
    setBusy(true);
    setProblem(null);
    try {
      await partyAction(party.code, "vote", { suspect, mole });
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="ballot" aria-label="Your vote">
      <p className="gala-turn">
        <span className="pulp-title">Time to vote</span>
        <span>Name the culprit. More than half the votes decides it.{closes}</span>
      </p>
      <div className="ballot-suspects" role="radiogroup" aria-label="The culprit">
        {c.suspects.map((s) => (
          <button
            key={s.id}
            role="radio"
            aria-checked={suspect === s.id}
            className={`ballot-suspect${suspect === s.id ? " is-on" : ""}`}
            onClick={() => setSuspect(s.id)}
            data-testid={`vote-suspect-${s.id}`}
          >
            <ArtImage src={s.portrait} alt="" className="ballot-face" />
            <span className="ballot-name">{s.name}</span>
          </button>
        ))}
      </div>
      <h3 className="turn-place-name pulp-title">And the mole? Only if you're sure</h3>
      <div className="ballot-moles" role="radiogroup" aria-label="The mole">
        {[{ seat: null, name: "Not sure" }, ...party.seats.filter((s) => s.seat !== party.you)].map((s) => (
          <button
            key={s.seat ?? "none"}
            role="radio"
            aria-checked={mole === s.seat}
            className={`ballot-mole${mole === s.seat ? " is-on" : ""}`}
            onClick={() => setMole(s.seat)}
            data-testid={`vote-mole-${s.seat ?? "none"}`}
          >
            {s.seat === null ? s.name : <span className="marker-text">{s.name}</span>}
          </button>
        ))}
      </div>
      <button className="retro-btn gold gala-go" onClick={cast} disabled={!suspect || busy} data-testid="button-cast-vote">
        {busy ? "Sealing your vote…" : suspect ? `Name ${suspectOf(c, suspect)?.name}` : "Pick a suspect"}
      </button>
      <Problem text={problem} />
    </section>
  );
}

// --- The reveal ----------------------------------------------------------------------------

function Reveal({ party, c }: { party: PartyView; c: PartyCase }) {
  const out = party.outcome!;
  const culprit = suspectOf(c, out.culprit);
  const mine = out.pay.find((p) => p.seat === party.you);
  const youMole = party.you === out.moleSeat;
  const youWon = youMole ? !out.honestWin : out.honestWin;
  return (
    <main className="gala-card rise-in" data-testid="screen-party-reveal">
      <p className="gala-kicker pulp-title">{c.title}</p>
      <h1 className="gala-title pulp-title">{out.honestWin ? "Case closed" : "The purse got away"}</h1>
      <div className="reveal-culprit">
        {culprit && <ArtImage src={culprit.portrait} alt={culprit.name} className="reveal-face" />}
        <p>
          <span className="pulp-title">{culprit?.name} took it.</span>
          <span>
            {out.named === null
              ? " No suspect had more than half the votes, so the party named nobody."
              : out.honestWin
                ? " The party named them."
                : ` The party named ${suspectOf(c, out.named)?.name}.`}
          </span>
        </p>
      </div>
      <p className="reveal-mole">
        The mole was <span className="marker-text">{nameOf(party.seats, out.moleSeat)}</span>
        {youMole ? " (you)" : ""}. {out.unmasked ? "The honest hunters named them." : "They kept their cover."}
      </p>
      <p className="reveal-outro">{out.outro}</p>
      {mine && (
        <p className="reveal-pay" data-testid="text-party-pay">
          {youWon ? "Your side won. " : "Your side lost. "}
          {mine.capped
            ? `You've had your ${PARTY_PAY.roundsPerDay} paid rounds today, so this one was for the glory.`
            : `You earned ${mine.amount} credits.`}
        </p>
      )}
      <table className="reveal-votes">
        <caption className="gala-subtitle pulp-title">How everyone voted</caption>
        <thead>
          <tr>
            <th scope="col">Hunter</th>
            <th scope="col">Named</th>
            <th scope="col">Mole</th>
            <th scope="col">Paid</th>
          </tr>
        </thead>
        <tbody>
          {out.votes.map((v) => (
            <tr key={v.seat}>
              <th scope="row" className="marker-text">
                {nameOf(party.seats, v.seat)}
              </th>
              <td>{v.suspect ? suspectOf(c, v.suspect)?.name : "No vote"}</td>
              <td>{v.mole ? nameOf(party.seats, v.mole) : "Not sure"}</td>
              <td className="reveal-paid">{out.pay.find((p) => p.seat === v.seat)?.amount ?? 0} CR</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="gala-row">
        <Link href="/party" className="retro-btn gold" data-testid="link-play-again">
          Play again
        </Link>
      </div>
      <Notebook party={party} c={c} planted={out.plantedEntry} />
    </main>
  );
}
