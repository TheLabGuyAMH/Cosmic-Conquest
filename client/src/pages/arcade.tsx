import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { BackButton } from "@/components/BackButton";
import { Sheet } from "@/components/Sheet";
import { SceneBackdrop } from "@/components/SceneBackdrop";
import { HunterHonors } from "@/components/HunterHonors";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { errorMessage, usePlayer } from "@/lib/game";
import { setSoundOn, useMusic, useSound } from "@/lib/sound";
import { createControls, listenToKeyboard, releaseAll, type Controls } from "@/arcade/controls";
import type { FightOptions } from "@/arcade/FightScene";
import { BOUNTIES, DEFAULT_SUIT, SUITS } from "@shared/game";
import {
  ARCADE_EASY,
  type ArcadeBoardEntry,
  type ArcadeBoss,
  type ArcadeBossSummary,
  type ArcadeMode,
  type ArcadeReport,
  type ArcadeResult,
  type ArcadeRunStart,
} from "@shared/arcade";

// The arcade: a boss rush against the villains of closed cases, for a place on each
// boss's board. Phaser (the fight's engine) loads only when a fight is about to start.
const loadArena = () => import("@/arcade/PhaserGame");
const PhaserGame = lazy(() => loadArena().then((m) => ({ default: m.PhaserGame })));

const BOSSES_KEY = ["/api/arcade/bosses"];
const MODE_KEY = "cc_arcade_mode";

// The fight screens share one extra history entry, so the phone's back button returns to
// the fight card instead of leaving the arcade.
const FIGHT_ENTRY = "ccArcadeFight";
const inFightEntry = () => (history.state as Record<string, unknown> | null)?.[FIGHT_ENTRY] === true;

type View =
  | { kind: "card" }
  | { kind: "intro"; boss: ArcadeBoss }
  | { kind: "fight"; boss: ArcadeBoss; run: ArcadeRunStart; wide: boolean; mode: ArcadeMode }
  | { kind: "result"; boss: ArcadeBoss; mode: ArcadeMode; report: ArcadeReport; result?: ArcadeResult; error?: string };

const titleOf = (bounty: string) => BOUNTIES.find((b) => b.id === bounty)?.title ?? "this case";

function readMode(): ArcadeMode {
  try {
    return localStorage.getItem(MODE_KEY) === "easy" ? "easy" : "normal";
  } catch {
    return "normal";
  }
}

export default function Arcade() {
  useMusic("showdown");
  const [view, setView] = useState<View>({ kind: "card" });
  const [mode, setModeState] = useState<ArcadeMode>(readMode);
  const [board, setBoard] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const setMode = (m: ArcadeMode) => {
    setModeState(m);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const onBack = () => setView({ kind: "card" });
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  const toCard = () => (inFightEntry() ? history.back() : setView({ kind: "card" }));

  // Pick a boss: read how it fights (only a hunter who closed its case may), and start
  // fetching the arena's engine meanwhile.
  const pick = async (bounty: string) => {
    setBusy(bounty);
    setProblem(null);
    loadArena();
    try {
      const boss: ArcadeBoss = await (await apiRequest("GET", `/api/arcade/boss/${bounty}`)).json();
      if (!inFightEntry()) history.pushState({ [FIGHT_ENTRY]: true }, "");
      setView({ kind: "intro", boss });
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  // Step into the ring: the server starts its clock and deals the fight's seed.
  const start = async (boss: ArcadeBoss) => {
    setBusy(boss.bounty);
    setProblem(null);
    try {
      const run: ArcadeRunStart = await (await apiRequest("POST", "/api/arcade/runs", { bounty: boss.bounty, mode })).json();
      setView({ kind: "fight", boss, run, mode, wide: window.innerWidth > window.innerHeight * 1.1 });
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const finish = useCallback(async (boss: ArcadeBoss, run: ArcadeRunStart, fightMode: ArcadeMode, report: ArcadeReport) => {
    setView({ kind: "result", boss, mode: fightMode, report });
    try {
      const result: ArcadeResult = await (await apiRequest("POST", `/api/arcade/runs/${run.id}/finish`, report)).json();
      setView({ kind: "result", boss, mode: fightMode, report, result });
      queryClient.invalidateQueries({ queryKey: BOSSES_KEY });
      queryClient.invalidateQueries({ queryKey: ["/api/arcade/scores", boss.bounty] });
    } catch (err) {
      setView({ kind: "result", boss, mode: fightMode, report, error: errorMessage(err) });
    }
  }, []);

  if (view.kind === "fight") {
    return <Fight key={view.run.id} view={view} onOver={(r) => finish(view.boss, view.run, view.mode, r)} onLeave={toCard} />;
  }

  return (
    <div className="arcade-page">
      <SceneBackdrop src="./game/showdown-street.webp" />
      <header className="arcade-top">
        <BackButton />
      </header>
      {view.kind === "card" && (
        <FightCard mode={mode} onMode={setMode} onPick={pick} onBoard={setBoard} busy={busy} problem={problem} />
      )}
      {view.kind === "intro" && (
        <Intro boss={view.boss} mode={mode} onMode={setMode} onStart={() => start(view.boss)} onBack={toCard} busy={busy !== null} problem={problem} />
      )}
      {view.kind === "result" && (
        <Result
          view={view}
          onAgain={() => start(view.boss)}
          onBoard={() => setBoard(view.boss.bounty)}
          onCard={toCard}
          busy={busy !== null}
          problem={problem}
        />
      )}
      {board && <BoardSheet bounty={board} onClose={() => setBoard(null)} />}
    </div>
  );
}

// --- The fight card: every bout, in contract order ------------------------------------

function FightCard({
  mode,
  onMode,
  onPick,
  onBoard,
  busy,
  problem,
}: {
  mode: ArcadeMode;
  onMode: (m: ArcadeMode) => void;
  onPick: (bounty: string) => void;
  onBoard: (bounty: string) => void;
  busy: string | null;
  problem: string | null;
}) {
  const { data, isPending, isError, refetch } = useQuery<{ bosses: ArcadeBossSummary[] }>({ queryKey: BOSSES_KEY });
  const bosses = data?.bosses ?? [];
  const anyOpen = bosses.some((b) => b.unlocked);
  return (
    <main className="fight-card rise-in" data-testid="screen-arcade">
      <h1 className="fight-card-title pulp-title">Arcade</h1>
      <p className="fight-card-sub">Every villain you've put away, back for a rematch. Beat them for a place on the board.</p>
      <ModeSwitch mode={mode} onMode={onMode} />
      {isError && bosses.length === 0 ? (
        <p className="fight-card-note" role="alert">
          Couldn't load the bouts.{" "}
          <button className="underline min-h-11" onClick={() => refetch()}>
            Try again
          </button>
        </p>
      ) : isPending ? (
        <p className="fight-card-note marker-text">Setting up the ring…</p>
      ) : (
        <ol className="bouts">
          {bosses.map((b, i) => (
            <li key={b.bounty} className={`bout ${b.unlocked ? "is-open" : "is-locked"}`} data-testid={`bout-${b.bounty}`}>
              <span className="bout-number pulp-title">Bout {i + 1}</span>
              {b.unlocked ? (
                <>
                  <span className="bout-name pulp-title">{b.name}</span>
                  <span className="bout-case">{titleOf(b.bounty)}</span>
                  <span className="bout-best">{b.best !== undefined ? `Your best: ${b.best.toLocaleString()}` : "Not fought yet"}</span>
                  <span className="bout-actions">
                    <button
                      className="retro-btn"
                      onClick={() => onPick(b.bounty)}
                      disabled={busy !== null}
                      data-testid={`button-fight-${b.bounty}`}
                    >
                      {busy === b.bounty ? "Stepping in…" : "Fight"}
                    </button>
                    <button className="retro-btn teal" onClick={() => onBoard(b.bounty)} data-testid={`button-board-${b.bounty}`}>
                      Board
                    </button>
                  </span>
                </>
              ) : (
                <>
                  <span className="bout-name pulp-title" aria-label="Unknown villain">
                    ? ? ?
                  </span>
                  <span className="bout-case">Close {titleOf(b.bounty)} to face its villain</span>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      {!isPending && !anyOpen && !isError && (
        <p className="fight-card-note">
          Close a case to face its villain.{" "}
          <Link href="/bounties" className="underline">
            Open the Bounty Office
          </Link>
        </p>
      )}
      {problem && (
        <p className="fight-card-note" role="alert">
          {problem}
        </p>
      )}
    </main>
  );
}

function ModeSwitch({ mode, onMode }: { mode: ArcadeMode; onMode: (m: ArcadeMode) => void }) {
  return (
    <div className="mode-switch" role="radiogroup" aria-label="Difficulty">
      {(["normal", "easy"] as const).map((m) => (
        <button
          key={m}
          role="radio"
          aria-checked={mode === m}
          className={`mode-switch-option pulp-title${mode === m ? " is-on" : ""}`}
          onClick={() => onMode(m)}
          data-testid={`button-mode-${m}`}
        >
          {m === "normal" ? "Normal" : `Easy, ${Math.round(ARCADE_EASY.score * 100)}% score`}
        </button>
      ))}
    </div>
  );
}

// --- Before the bell: the villain's taunt and how to fight ---------------------------

function Intro({
  boss,
  mode,
  onMode,
  onStart,
  onBack,
  busy,
  problem,
}: {
  boss: ArcadeBoss;
  mode: ArcadeMode;
  onMode: (m: ArcadeMode) => void;
  onStart: () => void;
  onBack: () => void;
  busy: boolean;
  problem: string | null;
}) {
  const touch = useCoarsePointer();
  return (
    <main className="fight-card rise-in" data-testid="screen-arcade-intro">
      <p className="bout-number pulp-title">{titleOf(boss.bounty)}</p>
      <h1 className="fight-card-title pulp-title">{boss.name}</h1>
      <p className="arcade-taunt marker-text">{boss.taunt}</p>
      <ModeSwitch mode={mode} onMode={onMode} />
      <HowToFight touch={touch} />
      <div className="arcade-row">
        <button className="retro-btn gold arcade-go" onClick={onStart} disabled={busy} autoFocus data-testid="button-arcade-start">
          {busy ? "Stepping in…" : "Fight!"}
        </button>
        <button className="retro-btn teal" onClick={onBack}>
          Back to the card
        </button>
      </div>
      {problem && (
        <p className="fight-card-note" role="alert">
          {problem}
        </p>
      )}
    </main>
  );
}

function HowToFight({ touch }: { touch: boolean }) {
  return (
    <ul className="how-to-fight">
      <li>{touch ? "Slide your thumb on the left of the pad to run." : "Arrows or A and D to run."}</li>
      <li>{touch ? "Jump and Dash on the right. A dash passes through anything." : "Z or Space to jump, X or Shift to dash. A dash passes through anything."}</li>
      <li>You fire on your own. Jump again next to a pink shot to parry it and earn a card.</li>
      <li>{touch ? "Throw a card with Card for a big hit." : "V throws a card for a big hit. C switches firing off and on, P pauses."}</li>
    </ul>
  );
}

// --- The fight ----------------------------------------------------------------------

function Fight({
  view,
  onOver,
  onLeave,
}: {
  view: Extract<View, { kind: "fight" }>;
  onOver: (report: ArcadeReport) => void;
  onLeave: () => void;
}) {
  const { data: player } = usePlayer();
  const suit = SUITS[player?.suit ?? DEFAULT_SUIT];
  const controls = useMemo(createControls, []);
  const [paused, setPaused] = useState(false);
  const [autoFire, setAutoFire] = useState(true);
  const [cards, setCards] = useState(0);
  const [lost, setLost] = useState(false);
  const touch = useCoarsePointer();
  const pauseBtn = useRef<HTMLButtonElement>(null);

  const pause = useCallback((on: boolean) => {
    controls.paused = on;
    releaseAll(controls);
    setPaused(on);
  }, [controls]);

  useEffect(() => listenToKeyboard(controls, { pause: () => pause(!controls.paused), fireToggled: setAutoFire }), [controls, pause]);
  // A locked phone or a switched app pauses the fight
  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && pause(true);
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [pause]);

  const options: FightOptions = {
    boss: view.boss,
    mode: view.mode,
    seed: view.run.seed,
    wide: view.wide,
    suit,
    controls,
    onOver,
    onMeter: setCards,
    onLost: () => {
      setLost(true);
      pause(true);
    },
  };

  return (
    <div className={`arcade-fight${view.wide ? " is-wide" : ""}${touch ? " is-touch" : ""}`} data-testid="screen-arcade-fight">
      <div className="arcade-stage">
        <Suspense fallback={<p className="arcade-loading marker-text">Setting up the ring…</p>}>
          <PhaserGame options={options} className="arcade-arena" />
        </Suspense>
        <button ref={pauseBtn} className="arcade-pause pulp-title" onClick={() => pause(true)} aria-label="Pause" data-testid="button-arcade-pause">
          II
        </button>
        {paused && (
          <div className="arcade-paused" role="dialog" aria-label="Paused">
            <p className="pulp-title arcade-paused-title">{lost ? "The screen went dark" : "Paused"}</p>
            <button
              className="retro-btn gold"
              onClick={() => {
                setLost(false);
                pause(false);
              }}
              autoFocus
              data-testid="button-arcade-resume"
            >
              Keep fighting
            </button>
            <button className="retro-btn teal" onClick={onLeave} data-testid="button-arcade-leave">
              Leave the fight
            </button>
            <SoundSwitch />
          </div>
        )}
      </div>
      {touch ? (
        <Pad controls={controls} cards={cards} autoFire={autoFire} onAutoFire={setAutoFire} />
      ) : (
        <p className="arcade-keys">
          <kbd>←</kbd> <kbd>→</kbd> run, <kbd>Z</kbd> jump, <kbd>X</kbd> dash, <kbd>V</kbd> card ({cards}), <kbd>C</kbd> fire{" "}
          {autoFire ? "on" : "off"}, <kbd>P</kbd> pause
        </p>
      )}
    </div>
  );
}

// The corner sound button is hidden during a fight (it would cover the pad), so the
// pause card has its own.
function SoundSwitch() {
  const { on, hasAudio } = useSound();
  if (!hasAudio) return null;
  return (
    <button className="arcade-sound" onClick={() => setSoundOn(!on)} aria-pressed={on} data-testid="button-arcade-sound">
      {on ? "Sound on" : "Sound off"}
    </button>
  );
}

// The touch pad: a stick that appears where the left thumb lands, and buttons on the right.
function Pad({
  controls,
  cards,
  autoFire,
  onAutoFire,
}: {
  controls: Controls;
  cards: number;
  autoFire: boolean;
  onAutoFire: (on: boolean) => void;
}) {
  const [stick, setStick] = useState<{ x: number; y: number; dx: number } | null>(null);
  const zone = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const DEAD = 10;
  const REACH = 34;

  const steer = (dx: number) => {
    controls.left = dx < -DEAD;
    controls.right = dx > DEAD;
  };
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== null) return;
    e.preventDefault();
    pointer.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    setStick({ x: e.clientX - r.left, y: e.clientY - r.top, dx: 0 });
    steer(0);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId || !stick) return;
    const r = e.currentTarget.getBoundingClientRect();
    const dx = Math.max(-REACH, Math.min(REACH, e.clientX - r.left - stick.x));
    setStick({ ...stick, dx });
    steer(dx);
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    setStick(null);
    steer(0);
  };
  const press = (key: "jump" | "dash" | "special") => (e: React.PointerEvent) => {
    e.preventDefault();
    controls[key] = true;
  };

  return (
    <div className="arcade-pad">
      <div
        ref={zone}
        className="pad-stick-zone"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        aria-label="Run: slide left or right"
        data-testid="pad-stick"
      >
        {stick ? (
          <span className="pad-stick" style={{ left: stick.x, top: stick.y }}>
            <span className="pad-knob" style={{ transform: `translate(${stick.dx}px, 0)` }} />
          </span>
        ) : (
          <span className="pad-hint marker-text">Slide to run</span>
        )}
      </div>
      <div className="pad-buttons">
        <button className="pad-btn is-jump pulp-title" onPointerDown={press("jump")} data-testid="pad-jump">
          Jump
        </button>
        <button className="pad-btn is-dash pulp-title" onPointerDown={press("dash")} data-testid="pad-dash">
          Dash
        </button>
        <button className="pad-btn is-card pulp-title" onPointerDown={press("special")} disabled={cards === 0} data-testid="pad-card">
          Card {cards}
        </button>
        <button
          className={`pad-btn is-fire pulp-title${autoFire ? " is-on" : ""}`}
          onClick={() => {
            controls.autoFire = !controls.autoFire;
            onAutoFire(controls.autoFire);
          }}
          aria-pressed={autoFire}
          data-testid="pad-fire"
        >
          Fire {autoFire ? "on" : "off"}
        </button>
      </div>
    </div>
  );
}

// --- After the bell ------------------------------------------------------------------

function Result({
  view,
  onAgain,
  onBoard,
  onCard,
  busy,
  problem,
}: {
  view: Extract<View, { kind: "result" }>;
  onAgain: () => void;
  onBoard: () => void;
  onCard: () => void;
  busy: boolean;
  problem: string | null;
}) {
  const { boss, report, result, error } = view;
  const won = report.defeated;
  return (
    <main className="fight-card rise-in" data-testid="screen-arcade-result">
      <p className="bout-number pulp-title">{boss.name}</p>
      <h1 className="fight-card-title pulp-title">{won ? "Knockout!" : "Downed"}</h1>
      <p className="fight-card-sub">
        {won ? `You put ${boss.name} on the canvas again.` : `${boss.name} wins this round. Phase ${report.phase} of ${boss.phases.length}.`}
      </p>
      {result ? (
        <div className="arcade-score" data-testid="text-arcade-score">
          <span className="arcade-score-figure pulp-title">{result.score.toLocaleString()}</span>
          {result.newBest ? <span className="arcade-new-best pulp-title">New best</span> : <span>Your best: {result.best.toLocaleString()}</span>}
        </div>
      ) : error ? (
        <p className="fight-card-note" role="alert">
          {error}
        </p>
      ) : (
        <p className="fight-card-note marker-text">Totting up the score…</p>
      )}
      <ul className="arcade-stats">
        <li>Hits taken: {report.hitsTaken}</li>
        <li>Parries: {report.parries}</li>
        <li>Cards thrown: {report.specials}</li>
      </ul>
      <div className="arcade-row">
        <button className="retro-btn gold" onClick={onAgain} disabled={busy} autoFocus data-testid="button-arcade-again">
          {busy ? "Stepping in…" : "Fight again"}
        </button>
        <button className="retro-btn teal" onClick={onBoard} data-testid="button-arcade-board">
          Board
        </button>
        <button className="retro-btn teal" onClick={onCard} data-testid="button-arcade-card">
          All bouts
        </button>
      </div>
      {problem && (
        <p className="fight-card-note" role="alert">
          {problem}
        </p>
      )}
    </main>
  );
}

// --- The board ------------------------------------------------------------------------

function BoardSheet({ bounty, onClose }: { bounty: string; onClose: () => void }) {
  const { data, isPending, isError, refetch } = useQuery<{ scores: ArcadeBoardEntry[] }>({ queryKey: ["/api/arcade/scores", bounty] });
  const scores = data?.scores ?? [];
  return (
    <Sheet title={`Board: ${titleOf(bounty)}`} onClose={onClose} testId="sheet-arcade-board">
      {isError && scores.length === 0 ? (
        <p className="text-sm" role="alert">
          Couldn't load the board.{" "}
          <button className="underline min-h-11" onClick={() => refetch()}>
            Try again
          </button>
        </p>
      ) : isPending ? (
        <p className="text-sm marker-text">Checking the board…</p>
      ) : scores.length === 0 ? (
        <p className="text-sm">No scores yet. The top spot is yours for the taking.</p>
      ) : (
        <ol className="top-hunters">
          {scores.map((e, i) => (
            <li key={`${e.callsign}-${i}`}>
              <span className="pulp-title">{i + 1}.</span>
              <span className="top-hunters-name">
                {e.callsign}
                <HunterHonors starred={e.starred} cleanCount={0} />
              </span>
              <span className="top-hunters-earned">
                {e.score.toLocaleString()}
                {e.defeated ? "" : " (downed)"}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}

function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(() => window.matchMedia?.("(pointer: coarse)").matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.("(pointer: coarse)");
    if (!m) return;
    const on = () => setCoarse(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return coarse;
}
