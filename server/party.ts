import { PARTY_PAY, type PartyCase } from "../shared/party.js";
import { protectedSpots, type PartyDeal } from "./bounties.js";

// The mole bounty's rules. Pure, like standoff.ts: the routes read the party from the
// database, ask here what happens, and write the answer back.

// Can the party ask this question yet? Some wait for a spot to be searched.
export function topicOpen(c: PartyCase, suspect: string, topic: string, searched: readonly string[]): boolean {
  const t = c.suspects.find((s) => s.id === suspect)?.topics.find((x) => x.id === topic);
  return !!t && (!t.after || searched.includes(t.after));
}

// A suspect's answer. A lie stands until the party has really found a clue that catches
// it (the mole's false clue never does); asked again after that, the suspect cracks.
export function answerFor(deal: PartyDeal, suspect: string, topic: string, realFinds: readonly string[]): { text: string; cracked: boolean } | null {
  const line = deal.testimony[suspect]?.[topic];
  if (!line) return null;
  if (line.breakthrough && line.caughtBy?.some((spot) => realFinds.includes(spot))) return { text: line.breakthrough, cracked: true };
  return { text: line.text, cracked: false };
}

// Where the mole may plant the false clue: any spot nobody has searched, except the ones
// the case needs (the clue that shows the plant is false, and the first that catches the
// culprit).
export function canPlantAt(deal: PartyDeal, spot: string, searched: readonly string[]): boolean {
  return !searched.includes(spot) && !protectedSpots(deal).includes(spot);
}

export interface Vote {
  seat: number;
  suspect: string;
  mole: number | null;
}

// The party's answer: the suspect named by more than half the votes cast. A tie, or no
// majority, or no votes at all, counts as a wrong answer. The mole is unmasked when more
// than half the honest hunters' votes name them.
export function tally(culprit: string, moleSeat: number, votes: readonly Vote[]) {
  const counts = new Map<string, number>();
  for (const v of votes) counts.set(v.suspect, (counts.get(v.suspect) ?? 0) + 1);
  let named: string | null = null;
  counts.forEach((n, suspect) => { if (n * 2 > votes.length) named = suspect; });
  const honest = votes.filter((v) => v.seat !== moleSeat);
  const unmasked = honest.length > 0 && honest.filter((v) => v.mole === moleSeat).length * 2 > honest.length;
  return { named, honestWin: named === culprit, unmasked };
}

// Each seat's pay for the round, before the daily limit.
export function payFor(seats: readonly number[], moleSeat: number, honestWin: boolean, unmasked: boolean): Map<number, number> {
  const pay = new Map<number, number>();
  for (const seat of seats) {
    const mole = seat === moleSeat;
    let amount = PARTY_PAY.finish;
    if (mole ? !honestWin : honestWin) amount += PARTY_PAY.win;
    if (!mole && unmasked) amount += PARTY_PAY.unmask;
    pay.set(seat, amount);
  }
  return pay;
}

// Who goes after this seat, round the table.
export function nextSeat(seats: readonly number[], current: number): number {
  const sorted = [...seats].sort((a, b) => a - b);
  return sorted.find((s) => s > current) ?? sorted[0];
}
