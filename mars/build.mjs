// The web story is served behind the Mars case unlock. Keep its script and
// artwork outside dist/public. The standalone files can also run offline.
import { build } from "esbuild";
import { readFileSync as read, writeFileSync as write, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
import { tsImport } from "tsx/esm/api";
const { arcadeBossFor } = await tsImport("../server/arcadeBosses.ts", import.meta.url);
const { phases, hp, bounty } = arcadeBossFor("red-sands");
const out = "dist/mars";
const online = process.argv.includes("--web");
const folder = online ? "dist/mars-story" : out;
mkdirSync(folder, { recursive: true });
function data(path, type = "image/webp") {
  if (online) {
    if (path.startsWith("client/public/")) return path.slice("client/public".length);
    if (path.startsWith("art/boss/")) return "/api/" + path;
    if (path.startsWith("audio/voice/")) return "/api/" + path.slice(6, -4);
  }
  return "data:" + type + ";base64," + read(path).toString("base64");
}
const css =
  read("mars/shell.css", "utf8") +
  "\n" +
  ["bangers", "space-grotesk", "permanent-marker"]
    .map(
      (f, i) =>
        `@font-face{font-family:${["Pulp", "Space", "Ink"][i]};src:url(${data("client/public/fonts/" + f + ".woff2", "font/woff2")})}`,
    )
    .join("\n");
const shell = (title, body) =>
  `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>${title} · Cosmic Conquest</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style>${body}</html>`;
const game = "client/public/game/",
  serial = game + "serial/",
  depot = "art/boss/red-sands/";
const track = (name) => data("client/public/audio/music/" + name + ".m4a", "audio/mp4");
const voice = (name) => data("audio/voice/arcade/red-sands/" + name + ".mp3", "audio/mpeg");
const names = ["Living Pulp", "Atomic Frontier", "Cosmic Outlaws"];
const songs = [
  ["office", "encore-postal", "encore-draw"],
  ["investigate-2", "encore-mist", "showdown-2"],
  ["hub", "encore-clock", "encore-draw-2"],
];
const bundle = await build({
  entryPoints: ["mars/main.ts"],
  bundle: true,
  platform: "browser",
  target: "es2022",
  minify: true,
  write: false,
});
const script = bundle.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const covers = [];
for (const [i, k] of ["A", "B", "C", "A"].entries()) {
  const adventure = i === 3;
  if (online && !adventure) continue;
  const art = { props: data("mars/art/props.webp") };
  for (const key of [
    "volley",
    "deputy",
    "streaks",
    "hazards",
    "stunts",
    "effects",
    "ferries",
    "decks",
    "leap-1",
    "troupe-1",
  ])
    art[key] = data(serial + key + ".webp");
  if (k !== "B") {
    for (const key of [
      "shoulders",
      "sleeves",
      "pivot",
      "rush",
      "braced",
      "runner",
      "salute",
      "setback",
      "acrobat",
      "gloves",
    ])
      art[key === "acrobat" ? "tumble" : key === "gloves" ? "guard" : key] = data(serial + key + ".webp");
    for (const key of ["duel", "gesture", "release", "crossing", "flourish", "boarding", "acting", "pilot"])
      art[key] = data(depot + key + ".webp");
  } else art.cast = data("mars/art/castB.webp");
  if (k !== "C") art.end = data("mars/art/ending" + k + ".webp");
  art.rig = data(depot + "rig.webp");
  art.cover = data(k === "C" ? depot + "story.webp" : "mars/art/poster" + k + ".webp");
  art.back = data(k === "C" ? serial + "panorama-1.webp" : "mars/art/plate" + k + ".webp");
  if (adventure) {
    art.spill = data(depot + "spill.webp");
    art.journey = data(serial + "panorama-1.webp");
    art.farm = data("client/public/scenes/mars-farm.webp");
    art.depot = data("client/public/scenes/mars-depot.webp");
  }
  const [intro, chase, fight] = (
    adventure ? ["investigate-2", "encore-postal", "encore-draw"] : songs[i]
  ).map(track);
  const audio = {
    intro,
    chase,
    fight,
    foley: data("client/public/audio/foley.m4a", "audio/mp4"),
    call: voice("call"),
    wrap: voice("wrap"),
  };
  const payload = JSON.stringify({ adventure, online, edition: k, art, audio, boss: { phases, hp, bounty } });
  const file = online ? "episode.html" : adventure ? "Return to Sender.html" : k + " - " + names[i] + ".html";
  write(
    folder + "/" + file,
    shell(
      adventure ? "Return to Sender" : names[i],
      `<body class="game"><div id="wait">Boarding the 2:10…</div><canvas tabindex="0" aria-label="Return to Sender"></canvas><div id="access" role="status" aria-live="polite"></div><script>const MEDIA=${payload};${script}</script></body>`,
    ),
  );
  if (adventure) continue;
  covers.push(
    `<a class="${k}" href="${file}"><div class="cover" style="background-image:url(${art.cover})"></div><div class="tag">EDITION ${k}</div><h2>${names[i]}</h2><p>${["Lure Quill into making it rain.", "Rewire the tracks and outwit the clerk.", "Dash under the stamp and send it back."][i]}</p><b>Play ${k} ▶</b></a>`,
  );
}
if (!online)
  write(
    out + "/Start Here.html",
    shell(
      "The Mars screenings",
      `<body class="hub"><main><header>✦ &nbsp; Cosmic Conquest &nbsp; ✦</header><h1>Return to Sender</h1><p>Ares Valley, Mars &nbsp; / &nbsp; Three cuts of the same caper</p><section>${covers.join("")}</section><label><input type="checkbox"> Match the action across editions</label><p id="detail">Each edition has its own rules. Select a cover to begin.</p></main>
<script>document.querySelector('input').onchange=function(){for(const el of document.links)el.hash=this.checked?'matched':'';document.querySelector('#detail').textContent=this.checked?'All three use A’s timing and tactics. Compare the artwork and music.':'Each edition has its own rules. Select a cover to begin.'}</script></body>`,
    ),
  );
