// These cards live in the case-locked document and the owner's offline copy.
type Lead = { x: number; y: number; title: string; text: string };
type Stop = { place: string; next: string; prompt: string; leads: Lead[] };
export const stops: Record<"farm" | "depot", Stop> = {
  farm: {
    place: "Ares Valley • Friday",
    next: "Follow the tracks",
    prompt:
      "Another Rain-Maker vanished overnight. The tomatoes have one day of water left. Search the farm.",
    leads: [
      {
        x: 0.48,
        y: 0.7,
        title: "Bare concrete",
        text: "All four bolts came out clean. Two narrow tracks run from the pad to the freight door. A monorail dolly!",
      },
      {
        x: 0.28,
        y: 0.28,
        title: "A working tower",
        text: "The maker’s plate says 410 lb. A bright chrome fin turns in the spray. Even the base is soaking wet.",
      },
      {
        x: 0.79,
        y: 0.56,
        title: "Sprinkles • farm bot",
        text: "“Same time every Friday, boss. Just before the 2:10 to Phobos.” Sprinkles hands you a brass decoder ring.",
      },
    ],
  },
  depot: {
    place: "Ares Depot • 2:03",
    next: "Inspect the freight",
    prompt: "Seven minutes until departure. Match the farm evidence to the shipment before the doors close.",
    leads: [
      {
        x: 0.09,
        y: 0.45,
        title: "Coded telegram",
        text: "The ring reveals the message. “Ten more Rain-Makers. Crate them as Canned Sunshine. Phobos pays double. Q.”",
      },
      {
        x: 0.4,
        y: 0.59,
        title: "Platform scales",
        text: "One lot of Canned Sunshine weighs as much as a tower. Clerk Rigby Quill has stamped it for export.",
      },
      {
        x: 0.64,
        y: 0.28,
        title: "Freight switch",
        text: "The local line runs over blue water valves. A hard blow opens one. Could Quill’s stamp do it?",
      },
    ],
  },
};
