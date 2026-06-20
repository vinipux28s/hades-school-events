import { cn } from "@/lib/utils";
import { getStatusMarker } from "@/lib/events";
import type { EventStatus } from "@/types/events";

export function StatusChip({ status }: { status: EventStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center border border-zinc-800 px-2 py-1 font-mono text-[11px] tracking-[0.24em] text-zinc-300 uppercase",
        status === "Cancelled" && "border-red-900 text-red-300",
      )}
    >
      {getStatusMarker(status)}
    </span>
  );
}
