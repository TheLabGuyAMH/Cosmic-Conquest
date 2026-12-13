import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_HERO as H, ARCADE_STEP_MS as tick } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { beforeMove, moveHunter } from "../client/src/arcade/movement.js";
import { absorb } from "../client/src/arcade/acrobat.js";
import { finishMotion, finishSounds, hunterFrame } from "../client/src/arcade/hunter.js";
import { hunterParts, standingPose } from "../client/src/arcade/stride.js";

const rest = { fire:false, jump:false, left:false, right:false, dash:false, special:false };
const near = (x:number,y:number) => assert.ok(Math.abs(x-y)<1e-6,x+" vs "+y);
function stage(wide=true) {
  const sim = newSim(ARCADE_BOSSES["heart-of-luna"], "normal", 17, wide);
  sim.act=2;
  sim.reel=0;
  sim.hero.x=95;
  return sim;
}

function launch(dx:number,dy:number,act=2) {
  const s=stage();
  s.act=act;
  const l={x:67,y:s.arena.ground-27,w:104};
  s.ledges=[l];
  s.hero.y=l.y-H.height;
  const ride=beforeMove(s);
  assert.equal(ride,l);
  l.x+=dx;
  l.y+=dy;
  moveHunter(s,{...rest,jump:true},ride,false);
  near(s.hero.x,95+dx);
  return s;
}

test("jump momentum belongs to the lift, never the scrolling camera",()=>{
  for (const sign of [-1,1]) {
    const sim=launch(sign*1.5,-sign*.5), h=sim.hero;
    near(h.vy,-H.jumpVelocity-30*sign+H.gravity*tick/1000);
    near(h.liftDrift,sign*82);
    let last=h.x;
    for(let i=0;i<12;i++) {
      const speed=h.liftDrift;
      moveHunter(sim,rest,beforeMove(sim),false);
      near(h.x-last,speed*tick/1000);
      assert.ok(Math.abs(h.liftDrift)<=Math.abs(speed));
      last=h.x;
    }
    near(h.liftDrift,0);
    near(launch(-sign*3,0,1).hero.liftDrift,0);
  }
});

test("a countersteer, dash or parry cancels inherited sideways speed on that tick",()=>{
  for(const action of ["left","dash","parry"]) {
    const s=launch(3,0);
    const x=s.hero.x;
    near(s.hero.liftDrift,107);
    moveHunter(s,{...rest,left:action==="left",dash:action==="dash"},beforeMove(s),action==="parry");
    near(s.hero.liftDrift,0);
    near(s.hero.x,x+s.hero.vx*tick/1000);
  }
});

test("a rising deck catches the soles even before the apex, a receding one cannot",()=>{
  for(const rise of [true,false]) {
    const s=stage(), h=s.hero;
    const l={x:65,y:227,w:114};
    s.ledges=[l];
    h.y=226-H.height;
    h.grounded=false;
    h.airMs=207;
    h.vy=-35;
    const ride=beforeMove(s);
    l.y+=rise ? -2 : 2;
    moveHunter(s,rest,ride,false);
    assert.equal(h.grounded,rise);
    if (rise) {
      near(h.landingSpeed,-35+H.gravity*tick/1000+120);
      near(h.y+H.height,l.y);
      assert.equal(h.landMs,95);
      assert.ok(!s.events.includes("land"), "gentle catch should be quiet");
    }
  }
});

test("both shoes stay planted as the knees absorb the actual speed of impact",()=>{
  for (const wide of [false,true]) {
    const s=stage(wide);
    const shoes=(p:ReturnType<typeof standingPose>)=>hunterParts(p).filter(c=>c.sheet==="runner"&&c.frame===14);
    const before=shoes(standingPose(s,true));
    const soft=absorb(s,true,1,61,95);
    const hard=absorb(s,true,1,61,670);
    assert.ok(hard.height+8<soft.height);
    for (const pose of [soft,hard]) {
      const feet=shoes(pose);
      assert.equal(feet.length,2);
      feet.forEach((p,i)=>{near(p.x,before[i].x);near(p.y,before[i].y)});
    }
  }
});

test("a held leap has a single rush, an articulated tuck and a changing reach in descent",()=>{
  for(const wide of [false,true]) for(const held of [false,true]) {
    const s=stage(wide);
    const h=s.hero;
    const descent=new Set<number>();
    let rush=0, lift=0;
    for(let i=0;i<55;i++) {
      step(s,{...rest,jump:i===0,jumpHeld:held});
      rush+=Number(s.events.includes("swish"));
      lift=Math.max(lift,h.clearance);
      if (h.grounded) break;
      for (const alpha of [.25,.5,1]) {
        const art=hunterFrame(s,true,undefined,alpha);
        assert.ok(art.articulated && art.flight);
        assert.equal(hunterParts(art).length,art.aim ? 10 : 7);
        for (const boot of [art.flight.near,art.flight.far]) {
          assert.ok(Math.hypot(boot.x,boot.y)<=43, "shin must reach the ankle");
        }
        if(h.vy>170) descent.add(Math.round(art.flight.near.y*10));
      }
    }
    assert.equal(rush,held ? 1 : 0);
    assert.ok(held ? lift>17 && descent.size>22 : lift<1);
    assert.ok(h.grounded && !h.clearance);
  }
});

test("a shot in the clear space below a tuck misses, a body hit still counts",()=>{
  for (const gap of [false,true]) {
    const s=stage(), h=s.hero;
    for(let i=0;i<12;i++) step(s,{...rest,jump:i===0,jumpHeld:true});
    const x=h.x+H.width/2;
    const y=h.y+(h.vy+H.gravity*tick/1000)*tick/1000+H.height-(gap?5:32);
    s.projectiles.push({x,y,px:x,py:y,vx:0,vy:0,r:3,pink:false});
    step(s,rest);
    assert.equal(h.hp,gap?H.hp:H.hp-1);
  }
});

test("Saturn's rebound clears overlapping gears only until fire resumes",()=>{
  for(const hazard of ["round","wave","machine"]) {
    const s=stage();
    const h=s.hero;
    step(s,{...rest,jump:true});
    step(s,rest);
    const x=h.x+11,y=h.y+21;
    const ball={x,y,px:x,py:y,r:8,vx:0,vy:0,pink:false};
    // A pink gear is followed immediately by another one above it.
    s.projectiles.push({...ball,pink:true},{...ball,motion:"orbit",age:0,base:0,startY:y});
    if(hazard==="wave") s.projectiles.push({...ball,w:12,h:10,r:0});
    if(hazard==="machine") s.projectiles.push({...ball,motion:"griddle",age:0,base:0});
    step(s,{...rest,jump:true});
    assert.equal(s.stats.parries,1);
    if(hazard!=="round") {
      assert.equal(h.hp,H.hp-1);
      continue;
    }
    assert.equal(h.hp,H.hp);
    assert.equal(s.projectiles.length,0,"no lingering gear inside the hunter");
    const distant={...ball,x:x+135};
    const pending={...ball,age:-700};
    s.projectiles=[distant,pending];
    for(let n=1;n<=13;n++) {
      s.projectiles.push({...ball,y:h.y+18});
      step(s,{...rest,fire:true});
      assert.equal(s.events.includes("shot"),n===13);
      assert.equal(s.events.includes("hurt"),n===13);
      assert.deepEqual(s.projectiles,[distant,pending]);
      assert.equal(s.stats.parries,1,"no extra credit for deflected shots");
    }
  }
});

test("a late jump release keeps turning forward while the vertical impulse is trimmed",()=>{
  for(const wide of [true,false]) for(let hold=1;hold<=23;hold++) {
    const s=stage(wide);
    const h=s.hero;
    let previous=0, total=0, backwards=0, high=0;
    for(let i=0;i<58;i++){
      step(s,{...rest,jump:i===0,jumpHeld:i<hold});
      if(h.grounded) break;
      const art=hunterFrame(s,false);
      assert.ok(art.articulated && art.flight);
      const angle=art.flight.angle;
      const stepAngle=Math.atan2(Math.sin(angle-previous),Math.cos(angle-previous));
      assert.ok(Math.abs(stepAngle)<.64,"continuous turn at "+hold+" / "+i);
      total+=stepAngle;
      high=Math.max(high,total);
      if (total<5.9) backwards=Math.min(backwards,stepAngle);
      previous=angle;
    }
    assert.ok(h.grounded);
    if(hold<10) {
      assert.ok(high<Math.PI/2);
      assert.ok(Math.abs(total)<.03);
    } else {
      assert.ok(backwards>-.001);
      assert.ok(Math.abs(total-2*Math.PI)<.03,hold+" ticks held, swept "+total);
    }
  }
});

test("the hunter hits the floor once, brakes and finishes both gestures before the score page",()=>{
  for(const wide of [true,false]) for(const result of ["lost","won"] as const) {
    for(const rise of [0,77,155]) for(const speed of [-210,0,657]) {
      const s=stage(wide);
      s.over=result;
      const h=s.hero;
      h.y-=rise;
      h.vy=speed;
      h.vx=118;
      const frames=new Set<number>();
      const start=JSON.stringify(s);
      const cues=[];
      let prior=0;
      for(let ms=0;ms<=1530;ms+=5){
        const f=finishMotion(s,ms);
        const art=hunterFrame(s,false,f);
        const x=f.x;
        assert.ok(x>=prior && x<s.arena.width && Number.isFinite(art.sole));
        if (f.contact>100) near(prior,x);
        prior=x;
        frames.add(art.frame);
        if (ms) cues.push(...finishSounds(s,ms-5,ms));
      }
      assert.deepEqual(cues,finishSounds(s,0,1530));
      if(result==="lost") assert.deepEqual(cues,["sit"]);
      else assert.deepEqual(cues,rise ? ["land","salute"] : ["salute"]);
      if(rise===155 && speed<0) assert.deepEqual([...frames],Array.from({length:16},(_,i)=>i));
      assert.ok(frames.has(15));
      assert.equal(start,JSON.stringify(s));
    }
  }
});

test("the upright ending matches the 84-unit in-play silhouette in both layouts",()=>{
  for(const wide of [true,false]) {
    const s=stage(wide);
    const stance=standingPose(s,true);
    for(const result of ["won","lost"] as const) {
      s.over=result;
      const f=finishMotion(s,result==="won" ? 1500 : 0);
      const art=hunterFrame(s,false,f);
      assert.ok(!art.articulated);
      assert.equal(art.frame,result==="won" ? 15 : 0);
      // Measured non-transparent spans, without the shared outline.
      const span=(result==="won" ? 232 : 234)*art.size/256;
      assert.ok(Math.abs(span/stance.scale-84)<2);
    }
  }
});
