import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceVolley } from "../client/src/arcade/volley.js";
import { ARCADE_HERO as H, ARCADE_STEP_MS } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim,step } from "../client/src/arcade/sim.js";
import { overlapsHero, visor } from "../client/src/arcade/contact.js";
import { hunterFrame } from "../client/src/arcade/hunter.js";
const idle={left:false,right:false,jump:false,dash:false,special:false,fire:false};
function play(wide:boolean) {
  const s=newSim(ARCADE_BOSSES["red-sands"],"normal",33,wide);
  s.reel=0;
  s.act=2;
  s.hero.x=105;
  return s;
}

test("a stamp meets the glass before the chest and the impact holds the pose",()=>{
  for(const wide of [false,true]) for(const hp of [1,3]){
    const s=play(wide),h=s.hero;
    h.hp=hp;
    const cap=visor(s)!;
    const x=cap.x, y=cap.y-32;
    assert.ok(!overlapsHero(s,{x,y,r:8}));
    assert.ok(!overlapsHero(s,{x:x-30,y:cap.y,r:5}));
    for (const dy of [0,5,10,15,20,25])
      assert.ok(overlapsHero(s,{x,y:cap.y+dy,r:3}));
    s.projectiles.push({x,y,px:x,py:y,vx:0,vy:267,r:9,pink:true,motion:"stamp",age:0});
    for(let i=0;i<14&&!s.injury;i++)step(s,idle);
    assert.ok(s.injury?.visor?.articulated);
    assert.ok(s.arena.ground-s.injury.y>65);
    assert.ok(s.injury.y<h.y-10);
    assert.equal(h.hp,hp-1);
    assert.equal(s.projectiles.length,0);
    assert.equal(h.vx,-100);
    const pose=structuredClone(s.injury.visor);
    const clock=s.attack.ms;
    const original=h.y;
    for(let i=0;i<5;i++){
      step(s,idle);
      assert.deepEqual(s.injury.visor,pose);
      assert.equal(h.y,original);
      assert.equal(h.hurtMs,H.hurtMs);
      assert.equal(s.attack.ms,clock);
    }
    if(hp>1){
      step(s,idle);
      assert.ok(h.hurtMs<H.hurtMs && h.y<original);
    }
  }
});

test("a parry covers the same glass, a duck clears high shots and a dash remains protected",()=>{
  for(const wide of [true,false]) {
    const s=play(wide),h=s.hero;
    step(s,{...idle,jump:true});
    const cap=visor(s)!;
    const x=cap.x,y=cap.y-14;
    s.projectiles.push({x,y,px:x,py:y,vx:0,vy:0,r:5,pink:true});
    step(s,{...idle,jump:true});
    assert.equal(s.stats.parries,1);
    assert.equal(h.hp,H.hp);
    assert.equal(s.projectiles.length,0);
    const low=play(wide);
    const high={...visor(low)!,r:5};
    for(let i=0;i<7;i++)step(low,{...idle,drop:true});
    assert.ok(!overlapsHero(low,high));
    assert.ok(overlapsHero(low,{...high,x:low.hero.x+11,y:low.arena.ground-11}));
    const dash=play(wide);
    step(dash,{...idle,dash:true});
    assert.equal(visor(dash),undefined);
  }
});

test("the collar turns with the jump and contracts during a complete roll",()=>{
  for (const wide of [false,true]) {
    const s=play(wide);
    let tucked=0,open=0;
    for(let i=0;i<44;i++){
      step(s,{...idle,jump:i===0,fire:true,jumpHeld:true});
      const frame=hunterFrame(s,true);
      const cap=visor(s);
      if(!frame.articulated)continue;
      if(Math.cos(frame.flight?.angle??0)<0){
        assert.equal(cap,undefined);
        tucked++;
      } else if (cap) {
        assert.ok(cap.y<s.hero.y+H.height-18);
        open++;
      }
    }
    assert.ok(tucked>=3 && open>20);
  }
});

test("the overhead fan still leaves the standing lane clear without clipping the score strip",()=>{
  for(const boss of Object.values(ARCADE_BOSSES)) for(const wide of [true,false]) for (const phase of [1,2,3]) {
    const s=newSim(boss,"normal",7,wide);
    s.act=2;
    s.phase=phase;
    s.reel=0;
    const index=boss.phases[phase-1].attacks.findIndex(p=>["stamp","skip","tide","gust","orbit"].includes(p.kind));
    assert.ok(index>=0);
    s.attack={index,state:"telegraph",ms:5,nextMs:0,fired:0};
    step(s,idle);
    step(s,idle);
    const fan=s.projectiles.filter(p=>!p.motion&&!p.crew);
    assert.equal(fan.length,phase+2);
    for(const p of fan){
      assert.ok(p.vx<0);
      // Integrate the opening arc all the way to the hunter. A straight
      // projection of the initial bearing misses the curved part.
      for(let i=0;i<360 && p.x>s.hero.x+11;i++){
        p.age!+=ARCADE_STEP_MS;
        advanceVolley(p,ARCADE_STEP_MS);
        assert.ok(p.y>56);
        assert.ok(!overlapsHero(s,p));
      }
      assert.ok(p.x<=s.hero.x+11 && p.y<s.arena.ground-85);
    }
  }
});
