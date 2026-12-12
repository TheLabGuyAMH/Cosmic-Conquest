import { ARCADE_HERO as H, ARCADE_STEP_MS as tick } from "@shared/arcade";
import type { Sim } from "./sim";
import { aimSide } from "./crossing";
import { ease, foot, mix, pose } from "./acrobat";
import { groundLeg, runningPose, standingPose } from "./stride";

// Belt and leading glove on each 314-unit drawing. Keep the hand attached
// even when the player holds fire while sliding away from the target.
const ink = [
  [119,257,292,183,.205],[85,253,304,198,.202],[85,254,298,205,.201],[76,258,298,219,.203],
  [85,246,288,207,.202],[97,249,261,199,.205],[107,251,276,196,.204],[141,251,291,173,.204],
  [176,258,272,190,.202],[172,257,282,168,.202],[186,259,297,153,.201],[187,245,289,117,.201],
  [192,244,299,256,.196],[107,248,250,199,.205],[84,245,215,212,.204],[84,248,219,213,.20],
];

// Reversing into a dash does not reverse automatic fire. Use the other
// glove so retreating shots exit behind the scarf, never through the chest.
const rear = [[31,234],[38,220],[34,221],[37,234],[27,232],[45,209],[56,237],[62,241]];
export function dashPose(sim: Sim, alpha: number) {
  const h = sim.hero;
  const ms = Math.max(0,H.dashMs-h.dashMs-(1-alpha)*tick);
  const body = sim.act < 2 || h.launchRun ? runningPose(sim) : standingPose(sim,true);
  const lean = ease(ms/54)*(1-ease((ms-99)/70));
  const height = mix(body.height,h.grounded ? 22 : 29,lean);
  const frame = [0,1,2,3,3,3,4,5,6,7][Math.min(9,Math.floor(ms/16))];
  function skate(far: boolean) {
    const leg = groundLeg(body,far);
    const from = {x:leg.x,y:leg.y+body.height,tilt:leg.tilt};
    const reach = far ? h.grounded ? {x:23,y:16.2,tilt:0} : {x:-11,y:11,tilt:.91}
      : {x:-36,y:6,tilt:.62};
    return foot(from,reach,lean);
  }
  const art = pose(body,frame,height,-7*lean,0,skate(true),skate(false),ink,"rush");
  if (h.dashDir !== aimSide(sim)) {
    const [x,y] = rear[frame];
    const scale = ink[frame][4];
    art.handX = (art.shift+(x-art.beltX)*scale)*art.scale;
    art.handY = (height+(art.beltY-y)*scale)*art.scale;
  }
  return art;
}

export function recoilPose(sim: Sim, ms: number, contact = -1) {
  const body = standingPose(sim,false);
  const kick = ease(ms/105)*(1-ease((ms-115)/90));
  // The fall can start above a moving lift. Hold the open pose until
  // floor contact, then fold over the planted boots on the finish clock.
  const down = contact >= 0 ? ease(contact/185) : 0;
  const lost = sim.over === "lost";
  const frame = contact >= 0 ? 13+Math.min(2,Math.floor(contact/65))
    : Math.min(lost ? 12 : 14,8+Math.floor(ms/31));
  const height = 38-6*kick-12*down;
  const shift = -4*kick-5*down;
  const far = {x:17+12*kick-shift,y:height-5.8-13*kick,tilt:-.48*kick};
  const near = {x:-18+13*kick-shift,y:height-5.8-12*kick,tilt:.46*kick};
  return pose(body,frame,height,shift,0,far,near,ink,"rush");
}
