import { useEffect, useSyncExternalStore } from "react";
import { API_BASE } from "@/lib/queryClient";
import { dropVoiceOnPlayError, engineNeedsWake, musicOnVisibility, voiceOnVisibility } from "@/lib/votes";

// Background music per place, plus character voice lines. Everything starts muted;
// the player turns sound on with the button in the corner (browsers also require a
// click before any audio can play).
//
// Music volume goes through a Web Audio gain node: iPhones ignore changes to an audio
// element's own volume, so fades and ducking would do nothing there otherwise.

export type Track = "hub" | "office" | "investigate" | "showdown" | "aurelia" | "venus";

const ENABLED_KEY = "cc_sound_on";
const MUSIC_VOLUME = 0.45;
const DUCKED_VOLUME = 0.15; // music dips while someone is talking
const FADE_S = 0.7;

let enabled = readEnabled();
let available: Set<string> | null = null; // music files that exist (audio.json): "hub", "hub-2"…
let hasVoices = false;
let wanted: Track | null = null;
let current: { track: Track; el: HTMLAudioElement; gain: GainNode | null } | null = null;
// Every line plays through one element: iPhones let an element play only after a tap,
// and once allowed it stays allowed, so later lines can start on a timer.
let voiceEl: HTMLAudioElement | null = null;
let voice: { el: HTMLAudioElement; stop: () => void } | null = null; // the line playing now
let voiceHeld = false; // paused because the page was hidden
let ctx: AudioContext | null = null;
const listeners = new Set<() => void>();

function readEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

function notify() {
  listeners.forEach((l) => l());
}

function audioContext(): AudioContext | null {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (engineNeedsWake(ctx.state)) ctx.resume().catch(() => {});
  return ctx;
}

// What audio exists, so the sound button only shows once there's something to hear.
const manifest: Promise<void> = fetch("./audio/audio.json")
  .then((r) => (r.ok ? r.json() : {}))
  .catch(() => ({}))
  .then((m: { music?: string[]; voices?: boolean }) => {
    available = new Set(m.music ?? []);
    hasVoices = m.voices === true;
    notify();
    sync();
  });

// A track's takes that exist: "hub", plus a second take "hub-2" and so on.
function takesOf(track: Track): string[] {
  return Array.from(available ?? []).filter((name) => name === track || new RegExp(`^${track}-\\d+$`).test(name));
}

// Which take to play next: a different one from last time, chosen at random at first so
// not every visit opens with the same take.
const lastTake = new Map<Track, string>();
function nextTake(track: Track): string {
  const takes = takesOf(track);
  const fresh = takes.length > 1 ? takes.filter((t) => t !== lastTake.get(track)) : takes;
  const take = fresh[Math.floor(Math.random() * fresh.length)];
  lastTake.set(track, take);
  return take;
}

const musicUrl = (take: string) => `./audio/music/${take}.m4a`;

// Ramp music to a level (falls back to the element's own volume without Web Audio).
function level(to: number, m = current) {
  if (!m) return;
  if (m.gain && ctx) {
    const g = m.gain.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setValueAtTime(g.value, ctx.currentTime);
    g.linearRampToValueAtTime(to, ctx.currentTime + FADE_S);
  } else {
    m.el.volume = Math.max(0, Math.min(1, to));
  }
}

// Bring the playing music in line with what the current screen wants.
function sync() {
  const target = enabled && wanted && takesOf(wanted).length > 0 ? wanted : null;
  if (target === (current?.track ?? null)) return;
  const old = current;
  if (old) {
    level(0, old);
    setTimeout(() => old.el.pause(), FADE_S * 1000);
  }
  current = null;
  if (!target) return;

  const el = new Audio(musicUrl(nextTake(target)));
  // A single take loops; with two or more, each plays through and hands over to the next
  el.loop = takesOf(target).length === 1;
  const ac = audioContext();
  let gain: GainNode | null = null;
  if (ac) {
    gain = ac.createGain();
    gain.gain.value = 0;
    ac.createMediaElementSource(el).connect(gain).connect(ac.destination);
  } else {
    el.volume = 0;
  }
  const m = { track: target, el, gain };
  current = m;
  el.addEventListener("ended", () => {
    if (current !== m) return;
    // Same element, so it stays connected and allowed to play
    el.src = musicUrl(nextTake(target));
    el.play().catch(() => {
      if (current === m) current = null; // retried on the next click
    });
  });
  el.play()
    .then(() => current === m && level(voice ? DUCKED_VOLUME : MUSIC_VOLUME, m))
    .catch(() => {
      // Blocked until the player clicks (e.g. after a reload); retried then.
      if (current === m) current = null;
    });
}

// Browsers only allow sound after a click or key press; retry on the next one.
for (const type of ["pointerdown", "keydown"]) {
  window.addEventListener(type, () => {
    if (!enabled) return;
    audioContext();
    if (!current) sync();
  });
}

// A locked phone or a switched app pauses the track and any line being spoken.
document.addEventListener("visibilitychange", () => {
  const hidden = document.visibilityState === "hidden";
  const voiceAction = voiceOnVisibility(hidden, hidden ? !!voice && !voice.el.paused : voiceHeld);
  const action = musicOnVisibility(hidden, current !== null);
  if (voiceAction === "pause" && voice) {
    voice.el.pause();
    voiceHeld = true;
  }
  if (action === "pause") {
    current?.el.pause();
    return;
  }
  if (voiceAction === "resume" && voice) {
    voiceHeld = false;
    const line = voice;
    line.el.play().catch(() => {
      if (!dropVoiceOnPlayError(voiceHeld) && voice === line) return;
      if (voice === line) stopVoice();
    });
  }
  if (!enabled) return;
  if (ctx && engineNeedsWake(ctx.state)) ctx.resume().catch(() => {});
  if (action === "start") {
    sync();
    return;
  }
  const m = current;
  if (!m) return;
  m.el.play()
    .then(() => current === m && level(voice ? DUCKED_VOLUME : MUSIC_VOLUME, m))
    .catch(() => {
      if (current === m) current = null;
    });
});

export function setSoundOn(on: boolean) {
  enabled = on;
  try {
    localStorage.setItem(ENABLED_KEY, on ? "1" : "0");
  } catch {
    // ignore
  }
  if (on) {
    audioContext(); // created during the click, so browsers allow it
    unlockVoice();
  } else stopVoice();
  sync();
  notify();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function useSound() {
  const on = useSyncExternalStore(subscribe, () => enabled);
  const hasAudio = useSyncExternalStore(subscribe, () => (available?.size ?? 0) > 0 || hasVoices);
  return { on, hasAudio };
}

// Play this track while the calling screen is showing.
export function useMusic(track: Track | null) {
  useEffect(() => {
    wanted = track;
    manifest.then(sync);
    sync();
    return () => {
      // Let the next screen claim its track first, so a shared track keeps playing.
      if (wanted === track) wanted = null;
      setTimeout(sync, 50);
    };
  }, [track]);
}

// Little sound effects made on the spot (the arcade's hits, parries and knockouts), so
// they need no files. Quiet, and only while sound is on.
export type Blip = "hit" | "hurt" | "parry" | "special" | "phase" | "won" | "lost";
const BLIPS: Record<Blip, { wave: OscillatorType; from: number; to: number; s: number; vol: number }> = {
  hit: { wave: "square", from: 220, to: 160, s: 0.04, vol: 0.025 },
  hurt: { wave: "sawtooth", from: 180, to: 60, s: 0.25, vol: 0.09 },
  parry: { wave: "triangle", from: 880, to: 1320, s: 0.18, vol: 0.12 },
  special: { wave: "square", from: 300, to: 900, s: 0.22, vol: 0.06 },
  phase: { wave: "triangle", from: 200, to: 600, s: 0.5, vol: 0.09 },
  won: { wave: "triangle", from: 520, to: 1040, s: 0.7, vol: 0.12 },
  lost: { wave: "sawtooth", from: 300, to: 70, s: 0.8, vol: 0.08 },
};
export function playBlip(kind: Blip) {
  if (!enabled) return;
  const ac = audioContext();
  if (!ac) return;
  const b = BLIPS[kind];
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = b.wave;
  osc.frequency.setValueAtTime(b.from, t);
  osc.frequency.exponentialRampToValueAtTime(b.to, t + b.s);
  gain.gain.setValueAtTime(b.vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + b.s);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + b.s + 0.02);
}

// A moment of silence, played during the tap that turns sound on
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

function voiceElement(): HTMLAudioElement {
  if (!voiceEl) voiceEl = new Audio();
  return voiceEl;
}

// Allow the voice element to play later; must run during a click or key press.
function unlockVoice() {
  if (voice) return; // already speaking, so already allowed
  const el = voiceElement();
  el.src = SILENCE;
  el.play().catch(() => {});
}

export function stopVoice() {
  voiceHeld = false;
  if (voice) {
    const v = voice;
    voice = null;
    v.stop();
    level(MUSIC_VOLUME);
  }
}

// Speak a line (the server decides whether this hunter may hear it yet).
// Missing lines are simply silent. `onEnd` runs when the line finishes on its own or
// fails to load, not when another line or a screen change cuts it off, and not at all
// while sound is off.
export function playVoice(path: string, onEnd?: () => void) {
  if (!enabled) return;
  stopVoice();
  const el = voiceElement();
  const listening = new AbortController();
  const me = {
    el,
    stop: () => {
      listening.abort();
      el.pause();
    },
  };
  voice = me;
  const done = () => {
    if (voice !== me) return;
    stopVoice();
    onEnd?.();
  };
  const opts = { signal: listening.signal };
  el.addEventListener("playing", () => voice === me && level(DUCKED_VOLUME), opts); // dip only once it really plays
  el.addEventListener("ended", done, opts);
  el.addEventListener("error", done, opts);
  // "?v=2" skips recordings cached for a day by older builds; the server now revalidates each play.
  el.src = `${API_BASE}/api/voice/${path}?v=2`;
  el.play().catch(() => {
    if (!dropVoiceOnPlayError(voiceHeld) && voice === me) return; // paused by a hidden page, not broken
    done();
  });
}

// Speak a line when the calling component shows it; stop when it goes away.
export function useVoice(path: string | null) {
  const { on } = useSound();
  useEffect(() => {
    if (!path || !on) return;
    playVoice(path);
    return () => stopVoice();
  }, [path, on]);
}
