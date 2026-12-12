import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCADE_HERO as H, routeFor } from "../shared/arcade.js";
import { ARCADE_BOSSES } from "./arcadeBosses.js";
import { layStreet, onStripe } from "../client/src/arcade/course.js";
import { signature } from "../client/src/arcade/rivals.js";
import { curtain, landingMs } from "../client/src/arcade/spill.js";
import { beforeMove, moveHunter } from "../client/src/arcade/movement.js";
import { newSim, step } from "../client/src/arcade/sim.js";
import { hunterFrame, finishMotion } from "../client/src/arcade/hunter.js";
import { createControls, releaseAll, takeInput } from "../client/src/arcade/controls.js";

const idle = { fire: false, jump: false, dash: false, special: false, left: false, right: false };
const arena = () => {
  const sim = newSim(ARCADE_BOSSES["heart-of-luna"], "normal", 17, true);
  sim.act = 2;
  sim.reel = 0;
  return sim;
};

test("a quick tap, full leap, release and buffered second jump use the same controls", () => {
  const c = createControls();
  c.jumpHeld = c.jump = true;
  assert.ok(takeInput(c).jump);
  assert.ok(!takeInput(c).jump && takeInput(c).jumpHeld);
  releaseAll(c);
  assert.equal(takeInput(c).jumpHeld, false);
  for (const held of [false, true]) {
    const sim = arena();
    const floor = sim.hero.y;
    let apex = 0, jumps = 0, landings = 0;
    for (let i=0;i<65 && jumps<2;i++) {
      const soon = sim.hero.vy > 0 && floor - sim.hero.y < 16 && !sim.hero.grounded;
      step(sim, { ...idle, jump: i === 0 || soon, jumpHeld: held });
      if (sim.events.includes("jump")) jumps++;
      if (sim.events.includes("land")) landings++;
      apex = Math.max(apex, floor - sim.hero.y);
    }
    assert.equal(jumps, 2);
    assert.equal(landings, 1);
    assert.ok(held ? apex > 104 && apex < 118 : apex > 30 && apex < 54, String(apex));
  }
});

test("both directions of a moving lift carry the hunter, with an intentional drop or a late jump", () => {
  const sim = arena();
  const h = sim.hero;
  const lift = { x: 30, y: sim.arena.ground - 70, w: 86 };
  sim.ledges.push(lift);
  h.y = lift.y - H.height;
  for (const direction of [-1, 1]) {
    const old = h.x;
    const ride = beforeMove(sim);
    lift.x += 3 * direction;
    lift.y += 2 * direction;
    moveHunter(sim, idle, ride, false);
    assert.equal(h.y + H.height, lift.y);
    assert.equal(h.x - old, 3 * direction);
    assert.ok(h.grounded);
  }
  moveHunter(sim, { ...idle, drop: true }, beforeMove(sim), false);
  assert.ok(!h.grounded && h.y + H.height > lift.y);
  moveHunter(sim, { ...idle, jump: true }, beforeMove(sim), false);
  assert.ok(h.vy > 0, "dropping cannot give a free jump");
  h.x = lift.x + lift.w + 3;
  h.y = lift.y - H.height;
  h.vx = H.speed;
  h.vy = 0;
  h.grounded = true;
  moveHunter(sim, { ...idle, right: true }, beforeMove(sim), false);
  assert.ok(!h.grounded);
  moveHunter(sim, { ...idle, jump: true }, beforeMove(sim), false);
  assert.ok(h.vy < 0);
});

test("a shot retains its launch vector and can miss a moving rival", () => {
  const sim = arena();
  step(sim, { ...idle, fire: true });
  const { vx, vy } = sim.shots[0];
  assert.ok(Math.abs(Math.hypot(vx,vy) - H.shotSpeed) < .01);
  sim.bossHp = sim.bossMaxHp * .6;
  for (let n=0;n<80;n++) {
    step(sim, idle);
    if (sim.shots.length) assert.deepEqual([sim.shots[0].vx,sim.shots[0].vy],[vx,vy]);
  }
  assert.equal(sim.stats.shotsHit, 0);
  assert.equal(sim.shots.length, 0);
});

test("each machine warns, can be interrupted, and attacks in the last round", () => {
  const kinds = new Set();
  for (const boss of Object.values(ARCADE_BOSSES)) {
    for (const counter of [false,true]) {
      const sim = newSim(boss,"normal",2,true);
      sim.act = 2;
      sim.reel = 0;
      sim.bossHp = sim.bossMaxHp * .25;
      sim.hero.x = 167;
      sim.meter = 1;
      let warning = false, fired = false;
      for (let n=0;n<160;n++) {
        if (sim.attack.state === "telegraph") warning = true;
        step(sim,{ ...idle, special: counter && warning });
        if (sim.events.includes("machine")) {
          fired = true;
          assert.ok(sim.projectiles.some(p => p.pink), "the cover volley offers a parry");
          const shot = sim.projectiles[0];
          kinds.add(shot.motion);
          const start = [shot.x,shot.y];
          for (let j=0;j<62;j++) step(sim,idle);
          assert.notDeepEqual([shot.x,shot.y],start);
          break;
        }
        if (sim.staggerMs) break;
      }
      assert.ok(warning);
      assert.equal(fired, !counter);
      assert.equal(sim.staggerMs > 0, counter);
    }
  }
  assert.equal(kinds.size,5);
});

test("a high lift launch and a midair parry keep the entire hunter under the score strip", () => {
  for (const wide of [true, false]) {
    const sim = newSim(ARCADE_BOSSES["neptune-deep"], "normal", 9, wide);
    sim.act = 2;
    sim.reel = 0;
    sim.phase = 3;
    sim.bossHp = sim.bossMaxHp * .25;
    sim.t = 650 * Math.PI * 1.5;
    step(sim, idle);
    const lift = sim.ledges[1];
    const h = sim.hero;
    h.x = lift.x + 6;
    h.y = lift.y - H.height;
    let height = 0;
    for (let i = 0; i < 42; i++) {
      if (i === 8) {
        const x = h.x + H.width/2, y = h.y + H.height/2;
        sim.projectiles.push({ x, y, px:x, py:y, vx:0, vy:0, r:7, pink:true });
      }
      step(sim, { ...idle, jump: i === 0 || i === 8, jumpHeld: true });
      const art = hunterFrame(sim, false);
      height = Math.max(height, lift.y - h.y - H.height);
      assert.ok(h.y + H.height - art.sole - art.size/2 > 42);
    }
    assert.equal(sim.stats.parries, 1);
    assert.ok(height > 24);
    assert.ok(h.vy >= 0);
  }
});

test("a crouch slips below a high shot but still takes a low one", () => {
  for (const drop of [false,true]) {
    for (const height of [12,37]) {
      const sim = arena();
      for (let i=0; i<8; i++) step(sim,{...idle,drop});
      const x = sim.hero.x + H.width/2, y = sim.arena.ground - height;
      sim.projectiles.push({ x, y, px:x, py:y, vx:0, vy:0, r:6, pink:false });
      step(sim,{...idle,drop});
      assert.equal(sim.stats.hitsTaken, drop && height === 37 ? 0 : 1);
    }
  }
});

test("a second press can meet an arriving star only during the airborne guard", () => {
  for (const wait of [2,9]) {
    const sim = arena();
    step(sim,{...idle,jump:true});
    step(sim,idle);
    step(sim,{...idle,jump:true});
    for (let i=0; i<wait; i++) step(sim,idle);
    const h = sim.hero;
    const x = h.x + H.width/2, y = h.y + H.height/2;
    sim.projectiles.push({ x,y,px:x,py:y,vx:0,vy:0,r:6,pink:true });
    step(sim,idle);
    const success = wait === 2;
    assert.equal(sim.events.includes("parry"), success);
    assert.equal(sim.meter, Number(success));
    assert.equal(sim.stats.hitsTaken, Number(!success));
    if (success) {
      assert.equal(hunterFrame(sim, false).key, "guard");
      assert.ok(h.vy < -420 && h.parryMs && !h.guardMs);
    }
  }
});

test("each street has its own crossings with room to ride above every stripe", () => {
  for (const wide of [false,true]) {
    const streets = new Set<string>();
    for (const boss of Object.values(ARCADE_BOSSES)) {
      let upper = false;
      for (const act of [0,1]) {
        const sim = newSim(boss, "normal", 12, wide);
        sim.act = act;
        const stations = new Set<number>();
        const { width, ground } = sim.arena;
        const h = sim.hero;
        for (let t=0; t<routeFor(boss.bounty).ms; t+=50) {
          sim.travelMs = t;
          layStreet(sim);
          if (sim.ledges.some(l => l.station! < 0)) upper = true;
          for (const obstacle of sim.hurdles) {
            if (Math.abs(obstacle.x - width*.24) > 5) continue;
            const lift = sim.ledges.find(l => Math.abs(l.x + 79 - obstacle.x) < .01)!;
            assert.ok(lift && lift.y <= ground - obstacle.h - 46);
            assert.ok(ground - lift.y < 110);
            stations.add(lift.station!);
            h.x = obstacle.x - H.width/2;
            h.y = ground - H.height;
            assert.ok(onStripe(sim));
            h.y = lift.y - H.height;
            assert.ok(!onStripe(sim));
          }
        }
        assert.ok(stations.size >= 2);
        streets.add([...stations].join(","));
      }
      assert.ok(upper);
    }
    assert.equal(streets.size, 10);
  }
});

test("five distinct opening moves pass through sixteen poses and one accented release", () => {
  for (const wide of [false,true]) {
    const paths = new Set<string>();
    for (const boss of Object.values(ARCADE_BOSSES)) {
      const sim = newSim(boss, "normal", 14, wide);
      sim.act = 2;
      sim.reel = 0;
      const path = [];
      const poses = new Set<number>();
      let accents = 0;
      for (let i=0; i<184; i++) {
        step(sim,idle);
        const move = signature(sim);
        if (move) poses.add(move.pose);
        if (sim.events.includes("accent")) {
          accents++;
          assert.equal(move?.pose, routeFor(boss.bounty).frame === 4 ? 11 : 9);
        }
        const b = sim.arena.boss;
        assert.ok(b.x >= sim.hero.x + H.width + 26);
        assert.ok(Math.abs(b.y - b.py) <= 9.01);
        if (i%8 === 0) path.push([Math.round(b.x), Math.round(b.y)]);
      }
      assert.deepEqual([...poses],Array.from({length:16},(_,n)=>n));
      assert.equal(accents,1);
      paths.add(JSON.stringify(path));
    }
    assert.equal(paths.size,5);
  }
});

test("a dash at a retreating rival leaves both actors on stage", () => {
  for (const wide of [true,false]) {
    for (const boss of Object.values(ARCADE_BOSSES)) {
      const sim = newSim(boss,"normal",11,wide);
      sim.act = 2;
      sim.reel = 0;
      const b = sim.arena.boss;
      const home = b.x;
      b.x -= 15;
      b.vx = 4;
      sim.hero.x = b.x - H.width - 26;
      for (let i=0; i<180 && !sim.over; i++) {
        step(sim,{...idle,right:true,dash:i%30===0});
        assert.ok(b.x <= home && b.x + b.w <= sim.arena.width);
        assert.ok(sim.hero.x + H.width + 26 <= b.x + .01);
      }
    }
  }
});

test("one whistle per crew pass, distinct paths and a warning before contact", () => {
  for (const wide of [true,false]) {
    const patterns = new Set();
    for (const boss of Object.values(ARCADE_BOSSES)) {
      const sim = newSim(boss,"normal",5,wide);
      sim.reel = 0;
      sim.act = 2;
      const path = [];
      let whistles = 0, warning = 0, overlap = false;
      for (let i=0; i<425; i++) {
        step(sim,idle);
        if (sim.events.includes("whistle")) whistles++;
        const crew = sim.projectiles.find(p => p.crew);
        if (!crew) continue;
        if (crew.age! < 0) {
          warning++;
          assert.ok(crew.x > sim.arena.width);
        } else {
          if (sim.attack.state !== "rest" || sim.projectiles.length > 1) overlap = true;
          if (path.length < 40) path.push(Math.round(crew.y));
        }
      }
      assert.ok(warning >= 60 && overlap);
      assert.equal(whistles,1);
      patterns.add(path.join(","));
      const easy = newSim(boss,"easy",5,wide);
      easy.act = 2;
      easy.reel = 0;
      for (let i=0; i<350; i++) {
        step(easy,idle);
        assert.ok(!easy.projectiles.some(p => p.crew));
      }
    }
    assert.equal(patterns.size,5);
  }
});

test("returning a crew member earns a single parry and clears a lane without extra damage", () => {
  const sim = arena();
  step(sim,{...idle,jump:true});
  step(sim,idle);
  const x = sim.hero.x+11, y = sim.hero.y+21;
  const shot = {x,y,px:x,py:y,r:6,vx:0,vy:0,pink:false};
  const near = {...shot,x:x+38};
  const distant = {...shot,x:x+190,y:56};
  const hazard = {...shot,x:x+165,y:56,motion:"chute" as const,age:-1150};
  sim.projectiles.push(near,distant,hazard,{...shot,crew:true,pink:true,age:25,r:18});
  step(sim,{...idle,jump:true});
  assert.ok(sim.returnPass && sim.events.includes("parry"));
  assert.ok(!sim.projectiles.includes(near) && sim.projectiles.includes(distant));
  let impacts = 0;
  for (let i=0;i<40;i++) {
    step(sim,idle);
    if (sim.events.includes("crash")) impacts++;
  }
  assert.equal(impacts,1);
  assert.ok(!sim.returnPass && sim.projectiles.includes(hazard));
  assert.equal(sim.stats.parries,1);
  assert.equal(sim.meter,1);
  assert.equal(sim.stats.cleared,0);
  assert.equal(sim.bossHp,sim.bossMaxHp);
});

test("a returned crew member cannot cross rounds, and a knockout lands before the score", () => {
  const sim = arena();
  sim.returnPass = {sx:32,sy:98,x:32,y:98,px:32,py:98,elapsed:0};
  sim.bossHp *= .6;
  step(sim,idle);
  assert.equal(sim.returnPass,undefined);
  const floor = sim.arena.ground;
  for (const perch of [floor-125,floor-93]) for(const world of [0,1,2,3,4]) {
    const poses = new Set<number>();
    const fall = (ms:number) => curtain(ms,perch,floor,world,true);
    let last = 0;
    for (let ms=0; ms<=1600; ms+=10) {
      const f = fall(ms);
      poses.add(f.pose);
      assert.ok(f.foot <= floor && f.foot>90);
      assert.ok(f.dx<=last);
      last=f.dx;
    }
    assert.deepEqual([...poses],[8,9,10,11,12,13,14,15]);
    assert.equal(fall(landingMs).foot,floor);
    assert.ok(fall(765).foot<floor);
    assert.equal(fall(1300).foot,floor);
  }
});

test("the decisive hit stops scoring but both outcomes bring the hunter to the floor", () => {
  for (const result of ["won","lost"] as const) for (const rise of [0,77,170]) {
    const sim = arena();
    sim.hero.y -= rise;
    sim.hero.vy = -523;
    sim.over = result;
    const state = JSON.stringify(sim);
    for (let t=0;t<=1600;t+=10) {
      const f = finishMotion(sim,t);
      assert.ok(f.feet <= sim.arena.ground);
      if (t > 0) assert.equal(f.contact >= 0, f.feet === sim.arena.ground);
      else assert.equal(f.feet,sim.hero.y + H.height);
      const art = hunterFrame(sim,true,f);
      if (result === "won") {
        assert.equal(art.key,"salute");
        assert.equal(art.frame >= 3, f.contact >= 0);
        if (f.contact>960) assert.equal(art.frame,15);
      }
    }
    assert.equal(finishMotion(sim,1000).feet,sim.arena.ground);
    assert.equal(JSON.stringify(sim),state);
  }
});

test("one-frame presses during impact reach the first moving tick exactly once", () => {
  for (const action of ["jump", "dash", "special"] as const) {
    const sim = arena();
    sim.meter = 2;
    sim.hitStopMs = 70;
    step(sim,{...idle,[action]:true});
    while (sim.hitStopMs > 0) {
      assert.equal(sim.events.length,0);
      step(sim,idle);
    }
    step(sim,idle);
    assert.ok(sim.events.includes(action));
    assert.equal(sim.buffered,undefined);
    step(sim,idle);
    assert.ok(!sim.events.includes(action));
    assert.equal(sim.meter,action === "special" ? 1 : 2);
  }
});

test("a full jump rolls continuously, a hop stays upright and a reversal plants a boot", () => {
  for (const wide of [true,false]) for (const hold of [false,true]) {
    const sim = newSim(ARCADE_BOSSES["heart-of-luna"], "normal", 19, wide);
    sim.act = 2;
    sim.reel = 0;
    const frames = new Set<number>();
    for (let i=0;i<58;i++) {
      step(sim,{...idle,jump:i===0,jumpHeld:hold});
      const art = hunterFrame(sim,true);
      if (art.key === "tumble") frames.add(art.frame);
      assert.ok(sim.hero.y + H.height - art.sole - art.size/2 > 42);
      if (sim.hero.grounded) assert.equal(sim.hero.y + H.height,sim.arena.ground);
    }
    if (hold) assert.deepEqual([...frames],Array.from({length:16},(_,i)=>i));
    else assert.ok(!frames.has(7));
    for (let n=0;n<7;n++) step(sim,{...idle,right:true});
    step(sim,{...idle,left:true});
    assert.ok(sim.hero.brakeMs && sim.hero.vx>0);
    for (let n=0;n<7;n++) step(sim,{...idle,left:true});
    assert.ok(!sim.hero.brakeMs && sim.hero.vx<0);
  }
});

test("a dash or hit stops rotation and an early release eases out of the tuck", () => {
  for (const action of ["dash","release","hit"]) {
    const sim = arena();
    const h = sim.hero;
    for (let i=0; i<9; i++) step(sim,{...idle,jump:i===0,jumpHeld:true});
    assert.ok(h.spinSpeed>0);
    if (action==="hit") sim.projectiles.push({x:h.x+11,y:h.y+22,px:h.x,py:h.y,vx:0,vy:0,r:8,pink:false});
    step(sim,{...idle,dash:action==="dash",jumpHeld:action!=="release"});
    assert.equal(h.spinSpeed,0);
    const pose = hunterFrame(sim,true);
    if (action === "release") {
      assert.ok(pose.articulated && pose.flight && pose.frame < 2);
      const angle = Math.abs(pose.flight.angle);
      assert.ok(angle > 0 && angle < Math.PI/2, "ease out from the previous tuck");
      for (let i=0;i<7;i++) step(sim,{...idle,jumpHeld:false});
      const upright = hunterFrame(sim,true);
      assert.ok(upright.articulated && upright.flight?.angle === 0);
    } else {
      assert.ok(pose.articulated && pose.key === "rush" && pose.flight?.angle === 0);
      assert.equal(pose.frame >= 8,action==="hit");
    }
  }
});

test("each cockpit announces a unique hazard and a card can cancel the whole sequence", () => {
  for (const wide of [true,false]) {
    const encountered = new Set<string>();
    for (const boss of Object.values(ARCADE_BOSSES)) for (const counter of [false,true]) {
      const sim = newSim(boss,"normal",3,wide);
      sim.act = 2;
      sim.reel = 0;
      sim.phase = 3;
      sim.bossHp = sim.bossMaxHp*.25;
      sim.meter = 1;
      sim.attack.index = 1;
      sim.attack.ms = 0;
      const attack = boss.phases[2].attacks[1];
      let warned = 0, fired = 0, moving = 0;
      for (let i=0; i<350; i++) {
        const ready = sim.attack.state === "telegraph";
        if (ready && sim.attack.index === 1) {
          assert.equal(sim.cue,attack.cue);
          warned++;
        }
        step(sim,{ ...idle, special:counter && ready });
        if (sim.events.includes("finale")) fired++;
        const hazards = sim.projectiles.filter(p=>p.motion === attack.kind);
        if (!fired) assert.equal(hazards.length,0);
        if (hazards.length) {
          encountered.add(attack.kind);
          for (const p of hazards) {
            assert.ok(Number.isFinite(p.x+p.y));
            if (p.age! > 0) moving++;
          }
        }
        if (counter && sim.staggerMs>0) break;
      }
      assert.ok(warned>0);
      assert.equal(fired,counter ? 0 : 1,attack.kind);
      assert.equal(sim.staggerMs>0,counter);
      if (!counter) {
        assert.ok(warned>=59 && moving>0,attack.kind);
        assert.ok(!sim.projectiles.some(p=>p.motion===attack.kind),attack.kind);
      }
    }
    assert.deepEqual([...encountered],["broil","express","searchlight","rewind","flood"]);
  }
});

test("a moving lift can catch a jump before the floor does, with feet already under the hunter", () => {
  for (const wide of [true,false]) for (const height of [86,100,107]) {
    const sim = newSim(ARCADE_BOSSES["heart-of-luna"],"normal",19,wide);
    sim.act = 2;
    sim.reel = 0;
    const h = sim.hero;
    const lift = {x:24, y:sim.arena.ground-height,w:110};
    sim.ledges.push(lift);
    let previous = 0;
    for (let n=0;n<44;n++) {
      const ride = beforeMove(sim);
      lift.x -= .5;
      moveHunter(sim,{...idle,jump:n===0,jumpHeld:true},ride,false);
      if (h.grounded) break;
      const art = hunterFrame(sim,true);
      assert.equal(art.key,"tumble");
      assert.ok(art.frame>=previous);
      previous = art.frame;
    }
    assert.equal(h.y+H.height,lift.y);
    assert.ok(previous>=10, "still tucked at contact");
    assert.equal(hunterFrame(sim,true).frame,13);
  }
});
