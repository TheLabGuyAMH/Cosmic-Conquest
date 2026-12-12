import { ARCADE_HERO as H, ARCADE_STEP_MS as tick } from "@shared/arcade";
import { aimSide } from "./crossing";
import { aimX, aimY } from "./gesture";
import type { BodyPose, Piece } from "./stride";
import type { Sim } from "./sim";

// Belt and shoulder centres on the 314-unit ink drawings. The helmet,
// buckle and tanks stay together. Arms have their own world-space pivots.
const pins = [
  [172,281,177,196],[172,281,176,196],[169,281,175,196],[170,281,178,196],
  [137,263,183,173],[119,263,166,176],[103,261,153,185],[106,261,161,178],
  [182,260,188,169],[183,259,188,162],[177,261,185,168],[177,266,183,175],
  [179,279,182,187],[181,279,181,187],[123,277,149,182],[106,278,147,196],
];
const ink = .179;
const arm = .046;
const upper = Math.hypot(290,43)*arm;
const reach = 530*arm;
const offset = -77*arm;
export type Aim = {
  index:number; x:number; y:number; elbowX:number; elbowY:number;
  upperAngle:number; pitch:number; swing:number;
};

// Solve the elbow first. Relative to the line of fire, the tip is
// 'offset' above the elbow. Solve that perpendicular offset exactly
// so a close target can't pull the projectile across the hunter's nose.
export function sight(sim: Sim, body: BodyPose, alpha: number): BodyPose {
  const { hero:h, arena:a } = sim;
  const turn = body.flight?.angle ?? 0;
  const run = body.key === "runner";
  const beat = body.phase*Math.PI/56;
  const distance = (h.firedAt?.x ?? aimX(sim))-h.x-H.width/2;
  const drop = (h.firedAt?.y ?? aimY(sim))-h.y-H.height;
  const level = -drop / Math.max(1,Math.abs(distance));
  const index = run ? 4+body.frame%4 : body.key === "tumble"
    ? h.grounded ? (body.frame===14 ? 15 : 14) : h.vy < -150 ? 8 : h.vy < 85 ? 9 : h.vy < 394 ? 10 : 11
    : sim.act===2 && level>.36 ? (level>.75 ? 13 : 12) : body.frame%4;
  const [bx,by,sx,sy] = pins[index];
  const {height,scale,shift} = body;
  const x = shift+ink*((sx-bx)*Math.cos(turn)-(sy-by)*Math.sin(turn));
  const y = -height+ink*((sy-by)*Math.cos(turn)+(sx-bx)*Math.sin(turn));
  const side = aimSide(sim);
  const dx = distance*side/scale-x;
  const dy = drop/scale-y;
  const low = h.grounded && h.y+H.height >= a.ground;
  const chase = sim.act !== 2;
  const direction = chase ? 0 : Math.atan2(dy,dx);
  // The impulse bends the elbow, then the glove settles before the
  // next report. Keep this independent of stride and animation rate.
  const elapsed = 1000/H.fireRate-h.fireCooldown-(1-alpha)*tick;
  const kick = elapsed>0 && elapsed<101 ? Math.sin(Math.PI*elapsed/101)**2 : 0;
  const bend = .51 + .42*kick + .24*Math.max(0,-direction) + (run ? .09*Math.cos(beat) : 0);
  const lateral = upper*Math.sin(bend)+offset;
  // Street shots cross the low lane .41 screen widths past the hand.
  // The endpoint moves horizontally as the arm turns. Solve the small
  // correction for height against that fixed run.
  let pitch = 0;
  if (chase && low) {
    for (let i=0;i<8;i++) {
      const tipY = y + upper*Math.sin(pitch+bend)+reach*Math.sin(pitch)+offset*Math.cos(pitch);
      pitch = Math.atan2(-27-tipY*scale,a.width*.41);
    }
  } else if (!chase) {
    pitch = direction-Math.asin(Math.min(1,lateral/Math.max(1,Math.hypot(dx,dy))));
  }
  const upperAngle = pitch+bend;
  const elbowX=x+upper*Math.cos(upperAngle), elbowY=y+upper*Math.sin(upperAngle);
  const handX=elbowX+reach*Math.cos(pitch)-offset*Math.sin(pitch);
  const handY=elbowY+reach*Math.sin(pitch)+offset*Math.cos(pitch);
  const swing = run ? -.65+.59*Math.sin(beat) : body.flight ? -.59+.33*Math.sin(turn) : -.98;
  return { ...body, handX:handX*scale, handY:-handY*scale,
    aim:{index,x,y,elbowX,elbowY,upperAngle,pitch,swing} };
}

// All drawings are rigid. Pin the invisible centre of each square texture
// to the same joint as the simulation, including on the smaller stage.
export function sleeves(body: BodyPose, parts: Piece[]) {
  const {index,x,y,elbowX,elbowY,upperAngle,pitch,swing} = body.aim!;
  const {scale,height,shift} = body;
  const [bx,by] = pins[index];
  function piece(frame:number, px:number, py:number, u:number, v:number, angle:number, s:number, far=false): Piece {
    const edge = frame===-1 ? 314 : 627;
    const dx=(edge/2-u)*s, dy=(edge/2-v)*s;
    return {sheet:frame===-1 ? "shoulders" : "sleeves",frame:frame===-1 ? index : frame,
      x:(px+dx*Math.cos(angle)-dy*Math.sin(angle))*scale,
      y:(py+dx*Math.sin(angle)+dy*Math.cos(angle))*scale,size:edge*s*scale,angle,far};
  }
  // Keep the same trailing arm through the entire stride. Swapping
  // drawings at the back of the swing would teleport the glove.
  const bent = body.key === "braced";
  parts.unshift(bent ? piece(3,x+4,y,434,176,swing+.75,.051,true)
    : piece(2,x+4,y,493,253,swing,.064,true));
  parts.push(piece(-1,shift,-height,bx,by,body.flight?.angle ?? 0,ink),
    piece(0,x,y,154,318,upperAngle-Math.atan2(43,290),arm),
    piece(1,elbowX,elbowY,75,345,pitch,arm));
  return parts;
}
