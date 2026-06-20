import { RefreshCw, X } from "lucide-react";

import { EmptyPanel } from "./EmptyPanel";
import { Button } from "@/components/ui/button";
import { formatAbsoluteTimestamp, formatEventDateRange } from "@/lib/events";
import type { MyRegistration } from "@/types/events";

export function RegistrationsView({
  registrations,
  isLoading,
  error,
  actionMessage,
  supported,
  actionPendingId,
  onRefresh,
  onCancel,
}: {
  registrations: MyRegistration[];
  isLoading: boolean;
  error: string;
  actionMessage: string;
  supported: boolean;
  actionPendingId: string;
  onRefresh: () => Promise<void> | void;
  onCancel: (registration: MyRegistration) => Promise<void> | void;
}) {
  return (
    <div className="p-4 sm:p-5">
      <div className="panel-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-800/70 px-5 py-4">
          <div>
            <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Student activity</p>
            <h2 className="mt-2 text-lg font-medium tracking-tight text-zinc-100">My Registrations</h2>
          </div>
          <Button onClick={() => void onRefresh()} size="icon" type="button" variant="outline">
            <RefreshCw className="size-4" />
          </Button>
        </div>

        {error ? <div className="border-b border-zinc-800/70 px-5 py-3 text-sm text-red-300">{error}</div> : null}
        {actionMessage ? <div className="border-b border-zinc-800/70 px-5 py-3 text-sm text-zinc-300">{actionMessage}</div> : null}

        {!supported ? (
          <div className="p-4 sm:p-5">
            <EmptyPanel
              description="Your confirmed seats, waitlist entries, and cancelled registrations appear here with queue position when applicable."
              eyebrow="No data"
              title="Registration history is not available."
            />
          </div>
        ) : isLoading ? (
          <div className="space-y-3 p-4 sm:p-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div className="panel-muted p-4" key={index}>
                <div className="h-4 w-40 animate-pulse rounded-full bg-zinc-900" />
                <div className="mt-3 h-4 w-80 animate-pulse rounded-full bg-zinc-900" />
              </div>
            ))}
          </div>
        ) : registrations.length > 0 ? (
          <div className="space-y-4 p-4 sm:p-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="metric-tile">
                <p className="section-label">Total entries</p>
                <p className="mt-3 text-lg font-medium tracking-tight text-zinc-100">{String(registrations.length).padStart(2, "0")}</p>
              </div>
              <div className="metric-tile">
                <p className="section-label">Confirmed</p>
                <p className="mt-3 text-lg font-medium tracking-tight text-zinc-100">
                  {String(registrations.filter((item) => item.status === "Confirmed").length).padStart(2, "0")}
                </p>
              </div>
              <div className="metric-tile">
                <p className="section-label">Waitlisted</p>
                <p className="mt-3 text-lg font-medium tracking-tight text-zinc-100">
                  {String(registrations.filter((item) => item.status === "Waitlisted").length).padStart(2, "0")}
                </p>
              </div>
            </div>

            <div className="grid gap-4 lg:hidden">
              {registrations.map((registration) => (
                <div className="hero-sheen panel-muted p-4" key={registration.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-medium tracking-tight text-zinc-100">{registration.eventTitle}</p>
                      <p className="mt-2 text-sm text-zinc-400">{formatEventDateRange(registration.startsAtUtc, registration.endsAtUtc)}</p>
                    </div>
                    <span className="rounded-full border border-zinc-800/70 bg-zinc-950/70 px-3 py-1 font-mono text-[11px] tracking-[0.16em] text-zinc-300 uppercase">
                      {registration.status}
                    </span>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="section-label">Registered at</p>
                      <p className="mt-2 font-mono text-xs text-zinc-300">{formatAbsoluteTimestamp(registration.registeredAtUtc)}</p>
                    </div>
                    <div>
                      <p className="section-label">Queue</p>
                      <p className="mt-2 font-mono text-xs text-zinc-300">{registration.waitlistPosition ? String(registration.waitlistPosition).padStart(2, "0") : "--"}</p>
                    </div>
                  </div>
                  <p className="mt-4 font-mono text-[11px] text-zinc-500">{registration.location || "TBA"}</p>
                  <div className="mt-4">
                    {registration.status !== "Cancelled" ? (
                      <Button
                        disabled={actionPendingId === registration.id}
                        onClick={() => void onCancel(registration)}
                        type="button"
                        variant="destructive"
                      >
                        <X className="size-4" />
                        {registration.status === "Waitlisted" ? "Leave waitlist" : "Cancel seat"}
                      </Button>
                    ) : (
                      <span className="font-mono text-xs text-zinc-600">Closed</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto lg:block">
            <table className="min-w-full overflow-hidden rounded-2xl border border-zinc-800/70 bg-zinc-950/40">
              <thead className="border-b border-zinc-800/70 bg-zinc-950/80">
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
                  <tr className="border-b border-zinc-800/60 align-top last:border-b-0" key={registration.id}>
                    <td className="px-5 py-4">
                      <p className="text-sm font-medium tracking-tight text-zinc-100">{registration.eventTitle}</p>
                      <p className="mt-2 text-sm text-zinc-400">{formatEventDateRange(registration.startsAtUtc, registration.endsAtUtc)}</p>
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
                          disabled={actionPendingId === registration.id}
                          onClick={() => void onCancel(registration)}
                        type="button"
                        variant="destructive"
                      >
                        <X className="size-4" />
                          {registration.status === "Waitlisted" ? "Leave waitlist" : "Cancel seat"}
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
          </div>
        ) : (
          <div className="p-4 sm:p-5">
            <EmptyPanel
              description="When you register for published events, your confirmed and waitlisted entries will appear here with absolute timestamps and queue position."
              eyebrow="Nothing yet"
              title="No registrations on record."
            />
          </div>
        )}
      </div>
    </div>
  );
}
