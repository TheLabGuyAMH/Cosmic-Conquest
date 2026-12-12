import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_HERO as H, ARCADE_STEP_MS as tick } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { beforeMove, moveHunter } from "../client/src/arcade/movement.js";
import { runningPose, standingPose, hunterParts, legAt } from "../client/src/arcade/stride.js";
import { hunterFrame } from "../client/src/arcade/hunter.js";
import { createControls, releaseAll, takeInput } from "../client/src/arcade/controls.js";
import { drivePad, edges, readPad } from "../client/src/arcade/gamepad.js";

const neutral = { fire:false, jump:false, left:false, right:false, dash:false, special:false };
function duel(wide=true) {
  const sim = newSim(ARCADE_BOSSES["heart-of-luna"], "normal", 17, wide);
  sim.act = 2;
  sim.reel = 0;
  return sim;
}
const near = (a: number,b: number) => assert.ok(Math.abs(a-b)<1e-6, a+" vs "+b);

test("both legs keep their lengths and both soles clear the street through the entire cycle",()=>{
  const sim = duel();
  for(let d=0;d<112;d+=.125) {
    sim.hero.stride=d;
    const pose=runningPose(sim);
    const pieces=hunterParts(pose);
    assert.equal(pieces.length,7);
    for(const offset of [0,56]) {
      const {x,y,kneeX,kneeY,tilt,planted}=legAt(d+offset,pose.height);
      near(Math.hypot(kneeX,kneeY+pose.height),21.5);
      near(Math.hypot(kneeX-x,kneeY-y),21.5);
      assert.ok(kneeY > -pose.height);
      for(const tip of [-4,14]) {
        const bottom=y+Math.sin(tilt)*tip+5.8*Math.cos(tilt);
        assert.ok(bottom<1e-6);
        if(planted) near(bottom,0);
      }
    }
  }
});

test("an interpolated planted foot follows the road or lift even at the stage boundary",()=>{
  for (const wide of [true,false]) for(const deck of ["road","lift","arena"]) {
    const sim=duel(wide), h=sim.hero;
    h.stride=13;
    if(deck==="road") sim.act=0;
    if(deck==="lift") {
      sim.ledges=[{x:15,y:195,w:125}];
      h.y=195-H.height;
    }
    h.x=(wide ? 36 : 33)+.5;
    const ride=beforeMove(sim);
    if(ride) ride.x+=1.5;
    moveHunter(sim,{...neutral,left:true},ride,false);
    const surface=ride ? 1.5 : deck==="road" ? -(wide ? 177 : 139)*tick/1000 : 0;
    near(h.stepTravel,h.x-h.px-surface);
    for(const alpha of [0,.25,.5,.9,1]) {
      const pose=runningPose(sim,alpha);
      const leg=legAt(pose.phase,pose.height);
      assert.ok(leg.planted);
      const boot=h.px+alpha*(h.x-h.px)+leg.x*pose.scale;
      near(boot-alpha*surface,h.px-13+19*pose.scale);
    }
  }
});

test("quiet lift carries, distinct footfalls on metal and road, no footsteps in flight",()=>{
  const sim=duel();
  const l={x:10,y:190,w:178};
  sim.ledges=[l];
  sim.hero.y=l.y-H.height;
  sim.hero.stride=55;
  const ride=beforeMove(sim);
  l.x+=2;
  moveHunter(sim,neutral,ride,false);
  near(sim.hero.stride,55);
  assert.deepEqual(sim.events,[]);
  moveHunter(sim,{...neutral,right:true},beforeMove(sim),false);
  assert.deepEqual(sim.events,["rung"]);
  const road=duel();
  road.act=0;
  road.hero.stride=55;
  step(road,neutral);
  assert.deepEqual(road.events,["heel"]);
  const d=road.hero.stride;
  step(road,{...neutral,jump:true});
  for(let i=0;i<20;i++) {
    step(road,neutral);
    near(road.hero.stride,d);
    assert.ok(!road.events.includes("heel"));
  }
});

test("the moving hunter aims down the street, level and up at the driver",()=>{
  const sim=duel();
  const h=sim.hero;
  for(const [aim,height] of [[0,24],[4,60],[8,105]]) {
    sim.arena.boss.y=h.y+H.height-height-27;
    for(let i=0;i<4;i++) {
      h.stride=28*i;
      const pose=runningPose(sim);
      assert.equal(pose.frame,i+aim);
      assert.ok(pose.handX>29 && pose.handX<43);
    }
  }
  step(sim,{...neutral,right:true,fire:true});
  const pose=hunterFrame(sim,true);
  near(sim.shots[0].px,h.x+H.width/2+pose.handX);
  near(sim.shots[0].py,h.y+H.height-pose.handY);
});

test("a dash pressed late in recovery remembers the direction once and expires on a drop",()=>{
  for(const [delay,trigger] of [[60,true],[123,false]] as const) {
    const sim=duel();
    sim.hero.x=153;
    sim.hero.dashCooldown=delay;
    step(sim,{...neutral,dash:true,left:true});
    let count=0;
    for(let i=0;i<38;i++) {
      step(sim,{...neutral,right:true});
      if(sim.events.includes("dash")) {count++;assert.equal(sim.hero.dashDir,-1);}
    }
    assert.equal(count,trigger?1:0);
  }
  const sim=duel();
  sim.hero.queuedDash=1;
  sim.ledges=[{x:0,y:200,w:125}];
  sim.hero.y=200-H.height;
  moveHunter(sim,{...neutral,drop:true},beforeMove(sim),false);
  assert.equal(sim.hero.queuedDash,0);
  assert.equal(sim.hero.dashMs,0);
});

test("stick drift, pressure, digital precedence, held buttons and release",()=>{
  const pad=(x:number,...pressed:number[])=>readPad({axes:[x,0],buttons:Array.from({length:16},(_,i)=>({pressed:pressed.includes(i)}))});
  const c=createControls(), rest=pad(.13), go=pad(.54,0,1,2,3);
  near(rest.axis,0);
  near(pad(-1).axis,-1);
  near(pad(-1,15).axis,1);
  drivePad(c,go,edges(go,rest));
  const input=takeInput(c);
  near(input.axis!,.5);
  assert.ok(input.jump && input.jumpHeld && input.dash && input.special && !input.fire);
  drivePad(c,go,edges(go,go));
  const hold=takeInput(c);
  assert.ok(!hold.jump && hold.jumpHeld && !hold.dash && !hold.special && !hold.fire);
  c.keys.left=true;
  const sim=duel();
  step(sim,takeInput(c));
  assert.ok(sim.hero.vx<0);
  releaseAll(c);
  const clear=takeInput(c);
  assert.ok(!clear.axis && !clear.left && !clear.jumpHeld && !clear.jump);
});

test("both shoes stay put across idle, burst recoil, scarf and aim changes",()=>{
  const sim=duel();
  const shoes=(firing:boolean)=>hunterParts(standingPose(sim,firing)).filter(p=>p.frame===14 && p.sheet==="runner");
  const planted=shoes(false);
  assert.equal(planted.length,2);
  const frames=new Set();
  for (const aim of [14,53,125]) for (const firing of [false,true]) for(let i=0;i<96;i++) {
    sim.arena.boss.y=sim.arena.ground-aim-27;
    sim.t+=tick;
    sim.hero.fireCooldown=firing ? (i%8)*15.625 : 0;
    frames.add(standingPose(sim,firing).frame);
    shoes(firing).forEach((shoe,n)=>{
      near(shoe.x,planted[n].x);
      near(shoe.y,planted[n].y);
    });
  }
  assert.equal(frames.size,16);
});

test("a diagonal stick runs across a lift and a deliberate downward tilt drops through",()=>{
  for (const [x,y,drop] of [[.7,.7,false],[-.78,.62,false],[.26,.86,true],[0,1,true]] as const) {
    const sim=duel(), c=createControls();
    sim.ledges=[{x:20,y:204,w:160}];
    sim.hero.x=90;
    sim.hero.y=204-H.height;
    const sample=readPad({axes:[x,y],buttons:[]});
    drivePad(c,sample,edges(sample,sample));
    moveHunter(sim,takeInput(c),beforeMove(sim),false);
    assert.equal(sim.hero.grounded,!drop);
    if(!drop) assert.equal(Math.sign(sim.hero.vx),Math.sign(x));
    else assert.ok(sim.hero.y>204-H.height);
  }
  const button=readPad({axes:[1,0],buttons:Array.from({length:16},(_,i)=>({pressed:i===13}))});
  assert.ok(button.down);
});
