import { cn } from "@/lib/utils";
import { getStatusMarker } from "@/lib/events";
import type { EventStatus } from "@/types/events";

export function StatusChip({ status }: { status: EventStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/80 px-2.5 py-1.5 font-mono text-[11px] tracking-[0.22em] text-zinc-300 uppercase backdrop-blur-md",
        status === "Cancelled" && "border-red-500/20 bg-red-500/5 text-red-200",
      )}
    >
      <span className={cn("size-1.5 rounded-full bg-zinc-500", status === "Published" && "bg-emerald-400/80", status === "Draft" && "bg-amber-300/80", status === "Cancelled" && "bg-red-300")} />
      {getStatusMarker(status)}
    </span>
  );
}
