import { useEffect, useSyncExternalStore } from "react";
import { API_BASE } from "@/lib/queryClient";
import { dropVoiceOnPlayError, engineNeedsWake, musicOnVisibility, voiceOnVisibility } from "@/lib/votes";

// Background music per place, plus character voice lines. Everything starts muted;
// the player turns sound on with the button in the corner (browsers also require a
// click before any audio can play).
//
// Music volume goes through a Web Audio gain node: iPhones ignore changes to an audio
// element's own volume, so fades and ducking would do nothing there otherwise.

export const SERIAL_THEMES = ["serial-malt", "serial-postal", "serial-mist", "serial-clock", "serial-diver"] as const;
export type Track = typeof SERIAL_THEMES[number] | "serial-draw" | "hub" | "office" | "investigate" | "showdown" | "aurelia" | "venus";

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

// Arcade Foley: layered pitch sweeps, mallet strikes and a filtered noise brush.
// Each sound owns a short envelope so rapid hits don't cut each other off.
type Note = [from: number, to: number, duration: number, level: number, delay?: number];
const CUES = {
  shot: [[1270, 410, .063, .026]],
  throw: [[500, 148, .15, .065], [970, 320, .12, .03]],
  hit: [[365, 220, .05, .038]],
  jump: [[255, 810, .23, .07]],
  dash: [[915, 155, .17, .048]],
  pop: [[420, 90, .18, .12], [970, 1340, .09, .05]],
  hurt: [[231, 57, .3, .13], [330, 61, .25, .075, .04]],
  parry: [[880, 880, .26, .1], [1319, 1319, .33, .08, .06], [1760, 1760, .32, .04, .11]],
  special: [[230, 1360, .28, .08], [460, 2720, .25, .04]],
  phase: [[220, 440, .35, .09], [330, 660, .36, .09, .09]],
  scene: [[587,587,.31,.07], [784,784,.32,.08,.11]],
  duel: [[932,932,.42,.1], [1397,1397,.55,.065,.06]],
  won: [392,494,587,784,988,1175].map((f,i) => [f,f,.52,.095,i*.095] as Note),
  lost: [392,330,294,196].map((f,i) => [f,f*.93,.52,.095,i*.16] as Note),
} satisfies Record<string, Note[]>;
let brush: AudioBuffer | undefined;
export function playBlip(kind: keyof typeof CUES) {
  if (!enabled || document.hidden) return;
  const ac = audioContext();
  if (!ac) return;
  for (const [from, to, duration, vol, delay = 0] of CUES[kind]) {
    const t = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = from === to ? "sine" : "triangle";
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + .004);
    gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + duration + .01);
  }
  if (kind === "dash" || kind === "pop" || kind === "hurt" || kind === "scene") {
    if (!brush) {
      brush = ac.createBuffer(1, Math.ceil(ac.sampleRate * .24), ac.sampleRate);
      const samples = brush.getChannelData(0);
      for (let i=0; i<samples.length; i++) samples[i] = (Math.random()-.5)*.3*(1-i/samples.length)**3;
    }
    const hiss = ac.createBufferSource();
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = kind === "dash" ? 3000 : 1100;
    hiss.buffer = brush;
    hiss.connect(filter).connect(ac.destination);
    hiss.start();
  }
}

// Five original wordless cartoon voices. A pitched pulse goes through three
// resonances (formants) which move together from one vowel to the next.
// These cries belong to the crew. The speaking roles use the case cast.
const CHATTER = [
  // starting pitch, peak, last pitch, first vowel, last vowel
  [270, 470, 325, [420, 1120, 2710], [880, 1710, 2850]], // malt squeal
  [165, 325, 124, [740, 1350, 2400], [330, 920, 2200]],  // mailroom bark
  [390, 610, 442, [410, 2160, 3050], [490, 1180, 2380]], // bell trill
  [205, 380, 282, [420, 970, 2600], [310, 2440, 3010]],  // clock chirp
  [138, 210, 104, [300, 780, 1970], [730, 1300, 2080]],  // puffer gulp
] as const;

export function playCrewVoice(world: number, startled: boolean) {
  if (!enabled || document.hidden) return;
  const ac = audioContext();
  if (!ac) return;
  const [start, peak, end, from, to] = CHATTER[world];
  const now = ac.currentTime;
  const length = startled ? .25 : .37;
  const throat = ac.createOscillator();
  throat.type = "sawtooth";
  throat.frequency.setValueAtTime(startled ? peak : start, now);
  throat.frequency.exponentialRampToValueAtTime(startled ? start : peak, now + length * .48);
  throat.frequency.exponentialRampToValueAtTime(end, now + length);
  const volume = ac.createGain();
  volume.gain.setValueAtTime(0, now);
  volume.gain.linearRampToValueAtTime(.29, now + .022);
  volume.gain.exponentialRampToValueAtTime(.09, now + length * .43);
  volume.gain.linearRampToValueAtTime(.23, now + length * .55);
  volume.gain.exponentialRampToValueAtTime(.0001, now + length);
  volume.connect(ac.destination);
  for (let i = 0; i < 3; i++) {
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 5 + i;
    filter.frequency.setValueAtTime(startled ? to[i] : from[i], now);
    filter.frequency.linearRampToValueAtTime(startled ? from[i] : to[i], now + length * .72);
    throat.connect(filter).connect(volume);
  }
  throat.start(now);
  throat.stop(now + length);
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
