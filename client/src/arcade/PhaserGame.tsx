import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { arenaFor } from "./sim";
import { FightScene, RENDER_SCALE, type FightOptions } from "./FightScene";

// The arena, as a React component. Phaser draws into this box; the page talks to the
// fight through `FightOptions` (the shared controls and the callbacks), never through
// Phaser itself. The fight starts when this mounts and is torn down when it unmounts.
export function PhaserGame({ options, className }: { options: FightOptions; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  // The options of the fight being played; a change of options does not restart it
  const opts = useRef(options);
  opts.current = options;

  useEffect(() => {
    const parent = box.current;
    if (!parent) return;
    let game: Phaser.Game | null = null;
    let cancelled = false;
    const arena = arenaFor(opts.current.wide);
    // The lettering is drawn into the arena, so wait for the game's fonts (briefly)
    const fonts = Promise.race([
      Promise.all([document.fonts.load("20px Bangers"), document.fonts.load("16px 'Permanent Marker'")]),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]).catch(() => undefined);
    fonts.then(() => {
      if (cancelled) return;
      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent,
        width: arena.width * RENDER_SCALE,
        height: arena.height * RENDER_SCALE,
        backgroundColor: "#3a2a1c",
        banner: false,
        // The page handles the keys and the touch pad; Phaser only draws
        input: { keyboard: false, mouse: false, touch: false, gamepad: false },
        audio: { noAudio: true },
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
        scene: [
          new FightScene({
            ...opts.current,
            onOver: (r) => opts.current.onOver(r),
            onAct: (n) => opts.current.onAct(n),
            onMeter: (n) => opts.current.onMeter(n),
            onLost: () => opts.current.onLost(),
          }),
        ],
      });
    });
    return () => {
      cancelled = true;
      game?.destroy(true);
    };
  }, []);

  return <div ref={box} className={className} data-testid="arcade-arena" />;
}
