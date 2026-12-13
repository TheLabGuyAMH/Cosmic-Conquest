import type { Projectile, Sim } from "./sim";

// The launch pushes a row of characters apart. Each keeps its forward
// velocity while the transverse impulse runs out. No steering after release.
export type Volley = { at:number; slot:number; dx:number; dy:number };
export type Knockaway = { x:number; y:number; vx:number; vy:number };

const openMs = 400;
function opening(ms:number) {
  const t=Math.max(0,Math.min(1,ms/openMs));
  return t*(2-t);
}

export function advanceVolley(p:Projectile,dt:number) {
  const v=p.volley!;
  const part=opening(p.age!)-opening(p.age!-dt);
  p.x+=p.vx*dt/1000+v.dx*part;
  p.y+=p.vy*dt/1000+v.dy*part;
}

// A machine or signature move already covers the floor. Open overhead
// like the fingers of a hand and then fly level, pink star on the low edge.
export function cover(sim:Sim,from:{x:number;y:number},machine:boolean) {
  const {phase,arena:{width,ground}}=sim;
  const speed=machine ? width>400 ? 174 : 124 : width>400 ? 132 : 106;
  const count=phase+(machine?1:2);
  const first=machine ? phase===3 ? 90 : 92 : 96;
  const gap=machine ? phase===3 ? 41 : 48 : 37;
  const {x,y}=from;
  for(let i=0;i<count;i++) {
    const dy=ground-first-i*gap-y;
    sim.projectiles.push({x,y,px:x,py:y,vx:-speed,vy:0,pink:i===0,r:7,age:0,
      volley:{at:sim.t,slot:i,dx:0,dy}});
  }
}

// Aimed spreads keep their original bearings. Separate across the throw,
// so there is daylight between neighbours well before the far wall.
export function spread(at:number,slot:number,count:number,angle:number):Volley {
  const side=25*(slot-(count-1)/2);
  return {at,slot,dx:-Math.sin(angle)*side,dy:Math.cos(angle)*side};
}

// A clean catch knocks two nearby siblings out of the same formation.
// Never remove another barrage, its caller, a falling hazard or machinery.
export function breakVolley(sim:Sim,star:Projectile) {
  const v=star.volley;
  if (!v) return;
  const loose:Knockaway[]=[];
  sim.projectiles=sim.projectiles.filter(p=>{
    const other=p.volley;
    if (!other || other.at!==v.at || p.pink || Math.abs(other.slot-v.slot)>2) return true;
    const x=p.x-star.x,y=p.y-star.y;
    const distance=Math.hypot(x,y);
    if(distance>90) return true;
    // Send the outer neighbour farther and turn both away from the glove.
    const along=distance>1 ? y/distance : Math.sign(v.slot-other.slot);
    loose.push({x:p.x,y:p.y,vx:156+Math.abs(v.slot-other.slot)*42,vy:along*142-157});
    return false;
  });
  if(loose.length) sim.events.push("scatter");
  return loose;
}

export function scattering(piece:Knockaway,ms:number) {
  const t=ms/1000;
  return {x:piece.x+t*piece.vx,y:piece.y+t*(piece.vy+535*t),angle:t*14,opacity:1-(ms/266)**2};
}

// Face the flight direction without spinning the eyes upside down. The
// falling stamp and rising bubble bank into the vertical part of the arc.
export function tokenPose(p:Projectile,world:number) {
  const age=Math.max(0,p.age??0);
  const phase=(age+(p.volley?.slot??0)*29)%578;
  const face=age<58 ? 2 : phase<102 ? 3 : phase<196 ? 5 : phase<246 ? 4 :
    phase<327 ? 1 : phase<418 ? 2 : phase<492 ? 0 : 5;
  const dx=p.x-p.px,dy=p.y-p.py;
  const tilt=Math.atan2(-dy,Math.max(1,Math.abs(dx)));
  return {face,angle:tilt*(world===2 ? .72 : .46),flip:dx>.05};
}
