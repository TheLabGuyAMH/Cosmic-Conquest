// The Guild Gold Star and Clean Case count shown beside a hunter's callsign.
const GOLD = "hsl(45,80%,42%)";

export function HunterHonors({ starred, cleanCount }: { starred: boolean; cleanCount: number }) {
  if (!starred && cleanCount === 0) return null;
  return (
    <>
      {starred && <span className="ml-1" style={{ color: GOLD }} title="Guild Gold Star" aria-label="Guild Gold Star" data-testid="icon-guild-star">★</span>}
      {cleanCount > 0 && (
        <span className="text-[10px] ml-1 pulp-title" style={{ color: GOLD }} title={`${cleanCount} Clean Case${cleanCount === 1 ? "" : "s"}`}>
          {cleanCount}× Clean
        </span>
      )}
    </>
  );
}
