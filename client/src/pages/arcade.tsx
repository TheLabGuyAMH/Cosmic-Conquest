import { useGamepad } from "@/arcade/useGamepad";
import { drivePad } from "@/arcade/gamepad";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArtImage } from "@/components/ArtImage";
import "@/arcade/chart.css";
import { BackButton } from "@/components/BackButton";
import { Sheet } from "@/components/Sheet";
import { SceneBackdrop } from "@/components/SceneBackdrop";
import { HunterHonors } from "@/components/HunterHonors";
import { API_BASE, apiRequest, queryClient } from "@/lib/queryClient";
import { errorMessage, usePlayer } from "@/lib/game";
import { playVoice, stopVoice, prepareChase, SERIAL_THEMES, setSoundOn, useMusic, useSound, useVoice } from "@/lib/sound";
import { createControls, listenToKeyboard, releaseAll, type Controls } from "@/arcade/controls";
import type { FightOptions } from "@/arcade/FightScene";
import { bountyById, BOUNTIES, DEFAULT_SUIT, SUITS } from "@shared/game";
import {
  ARCADE_EASY, routeFor,
  type ArcadeBoardEntry,
  type ArcadeBoss,
  type ArcadeBossSummary,
  type ArcadeMode,
  type ArcadeReport,
  type ArcadeResult,
  type ArcadeRunStart,
} from "@shared/arcade";

// The arcade: a chase and duel for each closed case, for a place on each
// boss's board. Phaser (the fight's engine) loads only when a fight is about to start.
const loadArena = () => import("@/arcade/PhaserGame");
const PhaserGame = lazy(() => loadArena().then((m) => ({ default: m.PhaserGame })));

const BOSSES_KEY = ["/api/arcade/bosses"];
function playAdventure(id: string) {
  const path = id === "red-sands" ? "mars" : "story/" + encodeURIComponent(id);
  window.location.assign(API_BASE + "/api/arcade/" + path);
}
const introductions: Record<string, string> = {
  "heart-of-luna": "Follow the malt trail and turn a cherry against",
  "venus-fog": "Crack the locker code and turn the wind against",
  "saturn-orrery": "Track the missing gear and outwit",
  "neptune-deep": "Plot a dive and send a pearl back at",
};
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
  const transition = useRef(0);
  const [view, setView] = useState<View>({ kind: "card" });
  // The case theme carries the briefing and the opening page. Let the
  // chase enter on the turn of the page, independent of loading or pause.
  const [act, setAct] = useState(-1);
  const theme = view.kind === "card" ? null : SERIAL_THEMES[routeFor(view.boss.bounty).frame];
  const caseMusic = view.kind === "card" ? "encore-preview"
    : bountyById(view.boss.bounty)?.music === "venus" ? "encore-resort" : "encore-case";
  const opening = view.kind === "intro" || (view.kind === "fight" && act < 0);
  useMusic(view.kind !== "fight" || act < 0 ? caseMusic : act === 2 ? "encore-draw" : theme);
  const { on: sound } = useSound();
  useEffect(() => {
    if (opening && sound && theme) prepareChase(theme);
  }, [opening, sound, theme]);
  const [mode, setModeState] = useState<ArcadeMode>(readMode);
  const [selected, select] = useState<string | undefined>(() =>
    new URLSearchParams(window.location.search).has("mars") ? "red-sands" : new URLSearchParams(window.location.search).get("adventure") ?? undefined);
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
    const onBack = () => {
      transition.current++;
      setView({ kind: "card" });
      setBoard(null);
      setBusy(null);
      setProblem(null);
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  const toCard = () => (inFightEntry() ? history.back() : setView({ kind: "card" }));

  // Pick a boss: read how it fights (only a hunter who closed its case may), and start
  // fetching the arena's engine meanwhile.
  const pick = async (bounty: string) => {
    const token = ++transition.current;
    setBusy(bounty);
    setProblem(null);
    loadArena();
    try {
      const boss: ArcadeBoss = await (await apiRequest("GET", `/api/arcade/boss/${bounty}`)).json();
      if (token !== transition.current) return;
      if (!inFightEntry()) history.pushState({ [FIGHT_ENTRY]: true }, "");
      setView({ kind: "intro", boss });
    } catch (err) {
      if (token === transition.current) setProblem(errorMessage(err));
    } finally {
      if (token === transition.current) setBusy(null);
    }
  };

  // Step into the ring: the server starts its clock and deals the fight's seed.
  const start = async (boss: ArcadeBoss) => {
    const token = ++transition.current;
    setBusy(boss.bounty);
    setProblem(null);
    try {
      const run: ArcadeRunStart = await (await apiRequest("POST", "/api/arcade/runs", { bounty: boss.bounty, mode })).json();
      if (token !== transition.current) return;
      setAct(-1);
      setView({ kind: "fight", boss, run, mode, wide: window.innerWidth > window.innerHeight * 1.1 });
    } catch (err) {
      if (token === transition.current) setProblem(errorMessage(err));
    } finally {
      if (token === transition.current) setBusy(null);
    }
  };

  const finish = useCallback(async (boss: ArcadeBoss, run: ArcadeRunStart, fightMode: ArcadeMode, report: ArcadeReport) => {
    const token = ++transition.current;
    setView({ kind: "result", boss, mode: fightMode, report });
    try {
      const result: ArcadeResult = await (await apiRequest("POST", `/api/arcade/runs/${run.id}/finish`, report)).json();
      if (token === transition.current) setView({ kind: "result", boss, mode: fightMode, report, result });
      queryClient.invalidateQueries({ queryKey: BOSSES_KEY });
      queryClient.invalidateQueries({ queryKey: ["/api/arcade/scores", boss.bounty] });
    } catch (err) {
      if (token === transition.current) setView({ kind: "result", boss, mode: fightMode, report, error: errorMessage(err) });
    }
  }, []);

  const { data: chart } = useQuery<{ bosses: ArcadeBossSummary[] }>({ queryKey: BOSSES_KEY, enabled: false });
  const controller = useGamepad(key => {
    if (board) {
      if (key.back || key.confirm) setBoard(null);
      return;
    }
    if (busy) return;
    const ports = chart?.bosses ?? [];
    if (view.kind === "card") {
      const current = ports.find(b => b.bounty === selected) ?? ports.find(b => b.unlocked) ?? ports[0];
      if (!current) return;
      if (key.next || key.previous) {
        const i = (ports.indexOf(current) + (key.next ? 1 : -1) + ports.length) % ports.length;
        select(ports[i].bounty);
      } else if (key.confirm && current.unlocked) {
        playAdventure(current.bounty);
      } else if (key.start && current.unlocked) void pick(current.bounty);
      else if (key.card && current.unlocked) setBoard(current.bounty);
    } else if (view.kind === "intro") {
      if (key.back) toCard();
      else if (key.next || key.previous) setMode(mode === "normal" ? "easy" : "normal");
      else if (key.confirm || key.start) void start(view.boss);
    } else if (view.kind === "result") {
      const next = ports.slice(routeFor(view.boss.bounty).frame + 1).find(b => b.unlocked);
      if (key.back) toCard();
      else if (key.card) setBoard(view.boss.bounty);
      else if (key.confirm && view.result && view.report.defeated && next) void pick(next.bounty);
      else if (key.start && (view.result || view.error)) void start(view.boss);
    }
  }, undefined, view.kind !== "fight");

  if (view.kind === "fight") {
    return <Fight act={Math.max(0,act)} onAct={setAct} key={view.run.id} view={view} onOver={(r) => finish(view.boss, view.run, view.mode, r)} onLeave={toCard} />;
  }

  return (
    <div className="arcade-page">
      <SceneBackdrop src={view.kind === "card" ? "./scenes/hub-cover.webp" : view.boss.scene} />
      <header className="arcade-top">
        <BackButton />
      </header>
      {view.kind === "card" && (
        <FightCard selected={selected} select={select} mode={mode} onMode={setMode} onPick={pick} onBoard={setBoard} busy={busy} problem={problem} />
      )}
      {view.kind === "intro" && (
        <Intro boss={view.boss} mode={mode} onMode={setMode} onStart={() => start(view.boss)} onBack={toCard} busy={busy !== null} problem={problem} />
      )}
      {view.kind === "result" && (
        <Result
          view={view}
          onNext={pick}
          onAgain={() => start(view.boss)}
          onBoard={() => setBoard(view.boss.bounty)}
          onCard={toCard}
          busy={busy !== null}
          problem={problem}
        />
      )}
      {controller && <p className="arcade-keys">{
        board ? "Right button to close" : view.kind === "card" ? "D-pad to select · Bottom for adventure · Start for ranked chase · Left for scores"
        : view.kind === "intro" ? "D-pad for difficulty · Start to fight · Right button for map"
        : (view.report.defeated ? "Bottom button for next unlocked episode · " : "") + "Start to retry · Right button for map"}</p>}
      {board && <BoardSheet bounty={board} onClose={() => setBoard(null)} />}
    </div>
  );
}

// --- The fight card: every bout, in contract order ------------------------------------

function FightCard({
  selected, select, mode,
  onMode,
  onPick,
  onBoard,
  busy,
  problem,
}: {
  selected?: string;
  select: (id: string) => void;
  mode: ArcadeMode;
  onMode: (m: ArcadeMode) => void;
  onPick: (bounty: string) => void;
  onBoard: (bounty: string) => void;
  busy: string | null;
  problem: string | null;
}) {
  const { data, isPending, isError, refetch } = useQuery<{ bosses: ArcadeBossSummary[] }>({ queryKey: BOSSES_KEY });
  const bosses = data?.bosses ?? [];
  const current = bosses.find(b => b.bounty === selected) ?? bosses.find(b => b.unlocked) ?? bosses[0];
  const route = current && routeFor(current.bounty);
  const points = [[19,67], [23,28], [50,49], [73,22], [79,69]];
  return (
    <main className="serial-map rise-in" data-testid="screen-arcade">
      <div className="star-chart">
        <h1 className="pulp-title">Arcade</h1>
        <svg viewBox="0 0 100 100" aria-hidden>
          <path d="M19 67 Q4 44 23 28 Q41 20 73 22 Q96 40 79 69 M19 67 Q38 78 50 49 Q53 31 73 22" />
        </svg>
        {bosses.map((b,i) => (
          <button key={b.bounty} className="star-port" data-testid={"bout-"+b.bounty}
            style={{ left: points[i][0]+"%", top: points[i][1]+"%" }}
            aria-pressed={current === b} onClick={() => select(b.bounty)}>
            <span className="port-art">
              <span style={{backgroundPositionX: routeFor(b.bounty).frame*2/9*100+"%"}} />
            </span>
            <span className="port-name pulp-title">{i+1} · {i ? BOUNTIES[i].planet : "Luna"}</span>
            {!b.unlocked && <span className="port-lock">Locked</span>}
          </button>
        ))}
      </div>
      <section className="route-bill" aria-live="polite">
        {isError && !current ? <button className="retro-btn" onClick={() => refetch()}>Reload the map</button>
          : isPending || !current ? <p>Charting the course…</p> : <>
          <div className="bill-art">
            <ArtImage src={BOUNTIES[route.frame].locations![0].image} alt="" eager />
            <span className="bill-crew" style={{backgroundPositionX: (route.frame*2+1)/9*100+"%"}} />
          </div>
          <p className="marker-text">Episode {route.frame + 1} of {bosses.length}</p>
          <h2 className="pulp-title">{route.title}</h2>
          {current.unlocked ? <>
            {current.bounty === "red-sands"
              ? <p>Follow the stolen rain from the farm to the 2:10 express. Turn <strong>{current.name}’s</strong> stamp against him.</p>
              : <p>{introductions[current.bounty]} <strong>{current.name}</strong>.</p>}
            <p className="route-best">{current.best !== undefined ? "Best score · "+current.best.toLocaleString() : "Two stops & a showdown"}</p>
            <ModeSwitch mode={mode} onMode={onMode} />
            <div className="arcade-row">
              <button className="retro-btn gold" onClick={() => playAdventure(current.bounty)}
                data-testid={current.bounty === "red-sands" ? "button-mars-adventure" : "button-adventure-" + current.bounty} disabled={busy !== null}>Play adventure</button>
              <button className="retro-btn" onClick={() => onPick(current.bounty)} disabled={busy !== null}
                data-testid={"button-fight-"+current.bounty}>{busy ? "Loading…" : "Ranked chase"}</button>
              <button className="retro-btn teal" onClick={() => onBoard(current.bounty)} data-testid={"button-board-"+current.bounty}>Board</button>
            </div>
          </> : <>
            <p>Close <strong>{titleOf(current.bounty)}</strong> to unlock this episode.</p>
            <Link href="/bounties" className="retro-btn teal">Bounty Office</Link>
          </>}
        </>}
        {problem && <p role="alert">{problem}</p>}
      </section>
    </main>
  );
}

function FaceOff({ boss, result }: { boss: ArcadeBoss; result?: boolean }) {
  return <div className="serial-duo" aria-hidden>
    <ArtImage src={boss.scene} alt="" eager />
    {result === undefined
      ? <span className="bill-crew" style={{backgroundPositionX: routeFor(boss.bounty).frame*2/9*100+"%"}} />
      : <span className="bill-hunter" style={{backgroundPositionX: result ? "0%" : "100%"}} />}
    <span className="bill-duelist" style={{backgroundPositionX: result ? "33.3333%" : "0%", backgroundImage: "url("+API_BASE+"/api/art/boss/"+boss.bounty+"/duel.webp)"}} />
  </div>;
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
  const startButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // The map can leave a phone scrolled to the lower ports. Show the
    // artwork first while keeping Enter available on the keyboard.
    window.scrollTo(0, 0);
    startButton.current?.focus({ preventScroll: true });
  }, []);
  return (
    <main className="fight-card programme rise-in" data-testid="screen-arcade-intro">
      <section className="programme-cover">
        <p className="programme-title pulp-title">{routeFor(boss.bounty).title}</p>
        <FaceOff boss={boss} />
        <p className="bout-number pulp-title">{BOUNTIES.find(b => b.id === boss.bounty)!.locations!.map(l => l.name).join(" → ")} → Duel</p>
        <h1 className="fight-card-title pulp-title">{boss.name}</h1>
        <p className="arcade-taunt marker-text">{boss.taunt}</p>
      </section>
      <section className="programme-play" aria-label="Fight instructions">
        <ModeSwitch mode={mode} onMode={onMode} />
        <p className="duel-tip">{boss.challenge}</p>
        <dl>
          <dt>Move</dt>
          <dd>{touch ? "Slide to run. Slide down to duck or drop." : "Arrows or WASD to run. Down to duck or drop."}</dd>
          <dt>{touch ? "Jump" : "Z"}</dt>
          <dd>Hold to reach a lift. For extra distance, jump sideways as the lift springs back or the car speeds up. Tap again in midair on a pink star to bounce. Bat a star into the crew, split a fan of shots or turn a charging rival around.</dd>
          <dt>{touch ? "Dash" : "X"}</dt>
          <dd>Dash through danger. Jump out of a ground dash for extra distance. Drop a flyer on a runner for a double.</dd>
          <dt>{touch ? "Card" : "V"}</dt>
          <dd>Land a card during a warning to stop the attack.</dd>
          {!touch && <><dt>C / P</dt><dd>C toggles automatic fire. P pauses.</dd></>}
        </dl>
        {mode === "normal" && <p className="programme-rule">Parry a whistling crew member to clear shots. In round three, two counters in a row trigger <b>“Dodge!”</b> Cards still hurt the rival but can’t stop that attack.</p>}
        <div className="arcade-row">
          <button className="retro-btn gold arcade-go" onClick={onStart} disabled={busy} ref={startButton} data-testid="button-arcade-start">
            {busy ? "Stepping in…" : "Fight!"}
          </button>
          <button className="retro-btn teal" onClick={onBack}>Back to the map</button>
        </div>
        {problem && <p className="fight-card-note" role="alert">{problem}</p>}
      </section>
    </main>
  );
}

// --- The fight ----------------------------------------------------------------------

function Fight({
  act, onAct,
  view,
  onOver,
  onLeave,
}: {
  act: number;
  onAct: (n: number) => void;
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
  const [missing, setMissing] = useState(false);
  useEffect(() => () => stopVoice(), []);
  const [lost, setLost] = useState(false);
  const touch = useCoarsePointer();
  const pauseBtn = useRef<HTMLButtonElement>(null);

  const pause = useCallback((on: boolean) => {
    if (on) stopVoice();
    controls.paused = on;
    releaseAll(controls);
    setPaused(on);
  }, [controls]);

  useEffect(() => listenToKeyboard(controls, { pause: () => pause(!controls.paused), fireToggled: setAutoFire }), [controls, pause]);
  const controller = useGamepad((key, held) => {
    if (lost) return;
    if (key.start || (paused && key.confirm)) pause(!controls.paused);
    else if (paused) {
      if (key.back) onLeave();
    } else {
      drivePad(controls,held,key);
      if (key.toggle) setAutoFire(controls.autoFire);
    }
  }, () => pause(true));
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
    onAct: (part) => {
      onAct(part);
      if (part === 2) playVoice("arcade/" + view.boss.bounty + "/call");
    },
    onArtError: () => setMissing(true),
    onMeter: setCards,
    onLost: () => {
      setLost(true);
      pause(true);
    },
  };

  if (missing) return <main className="fight-card" role="alert">
    <p>The film didn’t load. Return to the map to try again.</p>
    <button className="retro-btn" onClick={onLeave}>Route map</button>
  </main>;

  return (
    <div data-act={act} className={`arcade-fight${view.wide ? " is-wide" : ""}${touch ? " is-touch" : ""}`} data-testid="screen-arcade-fight">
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
            {controller && <p className="arcade-keys">Start to resume · Right button to leave</p>}
          </div>
        )}
      </div>
      {touch ? (
        <Pad controls={controls} cards={act === 2 ? cards : 0} autoFire={autoFire} onAutoFire={setAutoFire} />
      ) : controller ? (
        <p className="arcade-keys">Stick to run · Down to duck · Bottom button jumps · Right dashes · Left plays a card ({cards}) · Top toggles fire ({autoFire ? "on" : "off"}) · Start pauses</p>
      ) : (
        <p className="arcade-keys">
          <kbd>←</kbd> <kbd>→</kbd> run, <kbd>↓</kbd> duck/drop, <kbd>Z</kbd> jump, <kbd>X</kbd> dash, <kbd>V</kbd> card ({cards}), <kbd>C</kbd> fire{" "}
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
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const zone = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const DEAD = 10;
  const REACH = 34;

  const steer = (dx: number, dy = 0) => {
    controls.drop = dy > 21;
    controls.left = dx < -DEAD;
    controls.right = dx > DEAD;
  };
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== null) return;
    e.preventDefault();
    pointer.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    setStick({ x: e.clientX - r.left, y: e.clientY - r.top, dx: 0, dy: 0 });
    steer(0);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId || !stick) return;
    const r = e.currentTarget.getBoundingClientRect();
    const dx = Math.max(-REACH, Math.min(REACH, e.clientX - r.left - stick.x));
    const dy = Math.max(0, Math.min(REACH, e.clientY - r.top - stick.y));
    setStick({ ...stick, dx, dy });
    steer(dx, dy);
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    setStick(null);
    steer(0);
  };
  const press = (key: "jump" | "dash" | "special") => (e: React.PointerEvent) => {
    e.preventDefault();
    if (key === "jump") {
      controls.jumpHeld = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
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
        aria-label="Slide sideways to run or down to duck or drop"
        data-testid="pad-stick"
      >
        {stick ? (
          <span className="pad-stick" style={{ left: stick.x, top: stick.y }}>
            <span className="pad-knob" style={{ transform: `translate(${stick.dx}px, ${stick.dy}px)` }} />
          </span>
        ) : (
          <span className="pad-hint marker-text">Run ↔ · Duck ↓</span>
        )}
      </div>
      <div className="pad-buttons">
        <button className="pad-btn is-jump pulp-title" onPointerDown={press("jump")} onLostPointerCapture={() => { controls.jumpHeld = false; }} data-testid="pad-jump">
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
  onNext,
  view,
  onAgain,
  onBoard,
  onCard,
  busy,
  problem,
}: {
  onNext: (id: string) => void;
  view: Extract<View, { kind: "result" }>;
  onAgain: () => void;
  onBoard: () => void;
  onCard: () => void;
  busy: boolean;
  problem: string | null;
}) {
  const { boss, report, result, error } = view;
  const won = report.defeated;
  const { data } = useQuery<{ bosses: ArcadeBossSummary[] }>({ queryKey: BOSSES_KEY });
  const next = data?.bosses.slice(routeFor(boss.bounty).frame + 1).find(b => b.unlocked);
  useVoice(won ? "arcade/" + boss.bounty + "/wrap" : null);
  return (
    <main className="fight-card rise-in" data-testid="screen-arcade-result">
      <FaceOff boss={boss} result={won} />
      <p className="bout-number pulp-title">{boss.name}</p>
      <h1 className="fight-card-title pulp-title">{won ? "Knockout!" : "Downed"}</h1>
      <p className="fight-card-sub">
        {won ? boss.wrap : report.act === 2 ? boss.name+" wins in phase "+report.phase+"." : "Down at "+BOUNTIES[routeFor(boss.bounty).frame].locations![report.act].name+". Dash through the crew or jump onto a lift."}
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
        <li>Crew cleared · {report.cleared}</li>
        <li>Hits taken: {report.hitsTaken}</li>
        <li>Parries: {report.parries}</li>
        <li>Cards thrown: {report.specials}</li>
      </ul>
      <div className="arcade-row">
        {won && next && <button className="retro-btn gold" disabled={busy || !result} onClick={() => onNext(next.bounty)}>Next · {routeFor(next.bounty).title}</button>}
        <button className="retro-btn gold" onClick={onAgain} disabled={busy} autoFocus data-testid="button-arcade-again">
          {busy ? "Stepping in…" : "Fight again"}
        </button>
        <button className="retro-btn teal" onClick={onBoard} data-testid="button-arcade-board">
          Board
        </button>
        <button className="retro-btn teal" onClick={onCard} data-testid="button-arcade-card">
          Route map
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
