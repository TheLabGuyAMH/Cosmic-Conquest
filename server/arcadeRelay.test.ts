import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_STEP_MS as dt, routeFor } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { callCrew, advanceCrew, flight, returnCrew } from "../client/src/arcade/relay.js";
import { aimX, aimY } from "../client/src/arcade/gesture.js";

const bosses = Object.values(ARCADE_BOSSES);
const idle = { fire:false, jump:false, dash:false, special:false, left:false, right:false };

test("each call plays a full cycle, with a single beat per landing or swoop", () => {
  for (const boss of bosses) for (const wide of [true,false]) for (const phase of [1,2,3] as const) {
    const s=newSim(boss,"normal",5,wide);
    s.phase=phase;
    const world=routeFor(boss.bounty).frame;
    callCrew(s);
    const p=s.projectiles[0];
    const frames=new Set<number>();
    let up=false, down=false, sounds=0, planted=false, lastBeat=-Infinity;
    while(p.x>0) {
      s.events.length=0;
      p.age!+=dt;
      p.px=p.x;
      p.py=p.y;
      advanceCrew(s,p,dt);
      if (p.age!<0) continue;
      const pose=flight(world,p.age!);
      frames.add(pose.frame);
      assert.equal(p.y,s.arena.ground-pose.rise);
      if(pose.feet) {
        planted=true;
        if (world!==0 && pose.land>=dt) assert.equal(p.x,p.px);
        assert.ok(Math.abs(pose.feet-pose.rise)<=9);
      }
      assert.ok(p.vx<=0 && Math.abs(p.vy)<640);
      if(p.vy<-150) up=true;
      if(p.vy>150) down=true;
      if(s.events.includes("crewBeat")) {
        assert.ok(p.age!-lastBeat>800 && pose.land<dt && p.x<=s.arena.width);
        lastBeat=p.age!;
        sounds++;
      }
      assert.ok(p.age!<3000);
    }
    assert.equal(frames.size,12);
    assert.equal(planted,[0,1,3].includes(world));
    assert.ok(up && down && sounds>=1 && sounds<=4);
  }
});

test("the return hits the leaning rider and only clears live shots", () => {
  for(const boss of bosses) {
    const s=newSim(boss,"normal",17,true);
    const shot={x:95,y:110,px:95,py:110,r:8,vx:0,vy:122,pink:false};
    const warning={...shot,age:-180,warningMs:280};
    s.projectiles.push(shot,warning);
    s.returnPass={...shot,sx:95,sy:110,elapsed:0};
    returnCrew(s,dt);
    assert.deepEqual(s.projectiles,[warning]);
    s.arena.boss.lean=13;
    s.arena.boss.focus=51;
    returnCrew(s,515-dt);
    assert.deepEqual(s.impact,{x:aimX(s),y:aimY(s)});
    assert.equal(s.returnPass,undefined);
    assert.deepEqual(s.events,["crash"]);
  }
});

test("all showers have separate warning clocks and a clear lead for a catch", () => {
  const columns=new Set<number>();
  for (const boss of bosses) for(const [j,phase] of boss.phases.entries()) {
    for(const [index,a] of phase.attacks.entries()) {
      if (a.kind!=="rain") continue;
      for(const wide of [false,true]) for(const mode of ["normal","easy"] as const) for(const seed of [1,17,1024,43521]) {
        const s=newSim(boss,mode,seed,wide);
        s.act=2;
        s.reel=0;
        s.phase=j+1;
        s.hero.hurtMs=10000;
        s.attack={index,state:"telegraph",ms:5,nextMs:0,fired:0};
        let drops=0;
        for(let t=0;t<377 && drops<a.count;t++) {
          step(s,idle);
          if(s.attack.fired===drops) continue;
          drops++;
          const p=s.projectiles.at(-1)!;
          assert.ok(p.warningMs && p.age!<0 && p.vx===0);
          columns.add(p.x%40);
          for(const q of s.projectiles) {
            if (q===p || !q.warningMs || q.motion) continue;
            if(q.age!<0 || ((q.pink || p.pink) && q.y<104)) assert.ok(Math.abs(q.x-p.x)>=40);
          }
        }
        assert.equal(drops,a.count);
      }
    }
  }
  assert.ok(columns.size>1);
});
