import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_HERO, ARCADE_STEP_MS as dt } from "../shared/arcade.js";
import { crewMotion, crewPose } from "../client/src/arcade/crew.js";
import { advanceTumbles, knockOut, tumblePose } from "../client/src/arcade/tumble.js";
import { advanceRoute, leaveStreet, shootCrew, type Runner } from "../client/src/arcade/pursuit.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";

const cases=Object.values(ARCADE_BOSSES);
function runner(x:number, y:number, high:boolean):Runner {
  return {x,y,px:x+3,py:y,high,age:0,hp:1,flash:0,fired:true,castMs:0};
}

test("each upper route has its own flight and eight drawings, and the attack releases at the mouth",()=>{
  const paths = new Set<string>();
  for (const [world,boss] of cases.entries()) {
    const ink = new Set<number>();
    const heights = [];
    for (let tick=0; tick<120; tick++) {
      const pose=crewMotion(world,dt*tick,true);
      assert.ok(pose.lift>42 && pose.lift<140 && pose.pace>0);
      ink.add(pose.frame);
      if (tick%10===0) heights.push(Math.round(pose.lift));
    }
    paths.add(heights.join(","));
    assert.deepEqual([...ink],[16,17,18,19,20,21,22,23]);
    for(const high of [true,false]) for(const wide of [true,false]){
      const s=newSim(boss,"normal",17,wide);
      s.beat=4;
      const r=runner(wide?610:318,0,high);
      r.fired=false;
      s.runners.push(r);
      const attack=new Set<number>();
      let released=0;
      for(let i=0;i<60;i++){
        s.events.length=0;
        advanceRoute(s,dt);
        const p=crewPose(r,0);
        if(p) attack.add(p);
        if(s.events.includes("throw")){
          released++;
          assert.equal(s.projectiles[0].x,r.x-(wide?22:17));
          assert.equal(p,high?26:10);
          assert.equal(s.projectiles[0].y,r.y-5);
        }
      }
      assert.equal(s.projectiles.length,2);
      assert.equal(released,1);
      assert.deepEqual([...attack],high?[24,25,26,27]:[8,9,10,11]);
    }
  }
  assert.equal(paths.size,5);
});

test("a near miss clears the wings and a body hit carries through to the next tick",()=>{
  const s=newSim(cases[1],"normal",1,true);
  s.beat=5;
  const r=runner(384,s.arena.ground-124,true);
  r.hp=2;
  s.runners.push(r);
  assert.equal(shootCrew(s,r.x-28,r.y-7),false);
  assert.equal(shootCrew(s,r.x,r.y+12),false);
  assert.equal(shootCrew(s,r.x,r.y-7),true);
  assert.equal(crewPose(r,20),28);
  advanceRoute(s,dt);
  assert.ok(r.x>r.px-2 && r.hp===1 && r.recoil!>0);
});

test("an airborne double clears two enemies once, then lands at the street under the hunter's gravity",()=>{
  for (const boss of cases) for(const wide of [true,false]){
    const s=newSim(boss,"normal",17,wide);
    const y=s.arena.ground-25;
    const flyer=runner(97,y-113,true);
    s.runners.push(flyer);
    assert.ok(shootCrew(s,97,flyer.y));
    assert.ok(!shootCrew(s,97,flyer.y));
    const first=s.bursts[0];
    const x=97+first.vx*first.flight/1000;
    s.runners.push(runner(x,y,false),runner(x,y,false));
    const bodies=new Set<number>();
    const path=[];
    const sounds:string[]=[];
    for(let i=0;i<85;i++){
      const p=tumblePose(first);
      bodies.add(p.frame);
      if(p.landed<0) path.push(p.y);
      else assert.equal(p.y,s.arena.ground-32);
      s.events.length=0;
      advanceTumbles(s,dt);
      sounds.push(...s.events);
    }
    for(let i=2;i<path.length;i++)
      assert.ok(Math.abs(path[i]-2*path[i-1]+path[i-2]-ARCADE_HERO.gravity*(dt/1000)**2)<1e-5);
    assert.deepEqual([...bodies],[28,29,30,31]);
    assert.deepEqual(sounds.filter(e=>e==="double"||e==="splat"),["double","splat","splat"]);
    assert.equal(s.bursts.length,0);
    assert.equal(s.stats.cleared,2);
    assert.equal(s.runners.filter(r=>r.hp>0).length,1);
    assert.equal(s.bossHp,s.bossMaxHp);
    assert.equal(s.meter,0);
  }
});

test("colliding with a flyer cannot earn a double, and a new street discards unfinished falls",()=>{
  const s=newSim(cases[0],"normal",43,true);
  s.reel=0;
  const y=s.arena.ground-25;
  knockOut(s,runner(100,y-86,true),false);
  const x=tumblePose({...s.bursts[0],age:500}).x;
  s.runners.push(runner(x,y,false));
  for(let i=0;i<60;i++)advanceTumbles(s,dt);
  assert.equal(s.stats.cleared,0);
  assert.equal(s.runners[0].hp,1);
  assert.ok(!s.events.includes("double"));
  s.travelMs=9999;
  knockOut(s,runner(130,y-111,true),true);
  step(s,{left:false,right:false,jump:false,special:false,dash:false,fire:false});
  assert.equal(s.act,1);
  assert.equal(s.bursts.length,0);
});

test("a shot at the right edge leaves the landing visible on both screens",()=>{
  for (const wide of [true,false]) for (const high of [true,false]) {
    const s=newSim(cases[4],"normal",9,wide);
    const x=s.arena.width-4;
    const r=runner(x,s.arena.ground-(high?118:36),high);
    knockOut(s,r,true);
    const b=s.bursts[0];
    assert.equal(tumblePose(b).x,x);
    for(let i=0;i<70;i++) {
      b.age+=dt;
      const pose=tumblePose(b);
      if(pose.landed>0)assert.ok(pose.x<=s.arena.width-29.99);
    }
  }
});

test("street foes keep moving after the last hit without spawning another attack",()=>{
  for(const boss of cases) for(const high of [false,true]) {
    const s=newSim(boss,"normal",6,true);
    s.act=1;
    s.over="lost";
    const r=runner(187,120,high);
    r.age=1300; r.fired=false; r.flash=83;
    s.runners.push(r);
    const before=JSON.stringify(s);
    let x=r.x;
    for(let ms=10;ms<=1600;ms+=10){
      const pose=leaveStreet(s,r,ms);
      assert.ok(pose.x<x && pose.fired && pose.y<=s.arena.ground-25);
      if(ms>83) assert.equal(pose.flash,0);
      x=pose.x;
    }
    assert.ok(x<0);
    assert.equal(JSON.stringify(s),before);
  }
});

const idle={jump:false,fire:false,dash:false,left:false,right:false,drop:false,special:false};

test("the second throw waits 18 ticks on the opposite side of the star, even with a hunter right at the mouth",()=>{
  for (const boss of cases) for(const wide of [true,false]) for(const high of [true,false])
    for (const near of [true,false]) for(const elevated of [true,false]) for(const mode of ["normal","easy"] as const) {
      const s=newSim(boss,mode,1,wide);
      s.beat=40; s.reel=0;
      const r=runner(201,0,high);
      r.age=816; r.fired=false;
      s.runners.push(r);
      s.hero.x=near ? 189 : 36;
      if(elevated) {
        s.hero.y=102;
        s.hero.grounded=false;
      }
      s.hero.hurtMs=4000;
      step(s,idle);
      const [pink,token]=s.projectiles;
      assert.ok(pink.pink);
      assert.equal(s.projectiles.length,mode==="easy" ? 1 : 2);
      if(mode==="easy") continue;
      assert.ok(!token.pink && token.windupY!==undefined);
      assert.ok(token.y<=s.arena.ground-15 && token.y>48);
      if(pink.vy>=0) assert.ok(token.y<=s.arena.ground-134);
      const x=token.x;
      for(let i=0;i<90;i++){
        assert.equal(s.events.includes("pitch"),i===18);
        if(i<18) assert.ok(token.age!<0 && token.x===x);
        if(i>18) assert.ok(token.age!>0 && token.x<x);
        if(s.projectiles.includes(pink)) assert.ok(Math.abs(pink.y-token.y)>=35);
        step(s,idle);
      }
    }
});

test("a parry at the glove returns one star and one card, only the first body falls",()=>{
  for (const wide of [true,false]) {
    const speeds=[];
    for(const vy of [-200,500]){
      const s=newSim(cases[1],"normal",17,wide);
      s.beat=40; s.reel=0;
      const h=s.hero;
      h.y-=12;
      h.grounded=false;
      h.vy=vy;
      const x=h.x+18, y=s.arena.ground-31;
      s.projectiles.push({x,y,px:x,py:y,vx:-154,vy:0,r:7,pink:true,age:540});
      step(s,{...idle,jump:true});
      speeds.push(-h.vy);
      assert.equal(h.hp,ARCADE_HERO.hp);
      assert.deepEqual(s.catchPoint,{x,y,at:s.t});
      assert.equal(s.shots[0].px,x);
      assert.ok(s.shots[0].deputy && s.shots[0].vx>0);
      for (const sx of [171,279]) {
        const r=runner(sx,y,false);
        r.age=1030; r.hp=4;
        s.runners.push(r);
      }
      for(let i=0;i<20;i++) step(s,idle);
      assert.equal(s.shots.length,0);
      assert.equal(s.catchPoint,undefined);
      assert.equal(s.runners.length,1);
      assert.equal(s.runners[0].hp,4);
      assert.deepEqual([s.stats.cleared,s.stats.parries,s.meter,s.stats.shotsHit],[1,1,1,0]);
    }
    assert.ok(speeds[1]>speeds[0]+60);
  }
});

test("a hunter standing inside the warning keeps all hearts until the pitch sounds",()=>{
  for(const wide of [true,false]){
    const s=newSim(cases[1],"normal",4,wide);
    s.beat=40; s.reel=0;
    const r=runner(189,0,false);
    r.age=816; r.fired=false;
    s.runners.push(r);
    s.hero.y-=100;
    step(s,idle);
    const token=s.projectiles.find(p=>p.windupY!==undefined)!;
    // Isolate the real low pitch and stand directly in its path.
    s.projectiles=[token];
    s.runners=[];
    s.hero.x=token.x-ARCADE_HERO.width/2;
    s.hero.y=s.arena.ground-ARCADE_HERO.height;
    for(let i=1;i<=18;i++){
      assert.equal(s.hero.hurtMs,0);
      assert.equal(s.hero.hp,ARCADE_HERO.hp);
      assert.ok(token.age!<0);
      step(s,idle);
    }
    assert.ok(s.events.includes("pitch") && s.events.includes("hurt"));
    assert.equal(s.hero.hp,ARCADE_HERO.hp-1);
    assert.equal(s.injury?.token,1);
  }
});
