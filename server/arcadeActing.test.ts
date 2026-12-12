import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { stanceParts } from "../client/src/arcade/stance.js";
import { balance, expression, absorbHit, callFace, preparation } from "../client/src/arcade/acting.js";
import { aimX, aimY } from "../client/src/arcade/gesture.js";

const rest = {fire:false,jump:false,left:false,right:false,dash:false,special:false};

test("the five recorded calls have independent mouth timing and close when playback stops",()=>{
  const rhythms=new Set<string>();
  for(let world=0;world<5;world++){
    const strip=Array.from({length:80},(_,i)=>callFace(world,(i+.5)/15));
    assert.deepEqual([...new Set(strip)].sort(),[0,4,5,6]);
    assert.equal(callFace(world),0);
    assert.equal(callFace(world,-1),0);
    assert.equal(callFace(world,5.2),0);
    assert.equal(strip.at(-1),0);
    rhythms.add(strip.join(""));
  }
  assert.equal(rhythms.size,5);
});

test("a hit moves the chest first, the head follows, and the hands recover before the next call",()=>{
  const heights = new Set<number>();
  for(const boss of Object.values(ARCADE_BOSSES)) {
    const s=newSim(boss,"normal",88,true);
    s.act=2;
    s.reel=0;
    const hit=balance();
    s.events=["hit"];
    absorbHit(s,hit);
    assert.ok(hit.body > hit.head && hit.head>0);
    assert.equal(expression(s,hit).face,10);
    heights.add(hit.body);
    let sounds=Number(s.events.includes("brace"));
    let peak=0;
    for(let i=0;i<95;i++){
      s.events=i===3 ? ["hit"] : [];
      absorbHit(s,hit);
      sounds+=Number(s.events.includes("brace"));
      peak=Math.max(peak,hit.head);
      if(i===6) assert.equal(expression(s,hit).face,11);
    }
    assert.equal(sounds,1);
    assert.ok(peak>.04 && peak<.17);
    assert.ok(Math.abs(hit.body)<.0001 && Math.abs(hit.head)<.0001);
  }
  assert.equal(heights.size,5);
});

test("on both screens normal shots hit the moving chest, and the two neck pivots meet through the recoil",()=>{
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
        const parts=stanceParts(s,s.stance,alpha);
        const [shirt,head]=parts.slice(-2);
        assert.equal(parts.length,8);
        assert.ok(head.frame<12 && shirt.frame>=12 && shirt.frame<=15);
        const dx=shirt.x+Math.sin(shirt.angle)*86*shirt.size/320 - (head.x-Math.sin(head.angle)*100*head.size/320);
        const dy=shirt.y-Math.cos(shirt.angle)*86*shirt.size/320 - (head.y+Math.cos(head.angle)*100*head.size/320);
        assert.ok(Math.hypot(dx,dy)<.001);
        motion=Math.max(motion,Math.abs(head.angle-shirt.angle));
      }
    }
    assert.ok(contacts>0 && motion>.05,boss.bounty);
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
      if(p){
        assert.ok(s.stance);
        const part=stanceParts(s,s.stance,1).at(-1)!;
        assert.equal(part.frame,p.frame);
        assert.equal(s.cue,null);
        frames.add(part.frame);
      }
    }
    assert.deepEqual([...frames],[16,17,18,19]);
    assert.equal(s.attack.state,"telegraph");
    assert.equal(s.attack.ms,boss.phases[phase-1].attacks[0].telegraphMs);
    assert.equal(preparation(s),undefined);
    assert.equal(s.stance,undefined);
  }
});
