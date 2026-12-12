import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_HERO as H, ARCADE_STEP_MS as tick, routeFor } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { layStreet, streetSpeed } from "../client/src/arcade/course.js";
import { beforeMove, moveHunter } from "../client/src/arcade/movement.js";
import { newSim, step, type Sim } from "../client/src/arcade/sim.js";
import { hunterParts, standingPose } from "../client/src/arcade/stride.js";

const idle = { fire:false, left:false, right:false, jump:false, dash:false, special:false };
const near = (x:number,y:number) => assert.ok(Math.abs(x-y)<1e-6, x+" vs "+y);

// Isolate the moving ground from enemy attacks and hit stops.
function advance(s: Sim, buttons: Partial<Parameters<typeof step>[1]> = {}) {
  const ride = beforeMove(s);
  s.travelMs += tick;
  s.t += tick;
  layStreet(s);
  moveHunter(s, { ...idle,...buttons }, ride, false);
}
function board(wide=true, act=0, boss=ARCADE_BOSSES["red-sands"]) {
  const s = newSim(boss, "normal", 82, wide);
  s.reel = 0;
  s.act = act;
  s.hero.x = wide ? 157 : 99;
  let jumped = false;
  for(let i=0;i<780;i++) {
    const car = s.ledges.find(l=>l.ferry);
    const jump = !jumped && !!car && car.x-s.hero.x < streetSpeed(s.arena.width)*.34;
    jumped ||= jump;
    advance(s,{jump,jumpHeld:true});
    if(s.events.includes("ferry")) {
      assert.ok(jumped && s.hero.grounded && car);
      return { s, car };
    }
  }
  throw Error("Missed "+boss.bounty+" "+act+" "+wide);
}

test("each chase car takes the landing, holds the boots through both banks and only starts once",()=>{
  for(const wide of [true,false]) for(const act of [0,1]) for(const boss of Object.values(ARCADE_BOSSES)) {
    const {s,car}=board(wide,act,boss);
    const h=s.hero;
    const x=h.x-car.x, y=car.y;
    const shoes=()=>hunterParts(standingPose(s,true)).filter(p=>p.sheet==="runner" && p.frame===14);
    const feet=shoes();
    for(let n=1;n<=76;n++) {
      advance(s);
      assert.equal(h.grounded,true);
      near(h.x-car.x,x);
      near(h.y+H.height,car.y);
      near(h.stepTravel,0);
      if(n===3) assert.ok(car.y>y+1);
      if(n===38) {
        assert.ok(car.y<y-24);
        assert.ok(standingPose(s,true).height<35);
      }
      shoes().forEach((f,i)=>{near(f.x,feet[i].x);near(f.y,feet[i].y);});
      assert.ok(!s.ledges.some(l=>l!==car && l.x>car.x && l.x<car.x+car.w));
    }
    assert.equal(car.ferry?.power,0);
    advance(s,{jump:true});
    for(let i=0;i<35;i++) advance(s);
    assert.equal(s.events.filter(e=>e==="ferry").length,1);
  }
});

test("jumping from a speeding roof carries momentum, steering against it cancels it, dropping clears the first dip",()=>{
  for(const wide of [true,false]) for(const action of ["launch","steer","drop"]) {
    const {s,car}=board(wide);
    if(action==="drop"){
      advance(s,{drop:true});
      for(let i=0;i<10;i++) {
        advance(s);
        assert.ok(!s.hero.grounded && s.hero.y+H.height>car.y);
      }
      continue;
    }
    for(let i=0;i<37;i++) advance(s);
    advance(s,{jump:true});
    const x=s.hero.x;
    assert.ok(s.hero.liftDrift>185);
    for(let i=0;i<13;i++) advance(s,{left:action==="steer"});
    if(action==="steer") {
      near(s.hero.liftDrift,0);
      assert.ok(s.hero.x<x);
    } else assert.ok(s.hero.x>x+29);
  }
});

test("running underneath does not sound the bell and a real full jump starts it on contact",()=>{
  for(const leap of [false,true]){
    const s=newSim(ARCADE_BOSSES["heart-of-luna"],"normal",82,true);
    s.reel=0;
    s.hero.x=147;
    s.travelMs=routeFor(s.boss.bounty).ms*.36-720;
    let starts=0;
    for(let i=0;i<49;i++){
      step(s,{...idle,fire:true,jump:leap && i===0,jumpHeld:leap});
      if(s.events.includes("ferry"))starts++;
    }
    assert.equal(starts,Number(leap));
  }
});
