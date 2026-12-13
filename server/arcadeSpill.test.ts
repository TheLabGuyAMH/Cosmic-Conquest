import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { aimX, aimY, gesture } from "../client/src/arcade/gesture.js";
import { homeMark } from "../client/src/arcade/crossing.js";
import { newSim, step, reportOf } from "../client/src/arcade/sim.js";
import { bounceMs, counter, curtain, debris, landingMs, recoil, scatter } from "../client/src/arcade/spill.js";
import { ARCADE_STEP_MS } from "../shared/arcade.js";

const idle = {fire:false,jump:false,dash:false,special:false,left:false,right:false};

test("a card interrupts a moving rival, carrying the chest and feet through one landing",()=>{
  for(const boss of Object.values(ARCADE_BOSSES)) for(const wide of [true,false]) {
    for(const left of [910,159]) {
      const s=newSim(boss,"normal",16,wide);
      const a=s.arena, b=a.boss;
      s.act=2;
      s.reel=0;
      s.attack={index:0,state:"telegraph",ms:1000,nextMs:0,fired:0};
      b.x-=wide ? 95 : 37;
      while(s.attack.ms>left) step(s,idle);
      const x=aimX(s),y=aimY(s);
      const start=b.y;
      s.shots.push({x,y,px:x,py:y,big:true,damage:10,vx:0,vy:0});
      step(s,idle);
      assert.ok(s.stumble);
      assert.ok(s.events.includes("parry"));
      assert.ok(Math.abs(start-b.y)<=9.01);
      assert.equal(s.attack.state,"rest");
      assert.equal(s.attack.index,1);
      const first=b.x;
      let knocks=0;
      const frames=new Set<number>();
      while(s.staggerMs>0) {
        const f=recoil(s)!;
        frames.add(f.pose);
        assert.ok(b.x<=homeMark(a.width) && b.x>=first);
        assert.ok(b.y+b.h<=a.ground && b.y+b.h>=a.ground-67.01);
        assert.ok(Math.abs(b.y+b.h+f.lift-a.ground)<.001);
        assert.equal(aimX(s),b.x+42+f.lean);
        assert.equal(aimY(s),b.y+b.h-f.height);
        if(s.events.includes("scuff")) {
          knocks++;
          assert.equal(f.pose,4);
          assert.equal(f.lift,0);
        }
        assert.equal(s.projectiles.length,0);
        step(s,idle);
      }
      assert.ok(b.x>first || first===homeMark(a.width));
      assert.equal(knocks,1);
      assert.deepEqual([...frames],[0,1,2,3,4,5,6,7]);
      assert.equal(s.stumble,undefined);
      assert.equal(b.y+b.h,a.ground);
    }
  }
});

test("mounted counters do not lift the carriage or leave a footfall in the next round",()=>{
  const s=newSim(ARCADE_BOSSES["red-sands"],"normal",17,true);
  s.act=2;
  s.reel=0;
  s.bossHp=s.bossMaxHp*.6;
  // Carry the chest target through the actual landing before aiming a card.
  for(let i=0;i<57;i++) step(s,idle);
  assert.equal(s.phase,2);
  assert.equal(s.boardingMs,0);
  s.attack={index:0,state:"telegraph",ms:707,nextMs:0,fired:0};
  const x=aimX(s),y=aimY(s);
  s.shots=[{x,y,px:x,py:y,big:true,damage:10,vx:0,vy:0}];
  step(s,idle);
  assert.ok(recoil(s));
  assert.equal(recoil(s)!.lift,0);
  s.bossHp=s.bossMaxHp*.31;
  for(let i=0;i<46;i++) {
    step(s,idle);
    assert.equal(s.phase,3);
    assert.equal(recoil(s),undefined);
    assert.ok(!s.events.includes("scuff"));
  }
});

test("the end tumble and debris cannot extend scoring and all the pieces settle",()=>{
  for(const wide of [true,false]) {
    const s=newSim(ARCADE_BOSSES["red-sands"],"normal",18,wide);
    s.reel=0;s.act=2;s.phase=3;s.bossHp=0;
    step(s,idle);
    const report=reportOf(s);
    assert.ok(report.defeated);
    const floor=s.arena.ground;
    for(let ms=0;ms<1600;ms+=ARCADE_STEP_MS){
      const c=curtain(ms,floor-105,floor,1,wide);
      if(ms>landingMs+bounceMs) assert.equal(c.foot,floor);
      for(let i=0;i<5;i++){
        const p=debris(c.after,i);
        if(c.after<0 || c.after>830) assert.equal(p,undefined);
        if(p) assert.ok(p.height>=0 && p.alpha<=1 && p.alpha>0);
      }
      step(s,{...idle,fire:true,special:true});
      assert.deepEqual(reportOf(s),report);
    }
  }
});

test("each rival has a distinct front-foot plant and recovery without moving the release",()=>{
  const feet = new Set<number>();
  const rises = new Set<string>();
  for(const boss of Object.values(ARCADE_BOSSES)){
    const s=newSim(boss,"normal",27,true);
    s.reel=0;s.act=2;
    const index=boss.phases[0].attacks.findIndex(a=>a.kind==="wave");
    const ms=boss.phases[0].attacks[index].telegraphMs;
    s.attack={index,state:"telegraph",ms,nextMs:0,fired:0};
    let plant=0;
    for(let i=0;i<90;i++) {
      step(s,idle);
      if(s.events.includes("plant")) {
        assert.equal(gesture(s),9);
        plant=s.t;
      }
      if(s.events.includes("throw")) break;
    }
    assert.ok(plant>0 && s.events.includes("throw"));
    assert.ok(Math.abs(s.t-ms)<=ARCADE_STEP_MS*2+.001);
    feet.add(Math.round(plant/ms*100));
    s.phase=2;
    counter(s);
    const poses=[];
    for (let ms=245;ms<650;ms+=20) {
      s.staggerMs=650-ms;
      poses.push(recoil(s)!.pose);
    }
    rises.add(poses.join(""));
    s.stumble={height:0,up:0,land:0};
    s.staggerMs=650;
    const settled=recoil(s)!;
    assert.equal(settled.pose,4);
    assert.equal(settled.lift,0);
  }
  assert.equal(feet.size,5);
  assert.equal(rises.size,5);
});

test("the last hit clears warnings and carries loose props away without another score event",()=>{
  const s=newSim(Object.values(ARCADE_BOSSES)[1],"normal",16,true);
  s.over="lost";
  const floor=s.arena.ground;
  const p={x:96,px:98,y:floor-110,py:floor-113,vx:0,vy:0,r:8,pink:false};
  s.projectiles.push(p);
  const before=JSON.stringify(s);
  assert.equal(scatter({...p,age:-1},floor,51),undefined);
  const a=scatter(p,floor,0)!;
  assert.equal(a.x,p.x);
  assert.equal(a.y,p.y);
  const b=scatter(p,floor,170)!;
  assert.ok(b.x<a.x && b.y>a.y && b.opacity<a.opacity);
  assert.ok(scatter({...p,y:floor-1},floor,233)!.y<floor);
  assert.equal(scatter(p,floor,275),undefined);
  assert.equal(JSON.stringify(s),before);
});
