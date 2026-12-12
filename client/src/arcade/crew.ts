// Sample movement and drawing from the same clock. The renderer can sample
// between physics steps without moving a runner or triggering another sound.
export function crewMotion(world: number, ms: number, high: boolean) {
  const t = Math.max(0,ms)/1000;
  if (high) return wingMotion(world,ms);
  switch (world) {
    case 0: { // Skate out of a crouch, kick once and coast.
      const phase = 6*t;
      const arc = Math.sin(phase);
      return { pace:1+.35*arc, lift:0, frame:Math.floor(phase*8/(2*Math.PI))%8, angle:.045*arc };
    }
    case 1: { // Integrate the key's acceleration for the distance of each stride.
      const u = Math.min(1,Math.max(0,(ms-800)/400));
      const pace = .62+.76*u*u*(3-2*u);
      const distance = .62*t+.76*(.4*u**3*(1-u/2)+Math.max(0,t-1.2));
      const beat = (distance/.48)%1;
      const frame = Math.floor(beat*8);
      return { pace, lift:6*Math.sin(Math.PI*2*beat)**2, frame, angle:.06*Math.sin(beat*2*Math.PI) };
    }
    case 2: { // Lean into the dive. The clapper swings under the bell.
      const frame = Math.floor(t*16)%8;
      return { pace:1, lift:40*(.6+.4*Math.cos(t*5)), frame, angle:-.13*Math.sin(t*5) };
    }
    case 3: { // A short compression on the floor, then free flight.
      const beat = (ms+660)%800;
      const u = Math.max(0,(beat-100)/700);
      const frame = beat<100 ? 3 : [4,1,2,5,6,7,0][Math.floor(7*u)];
      return { pace:1.12, lift:188*u*(1-u), frame, angle:.085*Math.sin(2*Math.PI*u) };
    }
    default: { // A tail kick leads the fish up through the swell.
      const angle = 4*t;
      const frame = Math.floor(angle*8/Math.PI)%8;
      return { pace:.94, lift:18+18*Math.sin(angle), frame, angle:.15*Math.cos(angle) };
    }
  }
}

// The upper lane has a separate cast. Motion is sampled from the same
// age for the wing beat, the shot target and the lean into each dive.
function wingMotion(world: number, ms: number) {
  const t = Math.max(0,ms)/1000;
  const beat = t * [1.79,2.61,1.46,2.12,1.28][world];
  const flap = Math.sin(Math.PI*2*beat);
  const frame = 16 + Math.floor(beat*8)%8;
  // Different cruise speeds, but a single window to cross the play area.
  switch (world) {
    case 0: return {frame, pace:1+.15*flap, lift:86+18*Math.cos(5*t)+6*flap, angle:.09*flap};
    case 1: return {frame, pace:.68+.64*Math.min(1,t/1.72), lift:98+23*Math.sin(4.8*t), angle:.21*Math.cos(4.8*t)};
    case 2: return {frame, pace:1-.20*flap, lift:94+14*Math.cos(3.5*t)-11*flap, angle:-.08*flap};
    case 3: return {frame, pace:1+.32*Math.sin(7*t), lift:72+44*Math.sin(4*t)**2, angle:.16*Math.sin(8*t)};
    default: return {frame, pace:1-.17*Math.cos(4*t), lift:89+33*Math.cos(5*t)+7*flap, angle:-.22*Math.sin(5*t)};
  }
}

export function crewPose(r: {high:boolean; age:number; fired:boolean; flash:number; castMs:number}, cycle: number) {
  const offset = r.high ? 16 : 0;
  if (r.flash>0) return offset+12;
  if (r.castMs>0) return offset+(r.castMs>68 ? 10 : 11);
  if (!r.fired && r.age>=476) return offset+(r.age<656 ? 8 : 9);
  return cycle;
}
