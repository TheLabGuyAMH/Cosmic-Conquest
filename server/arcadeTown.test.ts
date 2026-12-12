import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ARCADE_HERO as H, ARCADE_STEP_MS as tick, routeFor } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, type ArcadeInput } from "../client/src/arcade/sim.js";
import { beforeMove, kick, moveHunter, type Lift } from "../client/src/arcade/movement.js";
import { standingPose, groundLeg } from "../client/src/arcade/stride.js";
import { inFlight } from "../client/src/arcade/acrobat.js";
import { watch, listen, swing, drawTown, type StreetLife } from "../client/src/arcade/town.js";

const idle = {left:false,right:false,jump:false,dash:false,fire:false,special:false};
function land(wide:boolean,vy:number,act=0) {
  const s = newSim(ARCADE_BOSSES["red-sands"],"normal",8,wide);
  s.reel = 0;
  s.act = act;
  const y = s.arena.ground-96;
  const l:Lift = {x:51,y,w:118};
  const h=s.hero;
  Object.assign(h,{x:104, y:y-H.height-2, vy, grounded:false, airMs:155});
  s.ledges = [l];
  function advance(input:Partial<ArcadeInput>={}) {
    const ride = beforeMove(s);
    s.events=[];
    s.t += tick;
    l.y = y;
    moveHunter(s,{...idle,...input},ride,false);
  }
  advance();
  assert.ok(h.grounded);
  return {s,l,h,advance,y};
}

test("the whole foot rides the dip and return, harder landings travel farther and rest has no drift",()=>{
  for(const wide of [true,false]) {
    const hard = land(wide,610),soft = land(wide,205);
    for(let i=1;i<=54;i++){
      for(const a of [hard,soft]){
        a.advance();
        assert.equal(a.h.y+H.height,a.l.y);
        assert.equal(a.h.grounded,true);
        assert.ok(Math.abs(a.l.y-a.y)<8);
        assert.equal(a.s.events.includes("land"),false);
      }
      if(i===4) assert.ok(hard.l.y-soft.l.y>4);
    }
    assert.equal(hard.l.y,hard.y);
    assert.equal(hard.l.spring,undefined);
  }
});

test("a sideways jump has one short spring window, distinct from the powered car",()=>{
  for(const wide of [true,false]) for (const act of [0,1,2]){
    const {advance,l,h,s} = land(wide,555,act);
    advance();
    assert.equal(kick(l),0);
    for(let i=0;i<5;i++) advance();
    assert.ok(kick(l)>100);
    const compressed = standingPose(s,true);
    assert.ok(compressed.height<38);
    for (const far of [true,false]) assert.equal(groundLeg(compressed,far).y,-5.8);
    advance({right:true,jump:true});
    assert.ok(s.events.includes("spring"));
    assert.ok(h.liftDrift>114 && !h.grounded);
    for(let i=0;i<3;i++) advance({right:true});
    const boosted=inFlight(s,true,1);
    const neutral=inFlight({...s,hero:{...h,liftDrift:0}},true,1);
    assert.ok(neutral.flight!.angle-boosted.flight!.angle>.035);
    assert.ok(boosted.flight!.far.x>neutral.flight!.far.x);
    advance({left:true});
    assert.equal(h.liftDrift,0);
    const late=land(wide,555,act);
    for(let i=0;i<18;i++)late.advance();
    late.advance({right:true,jump:true});
    assert.equal(late.h.liftDrift,0);
    assert.ok(!late.s.events.includes("spring"));
    const drop=land(wide,611,act);
    drop.advance({drop:true});
    for(let i=0;i<6;i++)drop.advance();
    assert.ok(drop.h.y+H.height>drop.l.y && !drop.h.grounded);
  }
});

test("in each location, only foreground play can affect the crowd and hanging lamps",()=>{
  for (const [id,boss] of Object.entries(ARCADE_BOSSES)) for(const wide of [true,false]) {
    const sheet = "client/public/game/serial/town-"+routeFor(id).frame+".webp";
    assert.ok(readFileSync(sheet).length>4096);
    const s=newSim(boss,"normal",23,wide), town:StreetLife={};
    const x=101;
    assert.equal(watch(s,town,x),0);
    s.hero.x=x+20;
    assert.equal(watch(s,town,x),1);
    s.events=["special"];
    listen(town,s);
    assert.equal(watch(s,town,x),3);
    assert.ok(swing(town.shock,x,s.t+110,78)>.2);
    s.t+=2400;
    assert.ok(Math.abs(swing(town.shock,x,s.t,78))<.05);
    assert.equal(watch(s,town,x),1);
    for (const act of [0,1,2]) {
      s.act=act;
      const pose=(d:number)=>{
        const frames:number[]=[];
        drawTown(s,town,d,(f,x,y,size,o,opacity)=>{
          assert.ok(f>=0&&f<16&&Number.isInteger(f)&&size>0&&opacity>0&&opacity<=1);
          assert.ok(y>=24 && y<=s.arena.ground);
          frames.push(x);
        });
        return frames;
      };
      const start=pose(0);
      assert.ok(start.length>=8);
      assert.equal(JSON.stringify(start)===JSON.stringify(pose(150)),act===2);
    }
  }
});
