export function CapacityLine({
  confirmedCount,
  capacity,
  waitlistCount,
}: {
  confirmedCount: number;
  capacity: number;
  waitlistCount: number;
}) {
  const occupancyPercent = capacity > 0 ? Math.min(100, Math.round((confirmedCount / capacity) * 100)) : 0;

  return (
    <div className="space-y-3">
      <div className="h-[2px] w-full bg-zinc-900">
        <div className="h-[2px] bg-zinc-100" style={{ width: `${occupancyPercent}%` }} />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="font-mono text-xs tracking-tight text-zinc-300">
          {confirmedCount}/{capacity} Confirmed - {occupancyPercent}%
        </span>
        {waitlistCount > 0 ? (
          <span className="inline-flex items-center border border-amber-900 px-2 py-1 font-mono text-[11px] tracking-[0.16em] text-amber-300 uppercase">
            ! +{waitlistCount} Waitlist
          </span>
        ) : null}
      </div>
    </div>
  );
}
