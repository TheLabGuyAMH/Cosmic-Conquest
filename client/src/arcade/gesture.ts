import { routeFor, type ArcadeAttack } from "@shared/arcade";
import type { Sim } from "./sim";

// The new sheets share a floor at y=388 in a 400-unit square. Keep the
// same magnification throughout a throw, including when the arm reaches up.
// Grip coordinates are relative to the centre line and floor, in source units.
// Each row reads horizontal throw, open hands, low sweep.
const grips = [
  [[-145,190],[-130,129],[-163,19]],
  [[-164,190],[-138,119],[-170,15]],
  [[-152,200],[-138,138],[-166,11]],
  [[-174,203],[-142,139],[-175,36]],
  [[-150,211],[-134,134],[-170,14]],
];

// Palm centres for the loaded elbow, reaching knuckles and floor sweep.
// Like the release coordinates above, these follow the art in each case.
const palms = [
  [[55,224],[-117,166],[-81,28]],
  [[43,221],[-106,167],[-69,28]],
  [[-74,222],[-122,167],[-100,23]],
  [[30,229],[-136,178],[-89,26]],
  [[55,228],[-106,178],[-78,21]],
];

export function heldProp(world: number, frame: number) {
  const index = frame === 17 ? 0 : frame === 18 ? 1 : frame === 24 ? 2 : -1;
  if (index < 0) return;
  const [x,y] = palms[world][index];
  return {x,y};
}

export const standingScale=(wide:boolean)=>wide ? .65 : .49;
export function actorScale(sim: Sim) {
  const wide = sim.arena.width > 400;
  return sim.phase < 3 ? standingScale(wide) : (wide ? .412 : .455);
}

// The material released on a wave runs along the ground. In the second
// round it comes from the machine underneath the rider.
export function throwOrigin(sim: Sim, attack: ArcadeAttack) {
  const b = sim.arena.boss;
  const grip = attack.kind === "aimed" ? 0 : attack.kind === "spread" ? 1 :
    attack.kind === "wave" && sim.phase===1 ? 2 : -1;
  if (grip < 0 || sim.phase === 3) return {x:b.x, y:b.y+(sim.arena.width>400 ? 1 : 25)};
  const [dx,dy] = grips[routeFor(sim.boss.bounty).frame][grip];
  const scale = actorScale(sim);
  return {x:b.x+42+scale*dx, y:b.y+b.h-scale*dy};
}

type Action = "aimed" | "spread" | "wave" | "rain";

// Original contact drawings are 0–15. The second sheet continues at 16.
// Each pair is the start of a drawing (fraction of a movement), then its index.
// Hold the weight at either end and move fastest through the release.
type Strip = readonly [number, number][];
const windup: Record<Action, Strip> = {
  aimed: [[0,15],[.14,23],[.28,16],[.46,22],[.61,1],[.82,17],[.92,18]],
  spread: [[0,0],[.16,28],[.34,4],[.58,29],[.76,5],[.91,31]],
  wave: [[0,0],[.14,27],[.29,26],[.44,8],[.62,9],[.90,24]],
  rain: [[0,0],[.15,28],[.33,4],[.53,29],[.71,5],[.89,30]],
};

const followThrough: Record<Action, Strip> = {
  aimed: [[0,2],[.17,19],[.32,20],[.51,21],[.68,16],[.86,23]],
  spread: [[0,7],[.24,31],[.43,7],[.60,23],[.78,15]],
  wave: [[0,10],[.21,25],[.40,26],[.63,27],[.85,0]],
  rain: [[0,6],[.25,31],[.43,7],[.63,23],[.83,15]],
};

// A volley is a cycle measured between consecutive contacts. A 450 ms
// interval must not detour through a neutral pose at the 380 ms mark.
const repeat: Record<Exclude<Action,"spread">, Strip> = {
  aimed: [[0,2],[.16,19],[.28,20],[.40,21],[.51,22],[.65,1],[.81,17],[.91,18]],
  wave: [[0,10],[.11,25],[.21,26],[.33,27],[.48,28],[.62,8],[.74,9],[.93,24]],
  rain: [[0,6],[.31,31],[.60,5],[.82,30]],
};

function drawing(strip: Strip, t: number) {
  let i = strip.length - 1;
  while (i > 0 && t < strip[i][0]) i--;
  return strip[i][1];
}

// Set the front foot at a different point in each rival’s wind-up.
// Both the drawing and the step sound use the same contact mark. Keep
// projectile release at the end of the warning for every character.
const plants = [.52,.68,.57,.72,.625];
export function plantTime(sim: Sim, kind: "aimed"|"wave") {
  return plants[routeFor(sim.boss.bounty).frame] + (kind==="wave" ? .01 : 0);
}

function prepare(sim: Sim, kind: Action, t: number) {
  if (kind !== "aimed" && kind !== "wave") return drawing(windup[kind],t);
  const contact = plantTime(sim,kind);
  const mark = kind === "aimed" ? .61 : .62;
  const at = t < contact ? mark*t/contact : mark + (1-mark)*(t-contact)/(1-contact);
  return drawing(windup[kind],at);
}

// Keep signature props, crossings, boarding and the cockpit on their own clocks.
// In rest the cursor already points to the next attack.
export function gesture(sim: Sim) {
  if (sim.phase === 3 || sim.over === "won" || sim.crossing || sim.boardingMs) return;
  if (sim.staggerMs) return;
  const a = sim.attack;
  const rest = a.state === "rest";
  const list = sim.boss.phases[sim.phase-1].attacks;
  const action = list[(a.index-Number(rest))%list.length];
  if (!action || (rest && !sim.throwMs)) return;
  const kind = action.kind;
  if (kind !== "aimed" && kind !== "spread" && kind !== "wave" && kind !== "rain") return;
  if (a.state === "telegraph") return prepare(sim,kind,1-a.ms/action.telegraphMs);
  if (!rest && !a.fired) return drawing(windup[kind],1);
  if (rest || action.kind === "spread") return drawing(followThrough[kind],1-sim.throwMs/380);
  // nextMs includes any fractional tick left over from the last release.
  // Start the cycle on the launch drawing even on the first shortened beat.
  if (sim.throwMs === 380) return repeat[action.kind][0][1];
  return drawing(repeat[action.kind],1-a.nextMs/action.intervalMs);
}

// Ribcage position relative to the planted feet, in the 400-unit drawing.
// A forward lunge moves the target toward the hunter even though the shoes
// stay on the same spot. Ease both axes, leaving shots in flight untouched.
const ribs = [
  [-9,158],[10,177],[-15,161],[-42,138],[-8,96],[-5,147],[1,184],[0,178],
  [-19,91],[-24,134],[-47,109],[-16,128],[14,178],[-4,143],[-9,138],[-8,185],
  [0,158],[11,166],[0,154],[-19,139],[-43,138],[-25,144],[12,155],[3,172],
  [-48,114],[-52,100],[-36,123],[-23,146],[-10,116],[-6,139],[7,163],[6,176],
];
export function followTorso(sim: Sim, move?: { lean: number; height: number }) {
  const b = sim.arena.boss;
  const frame = gesture(sim);
  const rest = sim.phase < 3 ? (sim.arena.width > 400 ? 106 : 78) : 67;
  const ink = actorScale(sim);
  const height = frame !== undefined ? ribs[frame][1]*ink : move?.height ?? rest;
  const lean = frame !== undefined ? ribs[frame][0]*ink : move?.lean ?? -6;
  if (move) {
    b.focus = height;
    b.lean = lean;
    return;
  }
  b.focus += Math.max(-6,Math.min(6,height-b.focus));
  b.lean += Math.max(-5,Math.min(5,lean-b.lean));
}

export function aimX(sim: Sim) {
  const b = sim.arena.boss;
  const sway = sim.stance?.balance.body ?? 0;
  return b.x + 42 + b.lean + 45*sway*actorScale(sim)/.65;
}

export function aimY(sim: Sim) {
  const b = sim.arena.boss;
  const dip = sim.stance?.balance.body ?? 0;
  return b.y + b.h - b.focus + 44*dip*actorScale(sim)/.65;
}
