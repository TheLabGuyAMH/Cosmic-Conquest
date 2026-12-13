import slots from "@/generated/foley.json";
import { useEffect, useSyncExternalStore } from "react";
import { API_BASE } from "@/lib/queryClient";
import { dropVoiceOnPlayError, engineNeedsWake, musicOnVisibility, voiceOnVisibility } from "@/lib/votes";

// Background music per place, plus character voice lines. Everything starts muted;
// the player turns sound on with the button in the corner (browsers also require a
// click before any audio can play).
//
// Music volume goes through a Web Audio gain node: iPhones ignore changes to an audio
// element's own volume, so fades and ducking would do nothing there otherwise.

export const SERIAL_THEMES = ["encore-malt", "encore-postal", "encore-mist", "encore-clock", "encore-diver"] as const;
export type Track = typeof SERIAL_THEMES[number] | "encore-case" | "encore-resort" | "encore-preview" | "encore-draw" | "hub" | "office" | "investigate" | "showdown" | "aurelia" | "venus";

const ENABLED_KEY = "cc_sound_on";
const MUSIC_VOLUME = 0.45;
const DUCKED_VOLUME = 0.15; // music dips while someone is talking
const FADE_S = 0.7;

let enabled = readEnabled();
let available: Set<string> | null = null; // music files that exist (audio.json): "hub", "hub-2"…
let hasVoices = false;
let wanted: Track | null = null;
type Player = Pick<HTMLAudioElement, "pause" | "play">;
type Music = { track: Track; el: Player; gain: GainNode } | { track: Track; el: HTMLAudioElement; gain: null };
let current: Music | null = null;
// Every line plays through one element: iPhones let an element play only after a tap,
// and once allowed it stays allowed, so later lines can start on a timer.
let voiceEl: HTMLAudioElement | null = null;
let voice: { path: string; el: HTMLAudioElement; stop: () => void } | null = null; // the line playing now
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
  if (m.gain) {
    const g = m.gain.gain;
    const now = m.gain.context.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(to, now + FADE_S);
  } else {
    m.el.volume = Math.max(0, Math.min(1, to));
  }
}

// Keep one episode in memory. Prime its first beat under the briefing
// so decoding does not compete with the first playable frame on phones.
let prepared: {url: string; buffer: Promise<AudioBuffer | null>} | undefined;
function decoded(ac: AudioContext, url: string) {
  if (prepared?.url !== url) {
    const buffer = fetch(url).then(r => r.arrayBuffer())
      .then(bytes => ac.decodeAudioData(bytes)).catch(() => null);
    prepared = {url,buffer};
  }
  return prepared.buffer;
}

export function prepareChase(theme: typeof SERIAL_THEMES[number]) {
  if (!enabled) return;
  void loadFoley();
  const ac = audioContext();
  if (ac) void decoded(ac,musicUrl(theme));
}

// Preserve the beat across a phone lock, with a media element fallback.
function chaseLoop(ac: AudioContext, gain: GainNode, url: string): Player {
  let node: AudioBufferSourceNode | null = null;
  let stream: HTMLAudioElement | null = null;
  let offset = 0, started = 0, active = false;
  const ready = decoded(ac,url);
  prepared = undefined;
  return {
    async play() {
      active = true;
      const buffer = await ready;
      if (!active || node || document.hidden) return;
      if (!buffer) {
        if (!stream) {
          stream = new Audio(url);
          stream.loop = true;
          ac.createMediaElementSource(stream).connect(gain);
        }
        return stream.play();
      }
      node = ac.createBufferSource();
      node.buffer = buffer;
      node.loop = true;
      node.connect(gain);
      started = ac.currentTime;
      node.start(started, offset);
    },
    pause() {
      active = false;
      stream?.pause();
      if (node) {
        offset = (offset + ac.currentTime - started) % node.buffer!.duration;
        node.stop();
        node.disconnect();
        node = null;
      }
    },
  };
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
  if (!target || target === "encore-preview") prepared = undefined;
  if (!target) return;

  if (target.startsWith("encore-")) void loadFoley();
  const ac = audioContext();
  const url = musicUrl(nextTake(target));
  if (ac && (target === "encore-case" || target === "encore-resort" || SERIAL_THEMES.some(theme => target === theme))) {
    const gain = ac.createGain();
    gain.gain.value = 0;
    gain.connect(ac.destination);
    const m = { track: target, el: chaseLoop(ac, gain, url), gain };
    current = m;
    m.el.play().then(() => {
      if (current === m) level(voice ? DUCKED_VOLUME : MUSIC_VOLUME, m);
    }).catch(() => { if (current === m) current = null; });
    return;
  }
  const el = new Audio(url);
  // A single take loops; with two or more, each plays through and hands over to the next
  el.loop = takesOf(target).length === 1;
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

// Compact, one-second slots share a single download. A late or failed
// load must never queue old impacts or hold up the game clock.
const LEVELS = {
  // Keep the repeated high calls below the band, especially in long duels.
  scatter:.156, board:.182, tinkle:.142, pitch:.127, bat:.234,
  salute:.096, sit:.155, scuff:.096, spill:.26, gather:.146, spring:.183, plunge:.12, double:.19, splat:.081,
  reverse:.246, skid:.152, flop:.205, vault:.149, stomp:.22,
  brace: .102, ferry: .218, step: .087, plant: .092, roll: .176, lock: .146, counter: .191, arrive: .096, swish: .125, metal: .147, heel: .052, rung: .049, windup: .139, slide: .205, swoop: .205, finale: .24, whistle: .085, crash: .161,
  spark: .061, snap: .025, toe: .05, coat: .06, panel: .055, glass: .049,
  shot: .024, hit: .038, jump: .123, land: .102, dash: .144, pop: .134,
  hurt: .32, parry: .162, special: .147, phase: .217, scene: .15,
  duel: .28, won: .32, lost: .32, throw: .103, machine: .21, accent: .235,
};
let bank: AudioBuffer | null = null;
let loading: Promise<void> | null = null;
let take = 0;
let impacts = 0;
function loadFoley() {
  const ac = audioContext();
  if (!ac || bank) return;
  loading ??= fetch("./audio/foley.m4a?slots=" + Object.keys(slots).length)
    .then(r => r.arrayBuffer())
    .then(bytes => ac.decodeAudioData(bytes))
    .then(decoded => { bank = decoded; })
    .catch(() => { /* An unavailable effect leaves the music playable. */ });
  return loading;
}

export function playBlip(kind: keyof typeof LEVELS, world = 0, intensity = 1, pan = 0) {
  if (!enabled || document.hidden) return;
  const ac = audioContext();
  if (!ac) return;
  if (!bank) {
    void loadFoley();
    return;
  }
  const name = kind==="pop" && world>0 ? "break"+world
    : kind==="board" || kind==="pitch" || kind==="spill" || kind==="gather" || kind==="plunge" || kind==="spring" ? kind+world
    : kind === "throw" ? "toss"+world
    : kind === "stomp" || kind === "brace" || kind === "step" || kind === "roll" || kind === "arrive" || kind === "machine" || kind === "accent" || kind === "windup" || kind === "finale" ? kind+world : kind;
  const start = slots[name as keyof typeof slots];
  if (start === undefined) return;
  const source = ac.createBufferSource();
  source.buffer = bank;
  if (kind === "pop") {
    // A crew tumble has a wider pitch range than the firing rhythm.
    source.playbackRate.value = [.86, 1.14, 1, .94, 1.23][impacts++ % 5];
  } else if (kind === "whistle") {
    // The call keeps its two-note rhythm but each crew has its own register.
    source.playbackRate.value = [1, .89, 1.06, .94, .79][world] ?? 1;
  } else if (kind === "snap" || kind === "spark" || kind === "toe" ||
      kind === "coat" || kind === "panel" || kind === "glass" ||
      kind === "step" || kind === "shot" || kind === "hit" || kind === "land" || kind === "plant" || kind === "heel" || kind === "rung" || kind === "metal" || kind === "swish") {
    source.playbackRate.value = [1,.961,1.053,.982,1.021][take++ % 5];
  }
  const gain = ac.createGain();
  // Leave the band audible under the long whistle and the chute.
  const trim = world===1 && (kind==="machine" || kind==="windup" || kind==="roll") ? .76 : 1;
  gain.gain.value = LEVELS[kind]*intensity*trim;
  source.connect(gain);
  if (pan && ac.createStereoPanner) {
    const stereo = ac.createStereoPanner();
    stereo.pan.value = Math.max(-1, Math.min(1, pan));
    gain.connect(stereo).connect(ac.destination);
  } else gain.connect(ac.destination);
  source.start(ac.currentTime, start, .98);
}

// Ten original wordless cartoon voices. A pitched pulse goes through three
// resonances (formants) which move together from one vowel to the next.
// These cries belong to the crew. The speaking roles use the case cast.
const CHATTER = [
  // starting pitch, peak, last pitch, first vowel, last vowel
  [270, 470, 325, [420, 1120, 2710], [880, 1710, 2850]], // malt squeal
  [165, 325, 124, [740, 1350, 2400], [330, 920, 2200]],  // mailroom bark
  [390, 610, 442, [410, 2160, 3050], [490, 1180, 2380]], // bell trill
  [205, 380, 282, [420, 970, 2600], [310, 2440, 3010]],  // clock chirp
  [138, 210, 104, [300, 780, 1970], [730, 1300, 2080]],  // puffer gulp
  [341, 530, 269, [520,1630,2380], [680,940,1900]], // sundae
  [188, 255, 113, [480,980,1830], [360,1550,2220]], // propeller
  [310, 503, 379, [440,1270,2610], [320,2090,2850]], // porter
  [460, 600, 324, [590,1400,2210], [480,1980,3150]], // cuckoo
  [117, 187, 88, [305,830,1740], [517,1180,2530]], // ray
] as const;

export function playCrewVoice(world: number, startled: boolean, flying = false) {
  if (!enabled || document.hidden) return;
  const ac = audioContext();
  if (!ac) return;
  const [start, peak, end, from, to] = CHATTER[world + (flying ? 5 : 0)];
  const now = ac.currentTime;
  const length = flying ? .208 : startled ? .25 : .37;
  const throat = ac.createOscillator();
  throat.type = "sawtooth";
  throat.frequency.setValueAtTime(startled ? peak : start, now);
  throat.frequency.exponentialRampToValueAtTime(startled ? start : peak, now + length * .48);
  throat.frequency.exponentialRampToValueAtTime(end, now + length);
  const volume = ac.createGain();
  volume.gain.setValueAtTime(0, now);
  volume.gain.linearRampToValueAtTime(.18, now + .022);
  volume.gain.exponentialRampToValueAtTime(.09, now + length * .43);
  volume.gain.linearRampToValueAtTime(.15, now + length * .55);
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

// Use the media position, not time since the illustration opened.
export function voiceTime(path: string) {
  if (voice?.path === path && !voice.el.paused && !voice.el.ended) return voice.el.currentTime;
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
    path, el,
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
