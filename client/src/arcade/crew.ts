// Sample movement and drawing from the same clock. The renderer can sample
// between physics steps without moving a runner or triggering another sound.
export function crewMotion(world: number, ms: number, high: boolean) {
  const t = Math.max(0,ms)/1000;
  const lane = high ? 88 : 0;
  switch (world) {
    case 0: { // Skate out of a crouch, kick once and coast.
      const phase = 6*t;
      const arc = Math.sin(phase);
      return { pace:1+.35*arc, lift:lane, frame:Math.floor(phase*5/(2*Math.PI))%5, angle:.045*arc };
    }
    case 1: { // Integrate the key's acceleration for the distance of each stride.
      const u = Math.min(1,Math.max(0,(ms-800)/400));
      const pace = .62+.76*u*u*(3-2*u);
      const distance = .62*t+.76*(.4*u**3*(1-u/2)+Math.max(0,t-1.2));
      const beat = (distance/.48)%1;
      const frame = [1,2,3,4,0][Math.floor(beat*5)];
      return { pace, lift:lane+8*Math.sin(Math.PI*beat)**2, frame, angle:.06*Math.sin(beat*2*Math.PI) };
    }
    case 2: { // Lean into the dive. Keep the crossed eyes for a hit.
      const frame = [0,1,2,4,2,1][Math.floor(t*16)%6];
      return { pace:1, lift:(high ? 122 : 40)*(.6+.4*Math.cos(t*5)), frame, angle:-.13*Math.sin(t*5) };
    }
    case 3: { // A short compression on the floor, then free flight.
      const beat = (ms+660)%800;
      const u = Math.max(0,(beat-100)/700);
      const frame = beat<100 ? 0 : u<.34 ? 1 : u<.64 ? 2 : u<.91 ? 3 : 4;
      return { pace:1.12, lift:lane+188*u*(1-u), frame, angle:.085*Math.sin(2*Math.PI*u) };
    }
    default: { // A tail kick leads the fish up through the swell.
      const angle = 4*t;
      const frame = [0,1,2,3,4,2,1,0][Math.floor(angle*8/Math.PI)%8];
      return { pace:.94, lift:(high ? 73 : 18)+18*Math.sin(angle), frame, angle:.15*Math.cos(angle) };
    }
  }
}
