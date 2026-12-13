import { test } from "node:test";
import assert from "node:assert/strict";
import { routeFor } from "../shared/arcade.js";
import { bedHeight } from "../client/src/arcade/boarding.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim,step } from "../client/src/arcade/sim.js";
import { overlapsHero } from "../client/src/arcade/contact.js";
import { breakVolley, cover, scattering, tokenPose } from "../client/src/arcade/volley.js";
import slots from "../client/src/generated/foley.json";

const idle={left:false,right:false,jump:false,dash:false,special:false,fire:false};

test("stars clear their neighbours on both screens and the fan leaves the releasing hand together",()=>{
  const kinds=new Set<string>();
  for(const boss of Object.values(ARCADE_BOSSES)) for(const [i,phase] of boss.phases.entries()) {
    for(const [index,a] of phase.attacks.entries()) for(const wide of [true,false]) {
      if(!["griddle","chute","return","pendulum","blowhole","stamp","orbit","skip","gust","tide","spread"].includes(a.kind))continue;
      kinds.add(a.kind);
      const s=newSim(boss,"normal",7,wide);
      s.act=2;s.phase=i+1;s.reel=0;
      if(i)s.arena.boss.y-=i===1 ? bedHeight(routeFor(boss.bounty).frame,wide) : 106;
      s.attack={index,state:"telegraph",ms:a.telegraphMs,fired:0,nextMs:0};
      for(let j=0;j<144&&!s.projectiles.length;j++) step(s,idle);
      const fan=s.projectiles.filter(p=>p.volley);
      assert.ok(fan.length>=3);
      const star=fan.find(p=>p.pink);
      if(!star) assert.ok(a.kind==="spread" && !a.pink);
      for(const p of fan){
        assert.equal(p.px,fan[0].px);
        assert.equal(p.py,fan[0].py);
      }
      for(let t=2;t<=40;t++){
        step(s,idle);
        if(t<16)continue;
        for(const p of fan)for(const q of fan) {
          if(q===p) continue;
          assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>=28,a.kind+" at tick "+t);
        }
      }
    }
  }
  assert.equal(kinds.size,11);
});

test("a fan catch throws neighbours clear without buying extra cards or removing another attack",()=>{
  for(const wide of [true,false]){
    const s=newSim(ARCADE_BOSSES["red-sands"],"normal",4,wide);
    s.act=2;s.reel=0;s.phase=3;
    const {hero:h,arena:a}=s;
    h.x=110;h.grounded=false;h.y=a.ground-119;
    const x=h.x+11,y=h.y+23;
    cover(s,{x,y},false);
    const [star,first,second,far,last]=s.projectiles;
    const earlier={...first,volley:{...first.volley!,at:-500},x:x+55};
    const locked={x,y:68,px:x,py:68,r:10,vx:0,vy:180,pink:false,motion:"stamp" as const,age:-321};
    s.projectiles.push(earlier,locked);
    for(const p of s.projectiles) if(p.volley) p.y=y-37*p.volley.slot;
    step(s,{...idle,jump:true});
    assert.equal(s.stats.parries,1);
    assert.equal(s.meter,1);
    assert.equal(s.bossHp,s.bossMaxHp);
    assert.equal(s.hero.hp,3);
    assert.equal(s.events.filter(e=>e==="scatter").length,1);
    assert.deepEqual(s.projectiles,[far,last,earlier,locked]);
    for(const p of [star,first,second]) assert.ok(!s.projectiles.includes(p));
    assert.equal(s.catchPoint?.loose?.length,2);
    for(const bit of s.catchPoint!.loose!){
      const thrown=scattering(bit,148);
      assert.ok(thrown.x>bit.x && thrown.y<bit.y);
      assert.equal(scattering(bit,266).opacity,0);
    }
    for(let i=0;i<18;i++)step(s,idle);
    assert.equal(s.catchPoint,undefined);
    assert.equal(s.stats.parries,1);
  }
  assert.ok(slots.scatter>0 && slots.scatter!==Number(slots.parry));
});

test("the five flying props bank with the trajectory, face the throw and return to level",()=>{
  for(let world=0;world<5;world++) {
    const frames=new Set<number>();
    const p={x:50,y:80,px:54,py:80,r:7,vx:-1,vy:0,pink:false,age:0};
    for(let i=0;i<40;i++){
      p.age=i*1000/60;
      const art=tokenPose(p,world);
      frames.add(art.face);
      assert.ok(!art.flip && art.angle===0);
    }
    assert.equal(frames.size,6);
    p.py=74;
    assert.ok(tokenPose(p,world).angle<0);
    p.py=87;p.px=48;
    const rising=tokenPose(p,world);
    assert.ok(rising.flip && rising.angle>0);
  }
});

test("a falling star can reach an open palm on the same tick as a rising visor",()=>{
  for(const wide of [true,false]) for(const glove of [true,false]) for(const pink of [true,false]){
    const s=newSim(ARCADE_BOSSES["red-sands"],"normal",4,wide);
    s.act=2;s.reel=0;
    step(s,{...idle,jump:true});
    const h=s.hero,x=h.x+11,y=h.y-(wide?43:39), before=h.y;
    const p={x,y,px:x,py:y,r:7,vx:0,vy:240,pink};
    assert.ok(!overlapsHero(s,p,10));
    s.projectiles.push(p);
    step(s,{...idle,jump:glove});
    const caught=glove&&pink;
    assert.equal(s.stats.hitsTaken,Number(!caught));
    assert.equal(s.stats.parries,Number(caught));
    assert.equal(s.meter,Number(caught));
    if(caught) {
      assert.equal(s.projectiles.length,0);
      assert.ok(before-h.y<10 && h.vy < -420);
      assert.equal(h.guardMs,0);
      assert.ok(h.parryMs && h.contact);
    }
  }
});

test("a centre star only knocks the two closest stamps out of seven",()=>{
  const s=newSim(ARCADE_BOSSES["red-sands"],"normal",4,true);
  s.act=2;s.phase=3;s.reel=0;
  const fan=Array.from({length:7},(_,slot)=>{
    const y=168+34*(slot-3);
    return {x:226,y,px:226,py:y,r:7,vx:-125,vy:0,pink:slot===3,volley:{at:1,slot,dx:0,dy:0}};
  });
  s.projectiles.push(...fan);
  const tossed=breakVolley(s,fan[3])!;
  assert.deepEqual(tossed.map(p=>p.y).sort((a,b)=>a-b),[134,202]);
  assert.deepEqual(s.projectiles.map(p=>p.volley!.slot),[0,1,3,5,6]);
});

test("both early and last-tick catches deflect only until fire resumes",()=>{
  for(const late of [false,true]){
    const s=newSim(ARCADE_BOSSES["red-sands"],"normal",4,true);
    s.act=2;s.reel=0;
    step(s,{...idle,jump:true});
    const h=s.hero;
    const send=(y:number,pink:boolean)=>{
      const x=h.x+11;
      s.projectiles.push({x,y,px:x,py:y,r:7,vx:0,vy:pink?240:0,pink});
    };
    send(h.y+(late?-43:10),true);
    step(s,{...idle,jump:true,fire:true});
    assert.equal(h.parryMs,305);
    for(let tick=1;tick<=13;tick++){
      send(h.y+22,false);
      step(s,{...idle,fire:true});
      assert.equal(s.stats.hitsTaken,Number(tick===13));
      assert.equal(s.events.includes("shot"),tick===13);
    }
  }
});
