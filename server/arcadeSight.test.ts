import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_HERO as H, ARCADE_STEP_MS as tick } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { aimSide } from "../client/src/arcade/crossing.js";
import { aimX, aimY } from "../client/src/arcade/gesture.js";
import { beforeMove, moveHunter } from "../client/src/arcade/movement.js";
import { hunterFrame } from "../client/src/arcade/hunter.js";
import { hunterParts } from "../client/src/arcade/stride.js";

const idle = {fire:true,left:false,right:false,dash:false,special:false,jump:false};
const near = (a:number,b:number) => assert.ok(Math.abs(a-b)<.001,a+" vs "+b);
function arena(wide=true) {
  const s = newSim(ARCADE_BOSSES["red-sands"],"normal",12,wide);
  s.reel = 0;
  s.act = 2;
  return s;
}

test("the painted tip and the travelling star agree through a running burst on both screens",()=>{
  for(const wide of [true,false]) for (const act of [0,2] as const) {
    const s=arena(wide), h=s.hero;
    s.act=act;
    let reports=0;
    for(let n=0;n<64;n++) {
      step(s,{...idle,right:n<15,left:n>28,jump:n===23,jumpHeld:false});
      if(!s.events.includes("shot")) continue;
      const art=hunterFrame(s,true);
      assert.ok(art.articulated && art.aim);
      const forearm=hunterParts(art).at(-1)!;
      assert.equal(forearm.sheet,"sleeves");
      const c=Math.cos(forearm.angle), d=Math.sin(forearm.angle);
      const k=forearm.size/627;
      const x=forearm.x+((605-313.5)*c-(268-313.5)*d)*k;
      const y=forearm.y+((605-313.5)*d+(268-313.5)*c)*k;
      const star=s.shots.at(-1)!;
      near(star.px,h.x+H.width/2+x);
      near(star.py,h.y+H.height+y);
      near(star.vx,H.shotSpeed*c);
      near(star.vy,H.shotSpeed*d);
      reports++;
    }
    assert.equal(reports,8);
  }
});

test("the arm turns back, reaches high and absorbs recoil without lengthening either bone",()=>{
  for (const wide of [true,false]) for (const side of [-1,1]) {
    const s=arena(wide), h=s.hero;
    h.x=158;
    s.crossing={age:370,travel:690,high:true};
    s.arena.boss.x=h.x+11-42+side*124;
    assert.equal(aimSide(s),side);
    const elbow=new Set();
    for (const height of [0,72,168]) for(let i=0;i<8;i++){
      s.arena.boss.y=s.arena.ground-height;
      h.fireCooldown=125-i*tick;
      const art=hunterFrame(s,true);
      assert.ok(art.articulated && art.aim);
      const {x,y,elbowX,elbowY,pitch}=art.aim;
      near(Math.hypot(elbowX-x,elbowY-y),Math.hypot(290,43)*.046);
      near(Math.hypot(art.handX/art.scale-elbowX,-art.handY/art.scale-elbowY),Math.hypot(530,77)*.046);
      near(Math.atan2(aimY(s)-h.y-H.height+art.handY,(aimX(s)-h.x-11)*side-art.handX),pitch);
      elbow.add(elbowY);
    }
    assert.ok(elbow.size>15);
  }
});

test("a tap shortens the arc progressively and opening the knees restores the hurt box",()=>{
  for(const wide of [true,false]){
    let last=0;
    for(let held=3;held<=17;held++){
      const s=arena(wide),h=s.hero;
      const start=h.y;
      let apex=0;
      for(let i=0;i<55;i++) {
        const v=h.vy,clearance=h.clearance;
        moveHunter(s,{...idle,jump:i===0,jumpHeld:i<held},beforeMove(s),false);
        apex=Math.max(apex,start-h.y);
        if(h.grounded)break;
        if(i>0)assert.ok(h.vy-v<116,"release must not remove all upward speed at once");
        if(h.released)assert.ok(clearance-h.clearance<3);
      }
      assert.ok(h.grounded);
      assert.ok(apex>=last);
      if(held===3)assert.ok(apex>39 && apex<49);
      last=apex;
    }
    assert.ok(last>104);
  }
});

test("an incoming stamp leaves contact evidence after consumption, even on defeat",()=>{
  for (const hp of [1,3]) {
    const s=arena(),h=s.hero;
    h.hp=hp;
    const x=h.x+10,y=h.y+15;
    const mark={x,y,px:x,py:y,vx:0,vy:0,pink:false,r:10,age:0,motion:"stamp" as const};
    s.projectiles=[mark];
    step(s,idle);
    assert.equal(h.hp,hp-1);
    assert.equal(s.projectiles.length,0);
    assert.deepEqual(s.injury,{x,y,at:tick,token:1});
    for(let i=0;i<14;i++)step(s,idle);
    assert.equal(!!s.injury,hp===1);
  }
});
