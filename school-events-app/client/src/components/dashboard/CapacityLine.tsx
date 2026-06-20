import { BorderBeam } from "@/components/ui/border-beam";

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
    <div className="relative overflow-hidden rounded-2xl border border-zinc-800/70 bg-gradient-to-b from-zinc-900/70 to-zinc-950/85 p-4 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
      {(confirmedCount > 0 || waitlistCount > 0) ? (
        <BorderBeam
          colorFrom="#fafafa"
          colorTo="#71717a"
          duration={8}
          size={120}
        />
      ) : null}
      <div className="space-y-4">
        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-900/90">
          <div
            className="h-full rounded-full bg-gradient-to-r from-zinc-200 via-white to-zinc-300 transition-all duration-300"
            style={{ width: `${occupancyPercent}%` }}
          />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="font-mono text-xs tracking-tight text-zinc-300">
            {confirmedCount}/{capacity} Confirmed - {occupancyPercent}%
          </span>
          {waitlistCount > 0 ? (
            <span className="inline-flex items-center rounded-lg border border-amber-500/20 bg-amber-500/8 px-2.5 py-1.5 font-mono text-[11px] tracking-[0.16em] text-amber-200 uppercase">
              +{waitlistCount} Waitlist
            </span>
          ) : (
            <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Capacity monitor live</span>
          )}
        </div>
      </div>
    </div>
  );
}
