import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { actorScale, aimX, aimY } from "../client/src/arcade/gesture.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { signature } from "../client/src/arcade/rivals.js";
import { bedHeight, bedWidth, boarding, rail, takeSeat } from "../client/src/arcade/boarding.js";
import { routeFor, ARCADE_HERO as H } from "../shared/arcade.js";

const idle = {fire:false,jump:false,dash:false,special:false,left:false,right:false};

test("each rival loads the jump, clears the roof and compresses it once before attacking",()=>{
  const rhythms = new Set<string>();
  for(const boss of Object.values(ARCADE_BOSSES)) for(const wide of [true,false]) {
    const s=newSim(boss,"normal",3,wide);
    const {arena:a,arena:{boss:b}}=s;
    s.act=2;s.reel=0;s.bossHp=s.bossMaxHp*.6;
    const frames=new Set<number>(), beats:string[]=[];
    const groundScale=actorScale(s);
    let peak=0,landed=false;
    for(let tick=0;tick<58;tick++) {
      step(s,idle);
      if(s.events.includes("vault")) beats.push("up"+tick);
      if(s.events.includes("board")) beats.push("down"+tick);
      const jump=boarding(s);
      if(!jump) continue;
      assert.equal(s.attack.state,"rest");
      assert.equal(s.stance,undefined);
      const sole=b.y+b.h;
      frames.add(jump.frame);
      assert.equal(jump.size,groundScale);
      // Rightmost thread of the cape on the longest landing drawing.
      if(routeFor(boss.bounty).frame===2 && jump.frame===14)
        assert.ok(b.x+42+jump.dx+152*jump.size<=a.width-3);
      assert.ok(Math.abs(sole-jump.height-aimY(s))<.001);
      assert.equal(b.x+42+jump.lean,aimX(s));
      assert.ok(sole<=a.ground+.001 && aimY(s)>70);
      // The triggering shot comes after the last walking step.
      if(!s.events.includes("phase")) assert.equal(b.x,b.px);
      if(jump.air<0) assert.equal(sole,a.ground);
      if(jump.land>=0) {
        assert.equal(jump.approach,0);
        assert.ok(Math.abs(sole-(a.ground-jump.roof))<.001);
        if(jump.roof<bedHeight(routeFor(boss.bounty).frame,wide)-.4) landed=true;
      }
      peak=Math.max(peak,a.ground-sole);
    }
    assert.equal(actorScale(s),groundScale);
    assert.deepEqual([...frames],Array.from({length:16},(_,i)=>i));
    assert.match(beats.join(","),/^up\d+,down\d+$/);
    rhythms.add(beats.join(","));
    assert.ok(peak>bedHeight(routeFor(boss.bounty).frame,wide)+36 && landed,boss.name+" "+peak);
    assert.equal(s.attack.state,"telegraph");
  }
  assert.equal(rhythms.size,5);
});

test("a counter or hit at the top of a leap settles on the floor before the train arrives",()=>{
  for (const big of [true,false]) {
    const s=newSim(ARCADE_BOSSES["red-sands"],"normal",9,true);
    s.act=2;s.reel=0;
    const a=s.arena,b=a.boss;
    s.bossHp=Math.ceil(s.bossMaxHp*s.boss.phases[1].at);
    const index=s.boss.phases[0].attacks.findIndex(a=>a.kind==="stamp");
    s.attack={index,state:"telegraph",ms:58,fired:0,nextMs:0};
    b.y-=59;b.py=b.y;
    const x=aimX(s),y=b.y+b.h-105;
    s.shots.push({x,y,px:x,py:y,vx:0,vy:0,big,damage:big?10:1});
    step(s,idle);
    assert.ok(s.events.includes("hit"));
    assert.equal(s.events.includes("parry"),big);
    assert.equal(s.phase,1);
    assert.ok(s.staggerMs && !s.boardingMs);
    let landings=0;
    for(let i=0;i<65 && !s.boardingMs;i++) {
      step(s,idle);
      assert.ok(Math.abs(b.y-b.py)<10);
      assert.equal(s.projectiles.length,0);
      if(s.events.includes("scuff")) landings++;
    }
    assert.equal(landings,1);
    assert.equal(b.y+b.h,a.ground);
    assert.equal(boarding(s)?.frame,0);
    assert.equal(s.staggerMs,0);
  }
});

test("pushing off a slide transfers momentum once and trades protection for control",()=>{
  for(const wide of [true,false]) for(const dir of [-1,1]) for(const reverse of [false,true]) {
    const s=newSim(ARCADE_BOSSES["red-sands"],"normal",1,wide);
    const h=s.hero;
    s.reel=0;s.act=2;
    h.x=wide?226:dir>0?42:182;
    for(let i=0;i<5;i++) {
      step(s,{...idle,dash:i===0,jump:i===1,jumpHeld:true,left:dir<0,right:dir>0});
      assert.ok(h.grounded && h.dashMs>0);
    }
    step(s,{...idle,jumpHeld:true,left:reverse?dir>0:dir<0,right:reverse?dir<0:dir>0});
    assert.ok(s.events.includes("jump"));
    assert.ok(!h.grounded && h.vy < -550 && !h.dashMs && h.dashCooldown>300);
    assert.ok(reverse?h.liftDrift===0:dir*h.liftDrift>100);
    assert.ok(dir*h.vx<=H.speed);
    step(s,{...idle,jump:true,dash:true});
    assert.ok(!s.events.includes("jump") && !s.events.includes("dash"));
  }
});

test("an airborne dash has no foothold to push off",()=>{
  const s=newSim(ARCADE_BOSSES["red-sands"],"normal",1,true);
  s.act=2;s.reel=0;
  step(s,{...idle,jump:true});
  for(let i=0;i<14;i++) {
    step(s,{...idle,dash:i===0,jump:i===2,right:true});
    assert.ok(!s.events.includes("jump"));
    if(i===7) assert.ok(s.hero.dashMs>0);
  }
});

test("the flatbed stays under the rider and the cab comes alongside before the driver sits",()=>{
  for(const boss of Object.values(ARCADE_BOSSES)) for(const wide of [true,false]){
    const s=newSim(boss,"normal",3,wide);
    const world=routeFor(boss.bounty).frame;
    const {arena:a,arena:{boss:b}}=s;
    s.act=2;s.reel=0;s.bossHp=s.bossMaxHp*.6;
    const ground=actorScale(s);
    for(let n=0;n<94;n++) {
      step(s,idle);
      if(n<55) continue;
      assert.equal(actorScale(s),ground);
      assert.ok(Math.abs(rail(s)-bedHeight(world,wide))<=4.01);
      const offDeck=a.ground-b.y-b.h-rail(s);
      assert.ok(Math.abs(offDeck-(signature(s)?.lift ?? 0)*.39)<.01);
      assert.ok(b.x+42+bedWidth(wide)/2<a.width);
      if(n===92 && world===2)assert.ok(b.x+42+(wide ? .77 : .57)*153<a.width-2);
    }
    s.bossHp=s.bossMaxHp*.28;
    const sequence=new Set<number>();
    let last=1;
    for(let n=0;n<20;n++) {
      step(s,idle);
      const seat=takeSeat(s);
      if(!seat)continue;
      sequence.add(seat.frame);
      assert.equal(seat.size,ground);
      assert.ok(seat.approach<=last);
      last=seat.approach;
      if(n)assert.equal(aimY(s),b.y+b.h-seat.height);
      if(n>=6)assert.ok(Math.abs(b.y+b.h+rail(s)-a.ground)<.01);
    }
    assert.deepEqual([...sequence],[15,14,13]);
    assert.ok(last<.02);
    assert.equal(s.phase,3);
    assert.equal(takeSeat(s),undefined);
  }
});
