import { RefreshCw, X } from "lucide-react";

import { EmptyPanel } from "./EmptyPanel";
import { Button } from "@/components/ui/button";
import { formatAbsoluteTimestamp, formatEventDateRange } from "@/lib/events";
import type { MyRegistration } from "@/types/events";

export function RegistrationsView({
  registrations,
  isLoading,
  error,
  supported,
  actionPendingId,
  onRefresh,
  onCancel,
}: {
  registrations: MyRegistration[];
  isLoading: boolean;
  error: string;
  supported: boolean;
  actionPendingId: string;
  onRefresh: () => Promise<void> | void;
  onCancel: (registration: MyRegistration) => Promise<void> | void;
}) {
  return (
    <div className="min-h-[calc(100vh-140px)]">
      <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Student activity</p>
          <h2 className="mt-2 text-lg font-medium tracking-tight text-zinc-100">My Registrations</h2>
        </div>
        <Button className="rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950" onClick={() => void onRefresh()} size="icon" type="button" variant="outline">
          <RefreshCw className="size-4" />
        </Button>
      </div>

      {error ? <div className="border-b border-zinc-800 px-5 py-3 text-sm text-red-400">{error}</div> : null}

      {!supported ? (
        <EmptyPanel
          description="The UI is wired for `GET /registrations/me`, but the current backend does not expose it yet. Once that endpoint lands, this panel will populate automatically."
          eyebrow="Endpoint pending"
          title="Registration history is not available yet."
        />
      ) : isLoading ? (
        <div className="divide-y divide-zinc-800">
          {Array.from({ length: 5 }).map((_, index) => (
            <div className="px-5 py-4" key={index}>
              <div className="h-4 w-40 animate-pulse bg-zinc-900" />
              <div className="mt-3 h-4 w-80 animate-pulse bg-zinc-900" />
            </div>
          ))}
        </div>
      ) : registrations.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="border-b border-zinc-800">
              <tr className="text-left">
                <th className="px-5 py-3 font-mono text-[11px] tracking-[0.2em] text-zinc-500 uppercase">Event</th>
                <th className="px-5 py-3 font-mono text-[11px] tracking-[0.2em] text-zinc-500 uppercase">Status</th>
                <th className="px-5 py-3 font-mono text-[11px] tracking-[0.2em] text-zinc-500 uppercase">Registered At</th>
                <th className="px-5 py-3 font-mono text-[11px] tracking-[0.2em] text-zinc-500 uppercase">Queue</th>
                <th className="px-5 py-3 font-mono text-[11px] tracking-[0.2em] text-zinc-500 uppercase">Action</th>
              </tr>
            </thead>
            <tbody>
              {registrations.map((registration) => (
                <tr className="border-b border-zinc-800 align-top" key={registration.id}>
                  <td className="px-5 py-4">
                    <p className="text-sm font-medium tracking-tight text-zinc-100">{registration.eventTitle}</p>
                    <p className="mt-2 text-sm text-zinc-400">
                      {formatEventDateRange(registration.startsAtUtc, registration.endsAtUtc)}
                    </p>
                    <p className="mt-2 font-mono text-[11px] text-zinc-500">{registration.location || "TBA"}</p>
                  </td>
                  <td className="px-5 py-4 font-mono text-xs text-zinc-300 uppercase">{registration.status}</td>
                  <td className="px-5 py-4 font-mono text-xs text-zinc-400">{formatAbsoluteTimestamp(registration.registeredAtUtc)}</td>
                  <td className="px-5 py-4 font-mono text-xs text-zinc-400">
                    {registration.waitlistPosition ? String(registration.waitlistPosition).padStart(2, "0") : "--"}
                  </td>
                  <td className="px-5 py-4">
                    {registration.status !== "Cancelled" ? (
                      <Button
                        className="rounded-none border-red-900 bg-black text-red-300 hover:bg-zinc-950"
                        disabled={actionPendingId === registration.id}
                        onClick={() => void onCancel(registration)}
                        type="button"
                        variant="outline"
                      >
                        <X className="size-4" />
                        Cancel
                      </Button>
                    ) : (
                      <span className="font-mono text-xs text-zinc-600">Closed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyPanel
          description="When you register for published events, your confirmed and waitlisted entries will appear here with absolute timestamps and queue position."
          eyebrow="Nothing yet"
          title="No registrations on record."
        />
      )}
    </div>
  );
}
