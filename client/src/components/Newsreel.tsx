import { useGamepad } from "@/arcade/useGamepad";
import { useEffect, useRef, useState } from "react";
import { playBlip } from "@/lib/sound";
import { ArtImage } from "./ArtImage";
import "./newsreel.css";

// In-engine serial shorts. These cuts can also run before a first case, so no
// culprit, testimony, or reward from the hunter's save belongs in this reel.
const cuts = {
  office: [
    ["./scenes/expo-scene.webp", "The jewel of the Expo", "Gone before sunrise."],
    ["./scenes/diner-scene.webp", "Three stories", "Somebody at the counter is lying."],
    ["./game/bounty-office-no-hero.webp", "The Bounty Office", "Bring in the truth, hunter."],
  ],
  party: [
    ["./scenes/aurelia-plaza.webp", "The gala purse", "One bag of credits vanishes."],
    ["./scenes/aurelia-guild.webp", "Trust your crew?", "One of you can plant a false clue."],
    ["./scenes/aurelia-tower.webp", "Call the vote", "Catch the thief. Find the mole."],
  ],
  arcade: [
    ["./scenes/expo-scene.webp", "Last call on Luna", "At midnight the diner bell rang all by itself. Then every malt in the place rolled out the door.", 0],
    ["./scenes/mars-depot.webp", "Special delivery", "The trail led to Mars. On the freight platform, a parcel sprouted legs and bolted.", 1],
    ["./scenes/venus-lounge.webp", "Trouble checks in", "On Venus, the desk clerk vanished into the fog. His bells took off after the hunter.", 2],
    ["./scenes/saturn-observatory.webp", "Beat the clock", "The Ring Line was due at twelve. Trouble was, all the clocks had jumped off the train.", 3],
    ["./scenes/neptune-pen.webp", "Deep trouble", "Deep below Neptune, something tapped on the glass. The hunter tapped back.", 4],
    ["./game/showdown-street.webp", "Cosmic Conquest", "Five chases. Five showdowns. And at the end of each trail, a very familiar face."],
  ],
} as const;

export type Feature = keyof typeof cuts;
export function Newsreel({ feature, onDone }: { feature: Feature; onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  const strip = cuts[feature];
  const [src, title, line, frame] = strip[index];
  const advance = () => index + 1 === strip.length ? done.current() : setIndex(index + 1);
  useGamepad(key => {
    if (key.start || key.back) done.current();
    else if (key.confirm || key.next) advance();
  }, undefined, feature === "arcade");
  useEffect(() => {
    const next = advance;
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") next();
      if (e.key === "Escape") done.current();
    };
    playBlip(index === strip.length - 1 ? "won" : "scene");
    const timer = window.setTimeout(next, feature === "arcade" ? 5900 : 3900);
    window.addEventListener("keydown", key);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", key);
    };
  }, [feature, index, strip]);
  return (
    <section className="newsreel" data-testid={"reel-"+feature} aria-label="Coming attractions">
      <article className="reel-page" key={src}>
        <div className="reel-shot">
        <ArtImage src={src} alt="" className="reel-set" eager />
        {frame !== undefined && <span className="reel-crew" style={{ backgroundPositionX: (frame*2/9)*100+"%" }} />}
        {frame === undefined && <ArtImage src="./game/hero-ready.webp" className="reel-star" alt="" eager />}
        </div>
        <div className="reel-words" aria-live="polite">
          <span className="marker-text">Spaceways Theatre</span>
          <h1 className="pulp-title">{title}</h1>
          <p>{line}</p>
          <button className="reel-next pulp-title" onClick={advance}>
            {index + 1 === strip.length ? "Finish" : "Turn page"} →</button>
        </div>
      </article>
      <button className="title-skip" onClick={onDone} data-testid="skip-reel" autoFocus>Skip film</button>
      <div className="reel-spool" aria-hidden>{strip.map((item,n) => <i key={item[0]} className={n <= index ? "lit" : ""} />)}</div>
    </section>
  );
}
