import { Newsreel, type Feature } from "@/components/Newsreel";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import type { PublicVisitor as Visitor } from "@shared/schema";
import {
  BOUNTIES,
  HOST_LINES,
  chartLine,
  fragmentsFor,
  hasPlayed,
  hubBadgeState,
  hunterRank,
  tickerLines,
  type HostLine,
  type WireEntry,
} from "@shared/game";
import { usePlayer, useLeaderboard } from "@/lib/game";
import { FEED_REFRESH_MS } from "@/lib/queryClient";
import { useMusic, useSound, useVoice, setSoundOn, playVoice, stopVoice } from "@/lib/sound";
import { introSeen, markIntroSeen, markOnboarded, hasHunter } from "@/lib/onboarding";
import { SterlingBroadcast, markBroadcastHeard } from "@/components/SterlingBroadcast";
import { HunterLicense } from "@/components/HunterLicense";
import { HowToPlay } from "@/components/HowToPlay";
import { Sheet } from "@/components/Sheet";
import { ArtImage } from "@/components/ArtImage";
import { SceneBackdrop } from "@/components/SceneBackdrop";
import { RestoreHunter } from "@/components/KeepHunter";
import { HunterHonors } from "@/components/HunterHonors";
import { useMyParties } from "@/lib/party";
import { PARTY_REQUIRES } from "@shared/party";

// The front of the game, hosted by the radio announcer:
//   first launch: turn on the radio > the announcer's intro > start menu
//   Start: sign your hunter's license > Aurora Sterling's broadcast > how to play > Bounty Office
//   returning hunters: start menu > Continue > Bounty Office
type Stage = "gate" | "intro" | "menu" | "license" | "story" | "howto" | "guide";

// Screens opened from the menu share one extra history entry, so the phone's back
// button (or back gesture) returns to the menu instead of leaving the game.
const shown = new Set<Feature>();
const OPENED = "ccTitleOpened";
const openedEntry = () => (history.state as Record<string, unknown> | null)?.[OPENED] === true;

export default function Title() {
  const [stage, setStage] = useState<Stage>(() => (introSeen() ? "menu" : "gate"));
  const [reel, setReel] = useState<Feature | "preview" | null>(null);
  const [codeSheet, setCodeSheet] = useState(false);
  const [, navigate] = useLocation();
  // The theme starts with the radio: the "Turn on the radio" tap is what lets phones play it
  useMusic(stage === "gate" ? null : reel === "office" ? "office" : reel === "party" ? "investigate" : reel ? "encore-preview" : "hub");

  useEffect(() => {
    const onBack = () => { setReel(null); setStage((s) => (s === "gate" || s === "intro" ? s : "menu")); };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

  const open = (next: Stage) => {
    if (!openedEntry()) history.pushState({ [OPENED]: true }, "");
    setStage(next);
  };
  const toMenu = () => (openedEntry() ? history.back() : setStage("menu"));
  const endIntro = useCallback(() => {
    markIntroSeen();
    setStage("menu");
  }, []);
  const launch = (feature: Feature) => {
    navigate(feature === "office" ? "/bounties" : "/" + feature, { replace: openedEntry() });
  };
  const roll = (feature: Feature) => {
    if (shown.has(feature)) launch(feature);
    else {
      shown.add(feature);
      setReel(feature);
    }
  };
  if (reel) return <Newsreel feature={reel === "preview" ? "arcade" : reel}
    onDone={() => reel === "preview" ? setReel(null) : launch(reel)} />;
  const toOffice = () => {
    markOnboarded();
    // In place of the opening's history entry, so back from the office lands on the menu
    roll("office");
  };

  switch (stage) {
    case "gate":
      return (
        <RadioGate
          onTune={(withSound) => {
            setSoundOn(withSound); // during the tap, so browsers allow the sound
            setStage("intro");
          }}
        />
      );
    case "intro":
      return <RadioIntro onDone={endIntro} />;
    case "license":
      return (
        <div className="title-screen">
          <SceneBackdrop src="./game/bounty-office-no-hero.webp" />
          <BackToMenu onClick={toMenu} />
          <HunterLicense onDone={() => setStage("story")} onHaveCode={() => setCodeSheet(true)} />
          {codeSheet && <HunterCodeSheet onClose={() => setCodeSheet(false)} />}
        </div>
      );
    case "story":
      return <Story onBack={toMenu} onDone={() => setStage("howto")} />;
    case "howto":
      return (
        <div className="title-screen">
          <HowToPlay finishLabel="Open the Bounty Office" onFinish={toOffice} onLeave={toOffice} leaveLabel="Skip" />
        </div>
      );
    case "guide":
      return (
        <div className="title-screen">
          <HowToPlay finishLabel="Back to the menu" onFinish={toMenu} onLeave={toMenu} leaveLabel="Close" />
        </div>
      );
    default:
      return (
        <StartMenu
          onStart={() => open("license")}
          onContinue={() => roll("office")} onMode={roll} onPreview={() => setReel("preview")}
          onGuide={() => open("guide")}
        />
      );
  }
}

function BackToMenu({ onClick }: { onClick: () => void }) {
  return (
    <button className="title-skip" onClick={onClick} data-testid="button-back-to-menu">
      Back
    </button>
  );
}

// --- The radio -----------------------------------------------------------------

function RadioSet({ on }: { on: boolean }) {
  return (
    <div className="radio-set" aria-hidden>
      <div className={`radio-dial${on ? " is-on" : ""}`}>
        <div className="radio-scale">
          {[55, 60, 70, 80, 100, 120, 140, 160].map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>
        <div className="radio-needle" />
      </div>
      <div className="radio-grille">
        <span className="radio-knob" />
        <span className="radio-knob" />
      </div>
    </div>
  );
}

function RadioGate({ onTune }: { onTune: (withSound: boolean) => void }) {
  return (
    <section className="radio-night" aria-label="Cosmic Conquest" data-testid="screen-radio-gate">
      <RadioSet on={false} />
      <div className="gate-actions">
        <button className="retro-btn gold gate-on" onClick={() => onTune(true)} autoFocus data-testid="button-radio-on">
          Turn on the radio
        </button>
        <button className="gate-quiet" onClick={() => onTune(false)} data-testid="button-radio-quiet">
          Play without sound
        </button>
      </div>
    </section>
  );
}

// How long a line stays up when there's no voice to wait for: time to read it.
const readMs = (text: string) => Math.max(2600, 1200 + text.length * 45);
// The longest a line waits for its voice (a stalled download mustn't hold the show)
const capMs = (text: string) => readMs(text) + 6000;

// One beat of the intro: show the line, play the host's voice, and move on once both
// the reading time has passed and the voice has finished (or never came).
function useHostBeat(id: HostLine, onDone: () => void) {
  const { on } = useSound();
  const done = useRef(onDone);
  done.current = onDone;
  // When the line went up, so turning sound on or off mid-line doesn't restart its clock
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = Date.now();
  }, [id]);
  useEffect(() => {
    const elapsed = Date.now() - shownAt.current;
    let voiceOver = !on;
    let timeOver = false;
    let finished = false;
    const finish = () => {
      if (voiceOver && timeOver && !finished) {
        finished = true;
        done.current();
      }
    };
    const timer = setTimeout(() => {
      timeOver = true;
      finish();
    }, readMs(HOST_LINES[id]) - elapsed);
    if (on) {
      playVoice(`host/${id}`, () => {
        voiceOver = true;
        finish();
      });
    }
    const cap = setTimeout(() => {
      voiceOver = timeOver = true;
      finish();
    }, capMs(HOST_LINES[id]) - elapsed);
    return () => {
      clearTimeout(timer);
      clearTimeout(cap);
      stopVoice();
    };
  }, [id, on]);
}

const INTRO: HostLine[] = ["intro-tune", "intro-title", "intro-tagline"];

function Beat({ id, onDone }: { id: HostLine; onDone: () => void }) {
  useHostBeat(id, onDone);
  return null;
}

// What the announcer says, for screen readers: one region that stays put while its
// words change (a brand-new region each line wouldn't be read out).
function Spoken({ text }: { text: string }) {
  return (
    <p className="sr-only" aria-live="polite">
      {text}
    </p>
  );
}

function RadioIntro({ onDone }: { onDone: () => void }) {
  const [beat, setBeat] = useState(0);
  const next = useCallback(() => setBeat((b) => b + 1), []);

  useEffect(() => {
    if (beat >= INTRO.length) onDone();
  }, [beat, onDone]);

  const id = INTRO[Math.min(beat, INTRO.length - 1)];
  return (
    <section className="radio-night" aria-label="Intro" data-testid="screen-intro">
      <button className="title-skip" onClick={onDone} data-testid="button-skip-intro">
        Skip intro
      </button>
      {beat < INTRO.length && <Beat key={id} id={id} onDone={next} />}
      <Spoken text={HOST_LINES[id]} />
      {beat === 0 ? (
        <>
          <RadioSet on />
          <p key={id} className="host-caption rise-in" aria-hidden>“{HOST_LINES[id]}”</p>
        </>
      ) : (
        <div className="title-card">
          <p className="title-presents">Sterling Atomic presents</p>
          <h1 className="title-logo">
            <span>Cosmic</span> <span>Conquest</span>
          </h1>
          <p className={`host-caption${beat >= 2 ? " rise-in" : " is-hidden"}`} aria-hidden>
            {beat >= 2 ? `“${HOST_LINES["intro-tagline"]}”` : ""}
          </p>
        </div>
      )}
    </section>
  );
}

// --- Start menu -------------------------------------------------------------------

function StartMenu({ onStart, onContinue, onGuide, onMode, onPreview }: { onMode: (feature: Feature) => void; onPreview: () => void; onStart: () => void; onContinue: () => void; onGuide: () => void }) {
  const { data: player, isLoading, isError, refetch, isFetching } = usePlayer();
  const [sheet, setSheet] = useState<"board" | "code" | null>(null);
  const returning = hasHunter(player);
  const badge = hubBadgeState(player ?? null, isError, BOUNTIES);

  return (
    <section className="title-screen menu" aria-label="Start menu" data-testid="screen-menu">
      <SceneBackdrop src="./scenes/hub-cover.webp" />
      <div className="menu-cover rise-in">
        <ArtImage
          src="./scenes/hub-cover.webp"
          alt="Cosmic Conquest, Thrilling Tales of the Future: a 25-cent pulp magazine cover with a rocket, a city of tomorrow and a robot waitress"
          className="menu-cover-art"
          imgClassName="menu-cover-img"
          eager
        />
        <JobsBadge badge={badge} onRetry={() => refetch()} />
      </div>
      <Ticker />
      <nav className="menu-actions" aria-label="Menu">
        {returning && player && (
          <div className="menu-dispatch" data-testid="panel-hunter-dispatch">
            <p className="menu-welcome marker-text">
              Welcome back, {player.callsign}
              <HunterHonors starred={player.owned.includes("guild-star")} cleanCount={player.cleanBounties.length} />
            </p>
            {hasPlayed(player) && (
              <p className="menu-standing" data-testid="text-hunter-status">
                {hunterRank(player.completedBounties.length).title}, {player.credits.toLocaleString()} CR,{" "}
                {chartLine(fragmentsFor(player.completedBounties).length)}
              </p>
            )}
          </div>
        )}
        {isError && !player ? (
          // Without the profile we can't tell a new hunter from a returning one, and
          // signing up now could rename someone who has played before
          <>
            <p className="menu-welcome marker-text" role="alert">The signal's down. Check your connection.</p>
            <button
              className="retro-btn gold menu-primary"
              onClick={() => refetch()}
              disabled={isFetching}
              data-testid="button-retry"
            >
              {isFetching ? "Tuning in…" : "Try again"}
            </button>
          </>
        ) : (
          <button
            className="retro-btn gold menu-primary"
            onClick={returning ? onContinue : onStart}
            disabled={isLoading || !player}
            data-testid={returning ? "button-continue" : "button-start"}
          >
            {isLoading || !player ? "Tuning in…" : returning ? "Continue" : "Start"}
          </button>
        )}
        <div className="menu-secondary">
          <button className="retro-btn teal" onClick={onGuide} data-testid="button-how-to-play">
            How to play
          </button>
          <button className="retro-btn teal" onClick={() => setSheet("board")} data-testid="button-top-hunters">
            Top hunters
          </button>
          <ArcadeButton play={() => onMode("arcade")} closed={player?.completedBounties.length ?? 0} />
          <PartyButton play={() => onMode("party")} canPlay={!!player?.completedBounties.includes(PARTY_REQUIRES)} />
        </div>
        {player && !returning && (
          <button className="menu-code-link" onClick={() => setSheet("code")} data-testid="button-have-code">
            Played on another device? Bring your hunter here
          </button>
        )}
        <button className="menu-code-link" data-testid="arcade-trailer" onClick={onPreview}>▶ Watch the Arcade trailer</button>
        <p className="menu-tagline marker-text">The future isn't what it used to be</p>
      </nav>
      {sheet === "board" && (
        <Sheet title="Top hunters" onClose={() => setSheet(null)} testId="sheet-top-hunters">
          <TopHunters />
        </Sheet>
      )}
      {sheet === "code" && <HunterCodeSheet onClose={() => setSheet(null)} />}
    </section>
  );
}

// The arcade, opened by closing a first case (its villain is the first boss).
function ArcadeButton({ closed, play }: { play: () => void; closed: number }) {
  if (closed === 0) {
    return (
      <button className="retro-btn teal menu-arcade is-locked" disabled aria-describedby="arcade-locked" data-testid="button-arcade">
        Arcade
        <span id="arcade-locked" className="menu-arcade-note">Close a case to face its villain</span>
      </button>
    );
  }
  return (
    <button className="retro-btn menu-arcade" onClick={play} data-testid="button-arcade">
      Arcade
    </button>
  );
}

// Play with friends, opened by closing the first case. Says so when a party is
// waiting on this hunter.
function PartyButton({ canPlay, play }: { play: () => void; canPlay: boolean }) {
  const { data } = useMyParties(canPlay);
  const waiting = data?.parties.filter((p) => p.yourTurn).length ?? 0;
  if (!canPlay) {
    return (
      <button className="retro-btn teal menu-arcade is-locked" disabled aria-describedby="party-locked" data-testid="button-party">
        Play with friends
        <span id="party-locked" className="menu-arcade-note">Close your first case to play</span>
      </button>
    );
  }
  return (
    <button className="retro-btn teal menu-arcade" onClick={play} data-testid="button-party">
      Play with friends
      {waiting > 0 && (
        <span className="menu-party-turn" data-testid="text-party-waiting">
          {waiting === 1 ? "Your turn" : `Your turn in ${waiting} parties`}
        </span>
      )}
    </button>
  );
}

// A hunter code from another device brings that hunter here, so a new device doesn't
// sign a license for a fresh hunter first.
function HunterCodeSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Bring your hunter here" onClose={onClose} testId="sheet-hunter-code">
      <p className="text-sm leading-snug mb-3">
        Your hunter code is in the Bounty Office on the device you played on, under "Keep your hunter".
      </p>
      <RestoreHunter label="Your hunter code" autoFocus />
    </Sheet>
  );
}

// How many jobs are open, on the cover's corner. A profile that didn't load can be retried.
function JobsBadge({ badge, onRetry }: { badge: ReturnType<typeof hubBadgeState>; onRetry: () => void }) {
  if (badge.kind === "error") {
    return (
      <button
        type="button"
        className="starburst-badge menu-badge"
        style={{ fontSize: "0.42rem" }}
        onClick={onRetry}
        aria-label="Hunter profile did not load. Try again"
        data-testid="button-retry-jobs"
      >
        ?<br />RETRY
      </button>
    );
  }
  return (
    <div
      className="starburst-badge menu-badge"
      style={{ fontSize: badge.kind === "ready" && badge.figure === "REPLAY" ? "0.42rem" : "0.55rem" }}
      data-testid="text-jobs-badge"
    >
      {badge.kind === "loading" ? <>…<br />JOBS</> : <>{badge.figure}<br />{badge.caption}</>}
    </div>
  );
}

// Arrivals in the worlds and case closures from the Guild Wire, one line at a time.
function Ticker() {
  const { data: visitors, isError: visitorsError, refetch } = useQuery<Visitor[]>({
    queryKey: ["/api/visitors"],
    refetchInterval: FEED_REFRESH_MS,
  });
  // A failed wire just leaves the arrivals; it is decoration, not a blocker.
  const { data: wire } = useQuery<WireEntry[]>({ queryKey: ["/api/wire"], refetchInterval: 30000 });
  const lines = useMemo(
    () => tickerLines(wire ?? [], (visitors ?? []).slice(0, 5).map((v) => `${v.visitorName} ${v.action} ${v.world}`)),
    [visitors, wire],
  );
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (lines.length <= 1) return;
    let swap: ReturnType<typeof setTimeout> | undefined;
    const timer = setInterval(() => {
      setVisible(false);
      swap = setTimeout(() => {
        setIndex((prev) => (prev + 1) % lines.length);
        setVisible(true);
      }, 400);
    }, 3000);
    return () => {
      clearInterval(timer);
      clearTimeout(swap);
    };
  }, [lines.length]);

  if (visitorsError && !visitors) {
    return (
      <p className="menu-ticker-error" role="alert" data-testid="text-feed-error">
        Couldn't load the arrivals. <button className="underline min-h-11" onClick={() => refetch()}>Try again</button>
      </p>
    );
  }
  if (lines.length === 0) {
    return (
      <div className="visitor-ticker menu-ticker" data-testid="text-visitor-ticker">
        <span className="inline-block w-2 h-2 rounded-full bg-[hsl(38,20%,45%)]" />
        No visitors yet. Be the first explorer!
      </div>
    );
  }
  return (
    <div className="visitor-ticker menu-ticker" data-testid="text-visitor-ticker">
      <span className="inline-block w-2 h-2 rounded-full bg-[hsl(120,60%,50%)] animate-pulse" />
      <span style={{ transition: "opacity 0.4s ease", opacity: visible ? 1 : 0 }}>{lines[index % lines.length]}</span>
    </div>
  );
}

function TopHunters() {
  const { data, isPending, isError, refetch } = useLeaderboard();
  const board = data ?? [];
  if (isError && board.length === 0) {
    return (
      <p className="text-sm" role="alert" data-testid="text-leaderboard-error">
        Couldn't load the board.{" "}
        <button className="underline min-h-11" onClick={() => refetch()}>Try again</button>
      </p>
    );
  }
  if (isPending && board.length === 0) return <p className="text-sm marker-text">Checking the board…</p>;
  if (board.length === 0) return <p className="text-sm">No bounties collected yet. The top spot is yours for the taking.</p>;
  return (
    <ol className="top-hunters">
      {board.map((e, i) => (
        <li key={`${e.callsign}-${i}`}>
          <span className="pulp-title">{i + 1}.</span>
          <span className="top-hunters-name">
            {e.callsign}
            <HunterHonors starred={e.starred} cleanCount={e.cleanCount} />
          </span>
          <span className="top-hunters-earned">{e.earned.toLocaleString()} CR</span>
        </li>
      ))}
    </ol>
  );
}

// --- The story: Aurora Sterling's broadcast, introduced by the host ------------------

function Story({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [phase, setPhase] = useState<"before" | "broadcast" | "after">("before");
  useVoice(phase === "before" ? "host/story-before" : phase === "after" ? "host/story-after" : null);
  // Stable, so the broadcast doesn't pull focus back to itself when it re-renders
  const heard = useCallback(() => {
    markBroadcastHeard();
    setPhase("after");
  }, []);
  const line = phase === "after" ? HOST_LINES["story-after"] : HOST_LINES["story-before"];
  return (
    <section className="radio-night" aria-label="The story" data-testid="screen-story">
      {phase !== "broadcast" && <BackToMenu onClick={onBack} />}
      <RadioSet on={phase !== "before"} />
      <Spoken text={line} />
      <p key={phase === "after" ? "after" : "before"} className="host-caption rise-in" aria-hidden>
        “{line}”
      </p>
      {phase === "before" && (
        <button className="retro-btn gold" onClick={() => setPhase("broadcast")} data-testid="button-tune-in">
          Tune in
        </button>
      )}
      {phase === "after" && (
        <button className="retro-btn gold" onClick={onDone} autoFocus data-testid="button-story-continue">
          Continue
        </button>
      )}
      {phase === "broadcast" && <SterlingBroadcast onClose={heard} />}
    </section>
  );
}
