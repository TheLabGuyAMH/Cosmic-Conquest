import { ARCADE_HERO as H } from "@shared/arcade";
import { aimSide } from "./crossing";
import { hunterFrame } from "./hunter";
import type { Projectile, Sim } from "./sim";

// In local stage units the glass is 24 above the belt standing and 21
// above it at a run. Only its inner circle counts. The turn, belt shift,
// compressed knees and drawing scale all come from the same pose as the art.
export function visor(sim: Sim) {
  const h=sim.hero;
  const body=hunterFrame(sim,h.fireCooldown>0);
  if (!body.articulated || h.dashMs || h.duckMs>=83) return;
  const running=body.key==="runner";
  const lean=running ? 10 : body.key==="tumble" ? 7 : 5;
  const height=running ? 21 : 24;
  const angle=body.flight?.angle ?? 0;
  const c=Math.cos(angle),s=Math.sin(angle);
  const upright=Math.max(0,c)*(1-h.duckMs/100);
  // The folded silhouette already fits the torso during the tuck. Pull
  // the extra area into the chest so a flip clears a low shot either way.
  if (upright<.18) return;
  const forward=body.shift+lean*c+height*s;
  const up=body.height+height*c-lean*s;
  const x=h.x+H.width/2;
  const y=h.y+H.height;
  const rise=36+(up*body.scale-36)*upright;
  return {x:x+aimSide(sim)*forward*body.scale*upright,y:y-rise,r:7.5*body.scale*upright};
}

// A rounded segment joins the collar and glass so a small shot cannot
// slip through between two separate circles. The same boundary accepts
// a parry before it takes a heart. Ground waves keep the original low lane.
export function overlapsHero(sim:Sim, p:Pick<Projectile,"x"|"y"|"r"|"w"|"h">, reach=0) {
  const h=sim.hero;
  const duck=Math.min(20,h.duckMs/5);
  const left=h.x+3, top=h.y+3+duck, right=h.x+H.width-3;
  const bottom=h.y+H.height-1-(reach ? 0 : h.clearance);
  if (p.w!==undefined && p.h!==undefined) {
    return p.x-reach<right && p.x+p.w+reach>left && p.y-reach<bottom && p.y+p.h+reach>top;
  }
  const x=Math.max(left,Math.min(p.x,right));
  const y=Math.max(top,Math.min(p.y,bottom));
  const r=p.r+reach;
  if ((p.x-x)**2+(p.y-y)**2<r*r) return true;
  // Don't solve joints for the other end of the room.
  const mx=h.x+H.width/2;
  if (p.y>top+8+r || p.y<h.y-45-r || Math.abs(p.x-mx)>53+r) return false;
  const cap=visor(sim);
  if (!cap) return false;
  const my=top+7;
  const dx=cap.x-mx,dy=cap.y-my;
  const along=((p.x-mx)*dx+(p.y-my)*dy)/Math.max(.01,dx*dx+dy*dy);
  const u=Math.max(0,Math.min(1,along));
  return (p.x-mx-dx*u)**2+(p.y-my-dy*u)**2 < (cap.r+r)**2;
}
