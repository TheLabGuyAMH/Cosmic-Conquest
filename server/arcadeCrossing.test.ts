import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { ARCADE_HERO, ARCADE_STEP_MS } from "../shared/arcade.js";
import { aimX, aimY } from "../client/src/arcade/gesture.js";
import { aimSide, crossingCue, crossingPose, leadingEdge, passDust, passStar } from "../client/src/arcade/crossing.js";
import { axle, cockpit, driverPose } from "../client/src/arcade/cockpit.js";

const idle = { left:false, right:false, jump:false, fire:false, special:false, dash:false };
const cases = Object.values(ARCADE_BOSSES);

function faceOff(boss: typeof cases[number], wide: boolean, high: boolean) {
  const sim = newSim(boss, "normal", 8, wide);
  sim.act = 2;
  sim.reel = 0;
  sim.attack.index = boss.phases[0].attacks.findIndex(a=>a.kind === (high ? "swoop" : "slide"));
  assert.ok(sim.attack.index > 0);
  sim.attack.ms = 0;
  return sim;
}

test("high and low passes cross the stage, hurt only on the way in and respect ducking and jumping", () => {
  for (const boss of cases) for (const wide of [true,false]) for (const high of [true,false]) {
    for (const dodge of [false,true]) {
      const sim = faceOff(boss,wide,high);
      const b = sim.arena.boss;
      const home = b.x;
      const frames = new Set<number>();
      let warnings = 0, live = 0, launched = false, jumped = false, returned = false;
      sim.hero.x = wide ? 167 : 93;
      for (let i=0;i<330;i++) {
        const c = sim.crossing;
        const jump = !!c && dodge && !high && !jumped && c.age > c.travel*.36;
        if (jump) jumped = true;
        step(sim,{...idle,drop:dodge && high,jump,jumpHeld:dodge});
        if (sim.attack.state === "telegraph") warnings++;
        if (sim.events.includes(high ? "swoop" : "slide")) launched = true;
        if (leadingEdge(sim)) live++;
        const pose = crossingPose(sim);
        if (pose) frames.add(pose.frame);
        if (sim.events.includes("hurt")) assert.ok(leadingEdge(sim));
        assert.ok(b.y+b.h <= sim.arena.ground+.001);
        assert.ok(Math.abs(b.x-b.px) < 16 && Math.abs(b.y-b.py)<16,
          [boss.bounty,wide,high,b.x-b.px,b.y-b.py].join(" "));
        if (dodge) assert.equal(sim.hero.x,wide ? 167 : 93);
        if (launched && !sim.crossing) { returned = true; break; }
      }
      assert.ok(returned && warnings>=65 && live>32);
      const poses = [...Array.from({length:8},(_,i)=>i+(high ? 8 : 0)),
        ...Array.from({length:16},(_,i)=>16+i)];
      assert.deepEqual([...frames].sort((x,y)=>x-y),poses);
      assert.equal(sim.hero.hp, dodge ? 3 : 2, [boss.bounty,wide,high,dodge].join(" "));
      assert.equal(b.x,home);
      assert.equal(b.y+b.h,sim.arena.ground);
    }
  }
});

test("the hunter can turn, hit the rival behind them, and keep the arena through the return",()=>{
  for (const wide of [true,false]) for (const high of [true,false]) {
    const sim = faceOff(cases[0],wide,high);
    sim.hero.x = wide ? 293 : 154;
    let sawLeft = false, leftHit = false, inAir = false;
    for (let i=0;i<270;i++) {
      const reply = aimSide(sim)<0;
      step(sim,{...idle,fire:reply});
      if (reply && sim.shots.some(s=>s.vx<0)) sawLeft = true;
      if (sim.events.includes("hit") && aimSide(sim)<0 && !leftHit) {
        leftHit = true;
        sim.bossHp = sim.bossMaxHp*.64;
      }
      if (sim.crossing) {
        assert.equal(sim.phase,1);
        if (leftHit && sim.arena.boss.y+94 < sim.arena.ground-115) inAir = true;
      }
      if (sim.phase===2) break;
    }
    assert.ok(sawLeft && leftHit && inAir);
    assert.equal(sim.phase,2);
    assert.equal(aimSide(sim),1);
    assert.ok(!sim.crossing);
  }
});

test("cards stop a pass before takeoff, and the sixteen cockpit drawings react to the throw clock",()=>{
  for (const boss of cases) for (const high of [true,false]) {
    const sim = faceOff(boss,true,high);
    sim.meter = 1;
    step(sim,idle);
    step(sim,{...idle,special:true});
    let countered = false;
    for (let n=0;n<104;n++) {
      step(sim,idle);
      assert.ok(!sim.crossing);
      if (sim.staggerMs>0) countered = true;
    }
    assert.ok(countered);
  }
  const sim = faceOff(cases[0],true,false);
  sim.attack.state="telegraph";
  const poses = new Set<number>();
  for (let ms=950;ms>0;ms-=17) {
    sim.attack.ms=ms;
    poses.add(driverPose(sim,false));
  }
  sim.attack.state="rest";
  for (let ms=380;ms>=0;ms-=17) {
    sim.throwMs=ms;
    poses.add(driverPose(sim,false));
  }
  for (let ms=650;ms>0;ms-=17) {
    sim.staggerMs=ms;
    poses.add(driverPose(sim,false));
  }
  assert.deepEqual([...poses].sort((a,b)=>a-b),Array.from({length:16},(_,i)=>i));
});


test("a phone jump has room for early and late input, and the swoop catches a jump through the torso",()=>{
  for (const mode of ["easy","normal"] as const) {
    const times = mode === "easy" ? [380,570] : [260,490];
    for (const high of [false,true]) for (const time of times) {
      const sim = faceOff(cases[0],false,high);
      sim.mode = mode;
      sim.hero.x = 93;
      let launched = false;
      for (let i=0;i<190;i++) {
        const jump = !launched && (sim.crossing?.age ?? 0) >= time;
        if (jump) launched = true;
        step(sim,{ ...idle, jump, jumpHeld:true });
      }
      assert.ok(launched);
      assert.equal(sim.stats.hitsTaken, Number(high));
    }
  }
});

test("the opening crew passes the hunter before the rival reaches the same lane",()=>{
  for (const wide of [true,false]) for (const boss of cases) {
    const sim = newSim(boss,"normal",52,wide);
    sim.act = 2;
    sim.reel = 0;
    let active = 0;
    for (let i=0;i<467;i++) {
      step(sim,idle);
      const edge = leadingEdge(sim);
      if (!edge) continue;
      active++;
      const crew = sim.projectiles.find(p=>p.crew);
      if (crew) assert.ok(crew.x+42 < edge.x);
    }
    assert.ok(active>0);
  }
});

test("the final round signals once per wind-up and drives the arm and suspension on every launch",()=>{
  for(const boss of cases) for(const mode of ["easy","normal"] as const) {
    const sim = newSim(boss, mode, 9, true);
    sim.act=2;
    sim.reel=0;
    sim.phase=3;
    sim.bossHp=sim.bossMaxHp*.3;
    sim.attack.ms=0;
    const attack=boss.phases[2].attacks[0];
    if (!("count" in attack)) assert.fail("Expected a machine");
    let warnings=0, launches=0, dip=0, lift=0;
    for (let i=0;i<360;i++) {
      // An impact freezes the pose for several ticks. Count only its onset.
      const previousThrow = sim.throwMs;
      step(sim,idle);
      if (sim.events.includes("windup")) warnings++;
      if (sim.throwMs > previousThrow) {
        assert.equal(driverPose(sim,false),9);
        assert.ok(sim.suspension.v>0);
        launches++;
      }
      dip=Math.max(dip,sim.suspension.y);
      lift=Math.min(lift,sim.suspension.y);
      if (sim.attack.state==="rest" && launches===attack.count && !sim.throwMs) break;
    }
    assert.equal(warnings,1);
    assert.equal(launches,attack.count);
    assert.ok(dip>4 && dip<10 && lift<0);
    assert.ok(Math.abs(sim.suspension.y)<1);
  }
});

test("driver and vehicle stay registered across poses on both stages",()=>{
  const aspects=[305/335,313/335,314/335,335/327,310/335];
  for(const [world,boss] of cases.entries()) for(const wide of [true,false]){
    const {width,ground,boss:rival}=newSim(boss,"normal",17,wide).arena;
    for(const lift of world < 2 ? (wide ? [104,110,116] : [86,92,98]) : [90,110,132]) {
      const r=cockpit(world,width,ground,rival.x+42,ground-lift,aspects[world]);
      if (world < 2) assert.equal(r.base,ground);
      assert.ok(r.base<=ground && r.cx + r.size/2 <= width-5);
      assert.ok(r.seatY - r.driver*.8 >= 46);
      assert.ok(r.seatX + r.driver*.42 < width);
      assert.ok(Math.abs(r.seatX - (r.driverX + 18*r.driver/384)) < .01);
      assert.ok(Math.abs(r.seatY - (r.driverY + 145*r.driver/384)) < .01);
    }
  }
});

test("the tire edges in the two vehicle paintings meet the same road",()=>{
  for (const [world,h,tires] of [
    [0,305,[[95,299],[199,289]]],
    [1,314,[[101,305],[145,302],[207,297],[268,291]]],
  ] as const) for (const size of [146,181,204,218]) {
    const { angle, margin } = axle(world, size);
    for (const [x,y] of tires) {
      const after = (x-167.5)*Math.sin(angle)+(y-h/2)*Math.cos(angle);
      const gap = (h/2-after)*size/335 - margin;
      assert.ok(Math.abs(gap)<1.5);
    }
  }
});

test("two final-round counters leave one attack to dodge on Normal, then reset",()=>{
  for (const mode of ["easy","normal"] as const) {
    const sim = newSim(cases[1],mode,7,true);
    sim.act=2;
    sim.phase=3;
    sim.reel=0;
    sim.attack.ms=0;
    sim.bossHp=sim.bossMaxHp*.3;
    sim.hero.x=340;
    sim.meter=3;
    for (let index=0;index<3;index++) {
      for(let i=0;i<110 && sim.attack.state!=="telegraph";i++) step(sim,idle);
      assert.equal(sim.attack.state,"telegraph");
      assert.equal(sim.counterStreak,mode==="normal" ? index : 0);
      const hp=sim.bossHp;
      step(sim,{...idle,special:true});
      for(let n=0;n<45 && sim.bossHp===hp;n++) step(sim,idle);
      assert.equal(sim.bossHp,hp-10);
      assert.equal(sim.staggerMs>0,index<2 || mode==="easy");
    }
    if(mode==="normal") {
      assert.equal(sim.counterStreak,2);
      for(let i=0;i<60 && sim.counterStreak;i++) step(sim,idle);
      assert.equal(sim.counterStreak,0);
      assert.ok(sim.projectiles.length);
    }
  }
});

test("the cue leaves time to react to a pass from both ends of the arena",()=>{
  const misses: string[] = [];
  for (const boss of cases) for (const wide of [true,false]) for (const high of [false,true]) {
    for (const mode of ["normal","easy"] as const) for(const lag of [8,13]) {
      const action = high ? "Duck!" : "Jump!";
      for (const x of wide ? [36,100,167,260,350,434] : [33,60,93,142,182,216]) {
        const s=faceOff(boss,wide,high);
        s.mode=mode;
        s.hero.x=x;
        let at=Infinity;
        let title=false;
        for (let i=0;i<165;i++){
          const cue=crossingCue(s);
          if (cue===action) at=Math.min(at,i);
          else if (cue && i<at) title=true;
          step(s,{...idle,jump:!high && i===at+lag,jumpHeld:true,drop:high && i>=at+lag});
        }
        if (!title || at===Infinity || s.stats.hitsTaken) misses.push([boss.bounty,wide,action,mode,lag,x,at].join(" "));
      }
    }
  }
  assert.deepEqual(misses,[]);
});

test("a rival takes off once and lands on the beat under the same gravity as the hunter",()=>{
  for (const wide of [true,false]) {
    const peaks=new Set<number>();
    for (const boss of cases) for(const high of [false,true]){
      const s=faceOff(boss,wide,high);
      const {boss:b,ground}=s.arena;
      s.hero.x=wide?164:93;
      const sounds:string[]=[];
      const lift:number[]=[];
      let signal=Infinity;
      for(let i=0;i<330;i++){
        if (crossingCue(s)===(high?"Duck!":"Jump!")) signal=Math.min(signal,i);
        step(s,{...idle,jumpHeld:true,jump:!high && i===signal+10,drop:high && i>signal+10});
        const altitude=ground-b.y-b.h;
        for (const e of s.events){
          if (e==="flop" || e==="skid" || e==="stomp") {
            assert.equal(altitude,0);
            assert.ok(passDust(s));
            sounds.push(e);
          }
          if(e==="vault")sounds.push(e);
        }
        if(sounds.at(-1)==="vault") {
          assert.equal(leadingEdge(s),undefined);
          assert.ok(altitude>=0);
          assert.ok(b.x>b.px);
          lift.push(altitude);
        }
        if (s.attack.state==="rest" && !s.crossing && sounds.length) break;
      }
      assert.deepEqual(sounds,[high?"flop":"skid","vault","stomp"]);
      assert.equal(s.hero.hp,3);
      assert.ok(lift.length>42);
      const dy=ARCADE_HERO.gravity*(ARCADE_STEP_MS/1000)**2;
      for(let j=1;j<lift.length-1;j++){
        assert.ok(Math.abs(lift[j+1]-2*lift[j]+lift[j-1]+dy)<.0001);
      }
      peaks.add(Math.round(Math.max(...lift)));
    }
    assert.equal(peaks.size,cases.length);
  }
});

test("the hunter aims over a sliding boot and into the chest of the diver",()=>{
  for (const boss of cases) for (const wide of [true,false]) for(const high of [false,true]) {
    const s=faceOff(boss,wide,high);
    let checked=0;
    for (let i=0;i<155;i++){
      step(s,{...idle,fire:true,drop:high});
      const pose=crossingPose(s)?.frame;
      if (!s.crossing || pose!==(high?13:5)) continue;
      const {boss:b}=s.arena;
      const scale=wide?1:.74;
      const x=(aimX(s)-b.x-42)/scale;
      const y=(b.y+b.h-aimY(s))/scale;
      assert.ok(high?x < -16:x > 16);
      assert.ok(high?y>24 && y<48:y>36 && y<78);
      checked++;
    }
    assert.ok(checked>=4);
  }
});

test("a second jump can reverse every pass once without a card, extra damage or a teleport",()=>{
  for (const boss of cases) for (const wide of [false,true]) for(const high of [true,false]) {
    for(const mode of ["easy","normal"] as const) {
      const s=faceOff(boss,wide,high);
      s.mode=mode;
      s.hero.x=wide?132:81;
      const b=s.arena.boss;
      const home=b.x;
      let first=Infinity;
      let touch=0, air=0, slap=0;
      const frames=new Set<number>();
      let previous=b.x;
      for(let i=0;i<295;i++){
        const cue=crossingCue(s);
        if (cue===(high?"Duck!":"Jump!") && first===Infinity) first=i+(high?(wide?12:7):17);
        const jump=i===first || i===first+(high?8:4) || i===first+19;
        step(s,{...idle,jump,jumpHeld:true});
        assert.ok(Math.abs(b.x-previous)<16);
        if(s.events.includes("parry")){
          touch++;
          assert.ok(s.hitStopMs && s.hero.vy<0);
          assert.equal(s.cue,null);
        }
        if(s.crossing?.rebound) {
          frames.add(crossingPose(s)!.frame);
          assert.ok(Number.isFinite(aimX(s)+aimY(s)));
          assert.equal(leadingEdge(s),undefined);
          assert.equal(passStar(s),undefined);
          if(b.y+b.h<s.arena.ground)air++;
          if(s.events.includes("flop")){
            slap++;
            assert.ok(passDust(s));
            assert.equal(b.y+b.h,s.arena.ground);
          }
          if(!s.hitStopMs)assert.ok(b.x>=previous && b.x<=home+.0001);
        }
        previous=b.x;
        if(touch && !s.crossing)break;
      }
      assert.deepEqual([touch,slap,s.meter,s.stats.parries,s.stats.hitsTaken],[1,1,1,1,0],boss.bounty);
      for(let f=high?32:34;f<40;f++) assert.ok(frames.has(f), "missing recovery pose "+f);
      assert.ok(air>24 && !s.crossing);
      assert.equal(s.bossHp,s.bossMaxHp);
      assert.equal(b.x,home);
      assert.equal(s.attack.state,"rest");
    }
  }
});
