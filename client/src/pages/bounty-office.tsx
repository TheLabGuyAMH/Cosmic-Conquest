import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { BackButton } from "@/components/BackButton";
import { HeroArt, preloadHeroPoses } from "@/components/HeroArt";
import { StarMap } from "@/components/StarMap";
import { Scene } from "@/components/Scene";
import { SceneBackdrop } from "@/components/SceneBackdrop";
import { ArtImage } from "@/components/ArtImage";
import { InstallHint } from "@/components/InstallHint";
import { useMusic } from "@/lib/sound";
import { SterlingBroadcast, hasHeardBroadcast, markBroadcastHeard } from "@/components/SterlingBroadcast";
import { usePlayer, useLeaderboard, useUpdatePlayer, useBuyItem, errorMessage } from "@/lib/game";
import { KeepHunter } from "@/components/KeepHunter";
import { HunterHonors } from "@/components/HunterHonors";
import { BOUNTIES, SHOP_ITEMS, SUITS, SUIT_IDS, ITEMS, ownsSuit, hunterRank, rankLine, fragmentsFor, isBountyUnlocked, lockedLabel, AURELIA_INVITE_FRAGMENTS, creditsLabel, shopButtonLabel } from "@shared/game";

const INK = "hsl(25,40%,15%)";

function CreditsBadge({ credits }: { credits: number | null }) {
  return (
    <div className="visitor-ticker text-base" data-testid="text-credits">
      <span aria-hidden>💰</span> {creditsLabel(credits)}
    </div>
  );
}

function HeroCard() {
  const { data: player, isError, refetch } = usePlayer();
  const update = useUpdatePlayer();
  const changeSuit = useUpdatePlayer(); // separate state so errors show next to the right control
  const [callsign, setCallsign] = useState("");
  const ownedSuits = SUIT_IDS.filter((s) => ownsSuit(player?.owned ?? [], s));

  useEffect(() => {
    if (ownedSuits.length > 1) preloadHeroPoses(["standing"], ownedSuits);
  }, [ownedSuits.join()]);

  useEffect(() => {
    if (player) setCallsign(player.callsign);
  }, [player?.callsign]);

  if (isError && !player) {
    return (
      <p className="text-sm text-[hsl(0,65%,45%)]" role="alert" data-testid="text-hero-error">
        Couldn't load your hunter.{" "}
        <button className="underline" onClick={() => refetch()}>Try again</button>
      </p>
    );
  }
  if (!player) return <div className="comic-panel bg-[hsl(38,35%,88%)] p-6 h-full animate-pulse" />;

  const trimmed = callsign.trim();

  return (
    <section className="comic-panel bg-[hsl(38,35%,88%)] p-4 flex flex-col items-center" data-testid="panel-hero">
      <HeroArt pose="standing" suit={player.suit} className="w-36 h-auto drop-shadow-lg" />
      <p className="pulp-title text-lg mt-1 text-center" style={{ color: INK }} data-testid="text-hero-callsign">
        {player.callsign}
        <HunterHonors starred={player.owned.includes("guild-star")} cleanCount={player.cleanBounties.length} />
      </p>
      <RankBadge bounties={player.completedBounties.length} />
      {player.owned.includes("raygun") && (
        <p className="marker-text text-xs text-[hsl(0,72%,40%)] mt-1">★ Packing the Lucky Ray-Gun. One more card in a Standoff.</p>
      )}
      {player.owned.includes("holster") && (
        <p className="marker-text text-xs text-[hsl(0,72%,40%)] mt-1">★ Hair-Trigger Holster on the hip. First card in a Standoff.</p>
      )}
      {player.owned.includes("bandana") && (
        <p className="marker-text text-xs text-[hsl(0,72%,40%)] mt-1">★ Red bandana, gold star at the collar. The painting does not change. One early shot forgiven, and one costly card in a Standoff.</p>
      )}

      {ownedSuits.length > 1 && (
        <div className="mt-3 flex items-center gap-2" role="group" aria-label="Suit" data-testid="picker-suit">
          <span className="pulp-title text-xs" style={{ color: INK }}>Suit:</span>
          {ownedSuits.map((s) => (
            <button
              key={s}
              aria-pressed={player.suit === s}
              aria-label={`${SUITS[s].name} suit`}
              title={SUITS[s].name}
              disabled={changeSuit.isPending}
              onClick={() => player.suit !== s && changeSuit.mutate({ suit: s })}
              className="w-11 h-11 rounded-full border-2 transition-transform hover:scale-110"
              style={{
                background: SUITS[s].color,
                borderColor: SUITS[s].trim,
                boxShadow: player.suit === s ? `0 0 0 3px hsl(38,35%,88%), 0 0 0 5px ${INK}` : undefined,
              }}
              data-testid={`button-suit-${s}`}
            />
          ))}
        </div>
      )}
      {player.items.length > 0 && (
        <div className="w-full mt-3 border-t-2 border-dashed border-[hsl(30,20%,68%)] pt-2" data-testid="panel-satchel">
          <p className="pulp-title text-xs" style={{ color: INK }}>🎒 Satchel</p>
          <ul className="mt-1 space-y-1">
            {player.items.map((id) => (
              <li key={id} className="text-xs text-[hsl(25,30%,25%)]" title={ITEMS[id]?.description}>
                <span className="font-semibold">{ITEMS[id]?.name ?? id}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {changeSuit.isError && (
        <p className="text-xs text-[hsl(0,65%,45%)] mt-2" role="alert">{errorMessage(changeSuit.error)}</p>
      )}

      <form
        className="w-full mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (trimmed && trimmed !== player.callsign) update.mutate({ callsign: trimmed });
        }}
      >
        <label className="sr-only" htmlFor="callsign">Callsign</label>
        <input
          id="callsign"
          value={callsign}
          maxLength={24}
          onChange={(e) => setCallsign(e.target.value)}
          className="flex-1 min-w-0 px-3 py-2 text-sm bg-[hsl(38,30%,85%)] text-[hsl(25,40%,15%)] border-2 border-[hsl(30,20%,68%)] rounded focus:border-[hsl(45,80%,48%)] focus:outline-none"
          data-testid="input-callsign"
        />
        <button
          type="submit"
          className="retro-btn text-sm"
          disabled={!trimmed || trimmed === player.callsign || update.isPending}
          data-testid="button-save-callsign"
        >
          Save
        </button>
      </form>

      {update.isError && (
        <p className="text-xs text-[hsl(0,65%,45%)] mt-2" role="alert">{errorMessage(update.error)}</p>
      )}
    </section>
  );
}

function RankBadge({ bounties }: { bounties: number }) {
  const rank = hunterRank(bounties);
  const line = rankLine(bounties, BOUNTIES.filter((b) => b.available).length);
  return (
    <div className="text-center mt-2" data-testid="text-rank">
      <p className="pulp-title text-base text-[hsl(0,72%,40%)] tracking-wider">★ {rank.title}</p>
      {line && (
        <p className="text-[11px] text-[hsl(25,15%,42%)]">{line}</p>
      )}
    </div>
  );
}

function BountyBoard() {
  const { data: player, isPending, isError, refetch } = usePlayer();
  const [, setLocation] = useLocation();
  if (isPending && !player) {
    return (
      <section className="space-y-3" data-testid="panel-bounty-board">
        <h2 className="pulp-title text-2xl text-[hsl(45,80%,55%)] tracking-wider">Wanted</h2>
        <p className="text-sm text-[hsl(38,30%,75%)] marker-text">Checking the board…</p>
      </section>
    );
  }
  if (isError && !player) {
    return (
      <section className="space-y-3" data-testid="panel-bounty-board">
        <h2 className="pulp-title text-2xl text-[hsl(45,80%,55%)] tracking-wider">Wanted</h2>
        <p className="text-sm text-[hsl(0,65%,65%)]" role="alert" data-testid="text-board-error">
          Couldn't load your hunter.{" "}
          <button className="underline" onClick={() => refetch()}>Try again</button>
        </p>
      </section>
    );
  }
  // A hunter who hasn't started or closed a case yet is pointed at the first open one.
  const fresh = player && player.completedBounties.length === 0 && player.startedBounties.length === 0;
  const firstJob = fresh
    ? BOUNTIES.find((b) => b.available && isBountyUnlocked(b, player.completedBounties, player.startedBounties))?.id
    : undefined;
  return (
    <section className="space-y-3" data-testid="panel-bounty-board">
      <h2 className="pulp-title text-2xl text-[hsl(45,80%,55%)] tracking-wider">Wanted</h2>
      {BOUNTIES.map((b) => {
        const done = player?.completedBounties.includes(b.id);
        const open = isBountyUnlocked(b, player?.completedBounties ?? [], player?.startedBounties ?? []);
        return (
          <div
            key={b.id}
            className={`comic-panel bg-[hsl(38,35%,88%)] p-4 flex gap-4 items-start${b.id === firstJob ? " is-first-job" : ""}`}
            style={{ opacity: b.available ? 1 : 0.6 }}
            data-testid={`card-bounty-${b.id}`}
          >
            {b.id === firstJob && <span className="first-job-tag pulp-title" data-testid="tag-start-here">Start here</span>}
            <div className="starburst-badge shrink-0" style={{ width: 64, height: 64, fontSize: "0.7rem" }}>
              {b.reward}<br />CR
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs uppercase tracking-widest text-[hsl(25,15%,42%)]">{b.planet}</p>
              <h3 className="pulp-title text-lg" style={{ color: INK }}>{b.title}</h3>
              <p className="text-sm text-[hsl(25,30%,25%)] mt-1">{b.teaser}</p>
              <div className="mt-3">
                {!b.available ? (
                  <span className="marker-text text-xs text-[hsl(25,15%,42%)]">Coming soon</span>
                ) : !open ? (
                  <span className="pulp-title text-sm text-[hsl(25,15%,42%)]" data-testid={`text-locked-${b.id}`}>
                    {lockedLabel(b)}
                  </span>
                ) : (
                  <button
                    className={`retro-btn text-sm ${done ? "teal" : ""}`}
                    data-testid={`button-take-${b.id}`}
                    onClick={() => setLocation(`/bounty/${b.id}`)}
                  >
                    {done ? "✓ Collected — open" : "Take the job"}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}

// The places from the old front page, now somewhere to wander between jobs.
const AROUND_TOWN = [
  { path: "/voyages", name: "Cosmic Voyages", art: "./scenes/voyages-scene.webp", line: "The travel bureau, with posters for the open contracts." },
  { path: "/expo", name: "The Atomic Expo", art: "./scenes/expo-scene.webp", line: "The World's Fair of Tomorrow. The Heart of Luna was stolen here." },
  { path: "/diner", name: "Astro Diner", art: "./scenes/diner-scene.webp", line: "Cookie's diner, on the Luna job. Rocket burgers and moon malts." },
];

function AroundTown() {
  return (
    <section data-testid="panel-around-town">
      <h2 className="pulp-title text-2xl text-[hsl(45,80%,55%)] tracking-wider">Around town</h2>
      <p className="marker-text text-xs text-[hsl(38,30%,70%)] mt-1">Off duty? Have a look around between jobs.</p>
      <div className="grid gap-3 mt-3 sm:grid-cols-3">
        {AROUND_TOWN.map((p) => (
          <Link key={p.path} href={p.path} className="town-card comic-panel" data-testid={`link-town-${p.path.slice(1)}`}>
            <ArtImage src={p.art} alt="" className="town-card-art" imgClassName="town-card-img" />
            <span className="town-card-text">
              <span className="pulp-title town-card-name">{p.name}</span>
              <span className="town-card-line">{p.line}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

// Aurelia, the private planet of the rich: invitation only.
function AureliaCard() {
  const { data: player } = usePlayer();
  const held = player ? fragmentsFor(player.completedBounties).length : 0;
  const invited = held >= AURELIA_INVITE_FRAGMENTS;
  const have = Math.min(held, AURELIA_INVITE_FRAGMENTS);
  return (
    <section data-testid="panel-aurelia">
      <h2 className="pulp-title text-2xl text-[hsl(45,80%,55%)] tracking-wider">Aurelia</h2>
      <div className="comic-panel mt-3 overflow-hidden" style={{ background: "hsl(245,45%,16%)" }}>
        <ArtImage
          src="./game/aurelia-gates.webp"
          alt="The golden Art Deco gates of Aurelia, guarded by robot doormen"
          className="w-full aspect-[3/2]"
          imgClassName="object-cover"
        />
        <div className="p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[hsl(240,20%,85%)] flex-1 min-w-[14rem]">
            {!player
              ? "The private planet where Aurora Sterling's world lives in style."
              : invited
              ? "✉ An engraved invitation has arrived. The private planet of the solar system's finest is expecting you."
              : `The private planet where Aurora Sterling's world lives in style. Hunters are admitted by invitation only: recover ${AURELIA_INVITE_FRAGMENTS} pieces of her star map to earn yours (you hold ${have}).`}
          </p>
          {!player ? null : invited ? (
            <Link href="/aurelia" className="retro-btn gold" data-testid="button-enter-aurelia">✦ Enter Aurelia</Link>
          ) : (
            <span className="pulp-title text-sm text-[hsl(45,80%,60%)]" data-testid="text-aurelia-locked">
              Invitation only · {have}/{AURELIA_INVITE_FRAGMENTS}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

function Shop() {
  const { data: player, isError, refetch } = usePlayer();
  const buy = useBuyItem();
  const profileError = isError && !player;
  return (
    <section data-testid="panel-shop">
      <h2 className="pulp-title text-2xl text-[hsl(45,80%,55%)] tracking-wider">Outfitters</h2>
      <div className="grid sm:grid-cols-2 gap-3 mt-3">
        {SHOP_ITEMS.map((item) => {
          const owned = player?.owned.includes(item.id) ?? false;
          const affordable = (player?.credits ?? 0) >= item.price;
          return (
            <div
              key={item.id}
              className="comic-panel bg-[hsl(38,35%,88%)] p-3 flex flex-col"
              style={{ opacity: item.comingSoon ? 0.6 : 1 }}
              data-testid={`card-shop-${item.id}`}
            >
              <div className="flex justify-between items-baseline gap-2">
                <h3 className="pulp-title text-base" style={{ color: INK }}>{item.name}</h3>
                <span className="pulp-title text-sm text-[hsl(0,72%,42%)] shrink-0">{item.price} CR</span>
              </div>
              <p className="text-xs text-[hsl(25,30%,30%)] mt-1 flex-1">{item.description}</p>
              <button
                className="retro-btn gold text-sm mt-2 self-start disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={profileError ? buy.isPending : !player || item.comingSoon || owned || !affordable || buy.isPending}
                onClick={() => profileError ? refetch() : buy.mutate(item.id)}
                data-testid={`button-buy-${item.id}`}
              >
                {shopButtonLabel({
                  comingSoon: !!item.comingSoon,
                  playerReady: !!player,
                  profileError,
                  owned,
                  affordable,
                })}
              </button>
            </div>
          );
        })}
      </div>
      {buy.isError && <p className="text-sm text-[hsl(0,65%,60%)] mt-2" role="alert">{errorMessage(buy.error)}</p>}
    </section>
  );
}

function Leaderboard() {
  const { data: board = [], isError, refetch, isPending } = useLeaderboard();
  return (
    <section className="comic-panel bg-[hsl(38,35%,88%)] p-4" data-testid="panel-leaderboard">
      <h2 className="pulp-title text-xl tracking-wider" style={{ color: INK }}>Top Hunters</h2>
      {isError && board.length === 0 ? (
        <p className="text-sm text-[hsl(0,65%,45%)] mt-2" role="alert" data-testid="text-leaderboard-error">
          Couldn't load the board.{" "}
          <button className="underline" onClick={() => refetch()}>Try again</button>
        </p>
      ) : isPending && board.length === 0 ? (
        <p className="text-sm text-[hsl(25,15%,42%)] mt-2 marker-text">Checking the board…</p>
      ) : board.length === 0 ? (
        <p className="text-sm text-[hsl(25,15%,42%)] mt-2 marker-text">No bounties collected yet. Be the first!</p>
      ) : (
        <ol className="mt-2 space-y-1">
          {board.map((e, i) => (
            <li key={`${e.callsign}-${i}`} className="flex justify-between text-sm" style={{ color: INK }}>
              <span>
                <span className="pulp-title mr-2">{i + 1}.</span>{e.callsign}
                <HunterHonors starred={e.starred} cleanCount={e.cleanCount} />
                <span className="text-[10px] uppercase tracking-wider text-[hsl(25,15%,42%)] ml-1">{hunterRank(e.bounties).title}</span>
              </span>
              <span className="pulp-title">{e.earned.toLocaleString()} CR</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default function BountyOffice() {
  const { data: player, isError, refetch } = usePlayer();
  const profileMissing = isError && !player;
  useMusic("office");
  // New hunters hear Aurora Sterling's broadcast once; the desk radio replays it.
  const [broadcast, setBroadcast] = useState(() => !hasHeardBroadcast());
  const closeBroadcast = useCallback(() => {
    markBroadcastHeard();
    setBroadcast(false);
  }, []);
  return (
    <div className="game-page">
      <SceneBackdrop src="./game/bounty-office-no-hero.webp" />
      <header className="game-header">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <BackButton />
          <h1 className="pulp-title text-xl md:text-2xl text-[hsl(45,80%,58%)] tracking-wider">Bounty Office</h1>
          {profileMissing ? (
            <button
              type="button"
              className="visitor-ticker text-base"
              onClick={() => refetch()}
              aria-label="Hunter profile did not load. Try again"
              data-testid="button-retry-credits"
            >
              {creditsLabel(null, true)}
            </button>
          ) : (
            <CreditsBadge credits={player ? player.credits : null} />
          )}
        </div>
      </header>

      <section className="max-w-5xl mx-auto px-4 game-main" aria-label="The office">
        <div className="bleed rise-in">
          <Scene
            src="./game/bounty-office-no-hero.webp"
            alt="The Bounty Office on a Moon outpost: a cork board of wanted posters, a desk with a radio, and Saturn through the porthole"
            testId="scene-bounty-office"
            focus={0.62}
            maxHeight={430}
          >
            <button
              className="hotspot"
              style={{ top: "57%", left: "70%", width: "16%", height: "17%" }}
              onClick={() => setBroadcast(true)}
              aria-label="Play Aurora Sterling's broadcast on the radio"
              title="Aurora Sterling's broadcast"
              data-testid="hotspot-radio"
            >
              <span className="hotspot-indicator" style={{ top: "55%", left: "50%" }} />
            </button>
          </Scene>
        </div>
        <p className="marker-text text-xs text-center text-[hsl(38,30%,72%)] mt-2">
          📻 Tap the radio to hear Aurora Sterling's last broadcast
        </p>
        <InstallHint />
      </section>

      <main className="max-w-5xl mx-auto px-4 pt-6 grid md:grid-cols-[280px_1fr] gap-6">
        {/* Jobs first (phones, screen readers); on desktop the hunter's card sits on the left. */}
        <div className="space-y-8 md:order-2">
          <BountyBoard />
          <StarMap />
          <AureliaCard />
          <Shop />
          <AroundTown />
        </div>
        <div className="space-y-6 md:order-1">
          <HeroCard />
          <KeepHunter />
          <Leaderboard />
        </div>
      </main>

      {broadcast && <SterlingBroadcast onClose={closeBroadcast} />}
    </div>
  );
}
