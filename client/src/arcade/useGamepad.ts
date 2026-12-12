import { useEffect, useRef, useState } from "react";
import { readPad, edges, type PadState } from "./gamepad";

export function useGamepad(
  act: (press: ReturnType<typeof edges>, held: PadState) => void,
  unplug?: () => void,
  enabled = true,
) {
  const [connected, setConnected] = useState(false);
  const listener = useRef({ act, unplug });
  listener.current = { act, unplug };
  useEffect(() => {
    if (!enabled || !navigator.getGamepads) return;
    let last: PadState | undefined;
    let index: number | undefined;
    let request: number;
    const poll = () => {
      // Embedded browsers can deny gamepad access. Leave keys and touch live.
      let pads;
      try { pads = navigator.getGamepads(); } catch { return; }
      const pad = index === undefined ? pads.find(p => p?.connected && p.mapping === "standard") : pads[index];
      if (!pad?.connected || pad.mapping !== "standard") {
        if (index !== undefined) {
          listener.current.unplug?.();
          setConnected(false);
          index = undefined;
          last = undefined;
        }
      } else {
        if (index === undefined) setConnected(true);
        index = pad.index;
        const now = readPad(pad);
        if (!document.hidden && last) listener.current.act(edges(now,last),now);
        last = document.hidden ? undefined : now;
      }
      request = requestAnimationFrame(poll);
    };
    request = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(request);
  }, [enabled]);
  return connected;
}
