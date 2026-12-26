// Make the character voice lines with ElevenLabs.
//
//   npx tsx script/audio/voices.ts --list      show the account's voices
//   npx tsx script/audio/voices.ts --dry-run   show what would be made and the character cost
//   npx tsx script/audio/voices.ts --json      the same list as JSON (file, voice, text), no key needed
//   npx tsx script/audio/voices.ts             make any lines that don't exist yet
//
// The API key is read from the macOS Keychain (item "elevenlabs-api-key"), never from a
// file in the repo. Lines already on disk are skipped, so re-running costs nothing extra.
// Output: audio/voice-raw/<scope>/<a>/<b|line>.mp3 (the untouched ElevenLabs audio); then
// script/audio/vintage.sh renders the "1950s broadcast" versions into audio/voice/, which
// server/voice.ts serves behind the same rules as the text they speak.
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import { AURORA_BROADCAST, BOUNTIES, HOST_LINES } from "@shared/game";
import { BOUNTY_SOLUTIONS, CLUES, TESTIMONY } from "../../server/bounties";
import { aureliaFor } from "../../server/aurelia";

// Voice per character, by ElevenLabs voice name (see --list). Change and re-run to recast;
// delete the old files first so they're made again.
const CAST = {
  narrator: "Cam Warm Transatlantic Narration Voice", // 1950s transatlantic announcer (owner's pick, 2026-09-29)
  aurora: "Sterling",
  cookie: "Goodfella",
  quill: "Rio - Warm Texan Male & Conversational",
  vance: "Andrew - Fifties Announcer",
  ashgrove: "Lily",
  pip: "John - Energetic, Authentic and Local",
  tuttle: "Adam - Classic Scottish Storyteller",
  coralie: "Dahlia",
} as const;
type Role = keyof typeof CAST;

const OUT = path.resolve(process.cwd(), "audio", "voice-raw");
const API = "https://api.elevenlabs.io/v1";

interface Line {
  file: string;
  role: Role;
  text: string;
}

// The spoken part of a taunt: just what's inside the quotes.
function quoted(text: string): string {
  const m = text.match(/"([^"]+)"/);
  return m ? m[1] : text;
}

function lines(): Line[] {
  const out: Line[] = [
    {
      file: "aurora/broadcast/line.mp3",
      role: "aurora",
      text: `${AURORA_BROADCAST.intro} ${AURORA_BROADCAST.quote}`,
    },
    // The host (the narrator's voice) opens the game and explains how to play
    ...Object.entries(HOST_LINES).map(([id, text]) => ({ file: `host/${id}/line.mp3`, role: "narrator" as Role, text })),
  ];
  for (const b of BOUNTIES.filter((b) => b.available)) {
    if (b.briefing) out.push({ file: `briefing/${b.id}/line.mp3`, role: "narrator", text: b.briefing });
    for (const [id, clue] of Object.entries(CLUES[b.id] ?? {})) {
      // The file on disk still says the old cocoa line. Do not treat it as current.
      if (b.id === "saturn-orrery" && id === "guestbook") continue;
      out.push({ file: `clue/${b.id}/${id}.mp3`, role: "narrator", text: clue.text });
    }
    for (const [suspect, topics] of Object.entries(TESTIMONY[b.id] ?? {})) {
      const role: Role = suspect in CAST ? (suspect as Role) : "narrator";
      for (const [topic, said] of Object.entries(topics)) {
        out.push({ file: `testimony/${b.id}/${suspect}--${topic}.mp3`, role, text: said.text });
        if (said.breakthrough) {
          out.push({ file: `breakthrough/${b.id}/${said.breakthrough.id}.mp3`, role: "narrator", text: said.breakthrough.text });
        }
      }
    }
    const sol = BOUNTY_SOLUTIONS[b.id];
    if (sol) {
      out.push({ file: `taunt/${b.id}/line.mp3`, role: sol.suspect in CAST ? (sol.suspect as Role) : "narrator", text: quoted(sol.showdown.taunt) });
      out.push({ file: `outro/${b.id}/line.mp3`, role: "narrator", text: sol.outro });
    }
  }
  // Aurelia: only the lines that are the same for every hunter (the rest name the player,
  // or, like the Outer Rim Dispatch, depend on what's in their satchel).
  const MARK = "HUNTERNAME";
  for (const loc of aureliaFor(MARK, [])) {
    for (const spot of loc.spots) {
      if (spot.id === "dispatch" || spot.id === "board" || spot.text.includes(MARK) || /first case file|Recovered by/.test(spot.text)) continue;
      out.push({ file: `aurelia/${loc.id}/${spot.id}.mp3`, role: "narrator", text: spot.text });
    }
  }
  return out;
}

function apiKey(): string {
  try {
    return execFileSync("security", ["find-generic-password", "-s", "elevenlabs-api-key", "-w"], { encoding: "utf8" }).trim();
  } catch {
    throw new Error('No ElevenLabs key in the Keychain (item "elevenlabs-api-key").');
  }
}

async function voices(key: string): Promise<{ voice_id: string; name: string; labels?: Record<string, string> }[]> {
  const res = await fetch(`${API}/voices`, { headers: { "xi-api-key": key } });
  if (!res.ok) throw new Error(`voices: ${res.status} ${await res.text()}`);
  return (await res.json()).voices;
}

async function main() {
  const args = process.argv.slice(2);
  const todo = lines().filter((l) => !fs.existsSync(path.join(OUT, l.file)));
  const chars = todo.reduce((n, l) => n + l.text.length, 0);

  if (args.includes("--dry-run")) {
    for (const l of todo) console.log(`${l.role.padEnd(8)} ${l.file}  (${l.text.length})`);
    console.log(`\n${todo.length} lines to make, ${chars} characters.`);
    return;
  }
  // For making the lines by hand on the ElevenLabs site (no API key): file, voice, text.
  if (args.includes("--json")) {
    console.log(JSON.stringify(todo.map((l) => ({ file: l.file, voice: CAST[l.role], text: l.text })), null, 2));
    return;
  }

  const key = apiKey();
  const all = await voices(key);
  if (args.includes("--list")) {
    for (const v of all) console.log(`${v.name.padEnd(28)} ${Object.values(v.labels ?? {}).join(", ")}`);
    return;
  }

  const idFor = {} as Record<Role, string>;
  for (const [role, name] of Object.entries(CAST) as [Role, string][]) {
    if (!todo.some(line => line.role === role)) continue;
    const v = all.find((v) => v.name.toLowerCase().startsWith(name.toLowerCase()));
    if (!v) throw new Error(`No voice named "${name}" for ${role}; run --list and update CAST.`);
    idFor[role] = v.voice_id;
  }

  console.log(`Making ${todo.length} lines (${chars} characters)…`);
  for (const l of todo) {
    const res = await fetch(`${API}/text-to-speech/${idFor[l.role]}?output_format=mp3_22050_32`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ text: l.text, model_id: "eleven_multilingual_v2" }),
    });
    if (!res.ok) throw new Error(`${l.file}: ${res.status} ${await res.text()}`);
    const file = path.join(OUT, l.file);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    console.log(`made ${l.file}`);
  }
  execFileSync("script/audio/vintage.sh", [], { stdio: "inherit" }); // also rewrites audio.json
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
