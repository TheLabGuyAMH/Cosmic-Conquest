import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { stanceDrawing } from "../client/src/arcade/stance.js";
import { balance, absorbHit, callLevel, preparation } from "../client/src/arcade/acting.js";
import { aimX, aimY } from "../client/src/arcade/gesture.js";

const rest = {fire:false,jump:false,left:false,right:false,dash:false,special:false};

test("the five recorded calls have individual radio meter rhythms and close when playback stops",()=>{
  const rhythms=new Set<string>();
  for(let world=0;world<5;world++){
    const strip=Array.from({length:80},(_,i)=>callLevel(world,(i+.5)/15));
    assert.deepEqual([...new Set(strip)].sort(),[0,4,5,6]);
    assert.equal(callLevel(world),0);
    assert.equal(callLevel(world,-1),0);
    assert.equal(callLevel(world,5.2),0);
    assert.equal(strip.at(-1),0);
    rhythms.add(strip.join(""));
  }
  assert.equal(rhythms.size,5);
});

test("a burst of hits starts one recoil and the actor recovers before the next call",()=>{
  const heights = new Set<number>();
  for(const boss of Object.values(ARCADE_BOSSES)) {
    const s=newSim(boss,"normal",88,true);
    s.act=2;
    s.reel=0;
    const hit=balance();
    s.events=["hit"];
    absorbHit(s,hit);
    assert.ok(hit.body > 0 && hit.flinch>0);
    heights.add(hit.body);
    let sounds=Number(s.events.includes("brace"));
    let peak=0;
    for(let i=0;i<95;i++){
      s.events=i===3 ? ["hit"] : [];
      absorbHit(s,hit);
      sounds+=Number(s.events.includes("brace"));
      peak=Math.max(peak,hit.body);
    }
    assert.equal(sounds,1);
    assert.ok(peak>.04 && peak<.17);
    assert.ok(Math.abs(hit.body)<.0001 && hit.flinch===0);
  }
  assert.equal(heights.size,5);
});

test("the captain's meter pauses and kicks again with the final word",()=>{
  assert.equal(callLevel(2,3.1),0);
  assert.equal(callLevel(2,3.5),6);
  assert.equal(callLevel(2,4.2),0);
});

test("on both screens the spark stays above the belt and the upper body takes the hit",()=>{
  for (const boss of Object.values(ARCADE_BOSSES)) for (const wide of [false,true]) {
    const s=newSim(boss,"normal",88,wide);
    s.act=2;
    s.reel=1;
    let contacts=0;
    let motion=0;
    for(let i=0;i<62;i++){
      step(s,{...rest,fire:true});
      assert.ok(s.stance);
      if(s.events.includes("brace")){
        assert.ok(s.events.includes("hit"));
        contacts++;
        assert.ok(aimX(s)>s.arena.boss.x+42+s.arena.boss.lean);
        assert.ok(aimY(s)>s.arena.boss.y+s.arena.boss.h-s.arena.boss.focus);
      }
      for(const alpha of [0,.25,.5,.75,1]){
        const p=stanceDrawing(s,s.stance,alpha);
        const b=s.arena.boss;
        const high=b.py+(b.y-b.py)*alpha+b.h-p.contact.y;
        assert.ok(high>p.size*.36 && high<p.size*.65,boss.bounty);
        assert.ok(Math.abs(p.contact.x-p.x)<p.size*.19);
        motion=Math.max(motion,Math.abs(p.angle));
      }
    }
    assert.ok(contacts>0 && motion>.01,boss.bounty);
  }
});

test("all ten first and second round preparations expose the full sequence without shortening the warning",()=>{
  for (const boss of Object.values(ARCADE_BOSSES)) for (const phase of [1,2]) {
    const s=newSim(boss,"normal",9,true);
    s.act=2;
    s.phase=phase;
    s.reel=0;
    s.bossHp=s.bossMaxHp*(phase===1?1:.6);
    const frames=new Set<number>();
    for(let i=0;i<84;i++){
      step(s,rest);
      const p=preparation(s);
      if(p!==undefined){
        assert.ok(s.stance);
        const part=stanceDrawing(s,s.stance,1);
        assert.equal(part.sheet,'flourish');
        assert.equal(s.cue,null);
        frames.add(p);
      }
    }
    assert.deepEqual([...frames],[0,1,2,3]);
    assert.equal(s.attack.state,"telegraph");
    assert.equal(s.attack.ms,boss.phases[phase-1].attacks[0].telegraphMs);
    assert.equal(preparation(s),undefined);
    assert.equal(s.stance,undefined);
  }
});
