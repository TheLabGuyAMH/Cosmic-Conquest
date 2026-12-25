import slots from "../client/src/generated/foley.json";
export type Bank = Record<string, string>;
export type Cue = [number, string, number, number, number];
// The Foley reel carries five performances for most physical cues. The
// unnumbered fallback is for shared sounds such as the hunter’s boots.
const localCues = new Set([
  "machine",
  "accent",
  "finale",
  "windup",
  "arrive",
  "roll",
  "step",
  "brace",
  "stomp",
  "plunge",
  "spring",
  "gather",
  "spill",
  "pitch",
  "board",
]);
export function worldCue(event: string, world: number) {
  if (event === "throw") return "toss" + world;
  if (event === "crewBeat") return "step" + world;
  if (event === "pop") return "break" + (world + 1);
  return localCues.has(event) ? event + world : event;
}
export class Sound {
  private ctx?: AudioContext;
  private bank: Record<string, AudioBuffer> = {};
  private music?: AudioBufferSourceNode;
  private voice?: AudioBufferSourceNode;
  private song = "";
  private muted = false;
  private loading?: Promise<void>;
  private last: Record<string, number> = {};
  cues: Cue[] = [];
  constructor(
    private data: Bank,
    readonly log: boolean,
  ) {}
  prepare() {
    if (!this.ctx) {
      const ac = (this.ctx = new AudioContext());
      this.loading = Promise.all(
        Object.entries(this.data).map(async ([k, url]) => {
          const buf = await fetch(url).then((r) => r.arrayBuffer());
          this.bank[k] = await ac.decodeAudioData(buf);
        }),
      ).then(() => {});
    }
    if (!this.muted) void this.ctx.resume();
    return this.loading!;
  }
  pause(yes: boolean) {
    this.muted = yes;
    if (this.ctx) void (yes ? this.ctx.suspend() : this.ctx.resume());
  }
  play(t: number, key: string, gain = 0.14) {
    if (key === "intro" || key === "chase" || key === "fight") {
      if (this.song === key) return;
      this.music?.stop();
      this.voice?.stop();
      this.song = key;
    }
    const name = key === "throw" ? "toss1" : key === "pop" ? "break1" : key + "1" in slots ? key + "1" : key;
    const slot = slots[name as keyof typeof slots];
    const file = slot !== undefined ? "foley" : key;
    if (!this.ctx || !this.bank[file]) return;
    if (file === "foley" && t - (this.last[name] ?? -1000) < (key === "shot" ? 108 : 62)) return;
    this.last[name] = t;
    const volume =
      (
        {
          shot: 0.032,
          hit: 0.034,
          heel: 0.047,
          lock: 0.18,
          hurt: 0.27,
          won: 0.34,
          phase: 0.23,
          land: 0.08,
        } as Record<string, number>
      )[key] ?? gain;
    const speed = file === "foley" ? 0.98 + 0.045 * Math.sin(t) : 1;
    const cue: Cue = [t / 1000, file, volume, slot ?? 0, speed];
    if (this.log) this.cues.push(cue);
    const src = this.start(this.ctx, cue, 0);
    if (src.loop) this.music = src;
    if (file === "call" || file === "wrap") {
      this.voice?.stop();
      this.voice = src;
    }
  }
  private start(ac: BaseAudioContext, [, file, volume, offset, speed]: Cue, at: number) {
    const src = ac.createBufferSource(),
      v = ac.createGain();
    src.buffer = this.bank[file];
    src.playbackRate.value = speed;
    src.loop = ["intro", "fight", "chase"].includes(file);
    v.gain.value = volume;
    src.connect(v);
    v.connect(ac.destination);
    src.start(at, offset, file === "foley" ? 0.94 : undefined);
    return src;
  }
  // Reuse each exact sound, mix level and timestamp for frame-stepped captures.
  async export(seconds: number) {
    const ac = new OfflineAudioContext(2, Math.ceil(44100 * seconds), 44100);
    let song: AudioBufferSourceNode | undefined, voice: AudioBufferSourceNode | undefined;
    for (const cue of this.cues) {
      const src = this.start(ac, cue, cue[0]);
      if (src.loop) {
        song?.stop(cue[0]);
        voice?.stop(cue[0]);
        song = src;
      }
      if (cue[1] === "call" || cue[1] === "wrap") {
        voice?.stop(cue[0]);
        voice = src;
      }
    }
    return ac.startRendering();
  }
}
