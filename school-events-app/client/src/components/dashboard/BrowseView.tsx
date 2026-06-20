import { ArrowUpRight, RefreshCw, Ticket } from "lucide-react";

import { CapacityLine } from "./CapacityLine";
import { EmptyPanel } from "./EmptyPanel";
import { StatusChip } from "./StatusChip";
import { Button } from "@/components/ui/button";
import { formatEventDateRange, formatAbsoluteTimestamp, toEventDetail } from "@/lib/events";
import type { AuthState } from "@/types/auth";
import type { EventSummary } from "@/types/events";

export function BrowseView({
  auth,
  events,
  selectedEventId,
  isLoading,
  error,
  actionMessage,
  actionPending,
  onRefresh,
  onSelectEvent,
  onRegister,
  onOpenManagement,
}: {
  auth: AuthState;
  events: EventSummary[];
  selectedEventId: string;
  isLoading: boolean;
  error: string;
  actionMessage: string;
  actionPending: boolean;
  onRefresh: () => Promise<void> | void;
  onSelectEvent: (eventId: string) => void;
  onRegister: (event: EventSummary) => Promise<void> | void;
  onOpenManagement: (eventId: string) => void;
}) {
  const selectedEvent = events.find((event) => event.id === selectedEventId) ?? events[0] ?? null;
  const detail = selectedEvent ? toEventDetail(selectedEvent) : null;
  const isStudent = auth.user?.role === "Student";
  const isOrganizer = auth.user?.role === "Organizer" || auth.user?.role === "SuperAdmin";
  const isFull = detail ? detail.confirmedCount >= detail.capacity : false;
  const metrics = [
    { label: "Published now", value: String(events.length).padStart(2, "0") },
    { label: "Student access", value: "Open" },
    { label: "Role scope", value: isOrganizer ? "Dual" : "Student" },
  ];

  return (
    <div className="grid gap-4 p-4 sm:p-5 xl:grid-cols-[340px_minmax(0,1fr)]">
      <section className="panel-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-800/70 px-5 py-4">
          <div>
            <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Published events</p>
            <h2 className="mt-2 text-lg font-medium tracking-tight text-zinc-100">Browse Events</h2>
          </div>
          <Button onClick={() => void onRefresh()} size="icon" type="button" variant="outline">
            <RefreshCw className="size-4" />
          </Button>
        </div>

        {error ? <div className="border-b border-zinc-800/70 px-5 py-3 text-sm text-red-300">{error}</div> : null}

        <div className="space-y-3 p-4">
          {isLoading ? (
            Array.from({ length: 6 }).map((_, index) => (
              <div className="panel-muted p-4" key={index}>
                <div className="h-4 w-24 animate-pulse rounded-full bg-zinc-900" />
                <div className="mt-3 h-5 w-3/4 animate-pulse rounded-full bg-zinc-900" />
                <div className="mt-3 h-4 w-1/2 animate-pulse rounded-full bg-zinc-900" />
              </div>
            ))
          ) : events.length > 0 ? (
            events.map((event) => (
              <button
                className={`w-full rounded-2xl border px-4 py-4 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                  selectedEvent?.id === event.id
                    ? "border-zinc-700/90 bg-zinc-900/90"
                    : "border-zinc-800/60 bg-zinc-950/55 hover:border-zinc-700/80 hover:bg-zinc-900/70"
                }`}
                key={event.id}
                onClick={() => onSelectEvent(event.id)}
                type="button"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">{event.category}</p>
                    <h3 className="mt-2 text-sm font-medium tracking-tight text-zinc-100">{event.title}</h3>
                    <p className="mt-2 font-mono text-[11px] text-zinc-500">{formatAbsoluteTimestamp(event.startsAtUtc)}</p>
                  </div>
                  {selectedEvent?.id === event.id ? <span className="font-mono text-[11px] text-zinc-400">ACTIVE</span> : null}
                </div>
              </button>
            ))
          ) : (
            <EmptyPanel
              description="No published events are available yet. Once organizers publish drafts, they appear here."
              eyebrow="Catalog empty"
              title="Nothing to browse."
            />
          )}
        </div>
      </section>

      <section className="panel-card overflow-hidden">
        {detail ? (
          <div className="flex h-full flex-col">
            <div className="border-b border-zinc-800/70 px-5 py-5 sm:px-6">
              <div className="mb-5 grid gap-3 sm:grid-cols-3">
                {metrics.map((metric) => (
                  <div className="metric-tile" key={metric.label}>
                    <p className="section-label">{metric.label}</p>
                    <p className="mt-3 text-lg font-medium tracking-tight text-zinc-100">{metric.value}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusChip status={detail.status} />
                    <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">{detail.category}</span>
                  </div>
                  <h1 className="text-3xl font-medium tracking-tight text-zinc-50 sm:text-4xl">{detail.title}</h1>
                  <p className="max-w-3xl text-sm leading-7 text-zinc-400">{detail.description}</p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  {isStudent ? (
                    <Button disabled={actionPending} onClick={() => void onRegister(detail)} type="button">
                      <Ticket className="size-4" />
                      {isFull ? "Join waitlist" : "Book spot"}
                    </Button>
                  ) : null}
                  {isOrganizer ? (
                    <Button onClick={() => onOpenManagement(detail.id)} type="button" variant="outline">
                      <ArrowUpRight className="size-4" />
                      Open in management
                    </Button>
                  ) : null}
                  {!auth.token ? (
                    <div className="rounded-xl border border-zinc-800/70 bg-zinc-950/70 px-3 py-2 font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">
                      Sign in to register
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="px-5 py-5 sm:px-6">
              <CapacityLine capacity={detail.capacity} confirmedCount={detail.confirmedCount} waitlistCount={detail.waitlistCount} />
            </div>

            {actionMessage ? (
              <div className="mx-5 rounded-2xl border border-zinc-800/70 bg-zinc-950/70 px-4 py-3 text-sm text-zinc-300 sm:mx-6">{actionMessage}</div>
            ) : null}

            <div className="grid flex-1 gap-4 p-5 sm:p-6 xl:grid-cols-2">
              <div className="panel-muted p-5">
                <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Event detail</p>
                <dl className="mt-5 grid gap-4">
                  <div>
                    <dt className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Schedule</dt>
                    <dd className="mt-1 text-sm text-zinc-200">{formatEventDateRange(detail.startsAtUtc, detail.endsAtUtc)}</dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Location</dt>
                    <dd className="mt-1 text-sm text-zinc-200">{detail.location || "TBA"}</dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Audience state</dt>
                    <dd className="mt-1 text-sm text-zinc-200">
                      Published catalog, direct booking path, and live capacity feedback from confirmed bookings.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Event ID</dt>
                    <dd className="mt-1 font-mono text-xs text-zinc-400">{detail.id}</dd>
                  </div>
                </dl>
              </div>
              <div className="hero-sheen panel-muted p-5">
                <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Student view notes</p>
                <div className="mt-5 space-y-4 text-sm leading-7 text-zinc-400">
                  <p>Students only browse published events, see live capacity signals, and use a direct booking action.</p>
                  <p>Once confirmed seats are full, the same action places the student on the FIFO waitlist instead of blocking the request.</p>
                  <p>Capacity and occupancy now reflect the API response instead of placeholder frontend values.</p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 sm:p-5">
            <EmptyPanel
              description="Select a published event from the left rail to inspect its schedule, capacity, and student-facing detail."
              eyebrow="No selection"
              title="Choose an event."
            />
          </div>
        )}
      </section>
    </div>
  );
}
