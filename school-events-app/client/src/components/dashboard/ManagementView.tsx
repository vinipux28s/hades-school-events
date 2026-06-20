import { Pencil, Plus, RefreshCw, Send, Trash2 } from "lucide-react";
import { useState } from "react";

import { CapacityLine } from "./CapacityLine";
import { EmptyPanel } from "./EmptyPanel";
import { StatusChip } from "./StatusChip";
import { Button } from "@/components/ui/button";
import { BorderBeam } from "@/components/ui/border-beam";
import { ShinyButton } from "@/components/ui/shiny-button";
import { formatAbsoluteTimestamp, formatEventDateRange, toEventDetail } from "@/lib/events";
import type { EventSummary, OrganizerRegistration } from "@/types/events";

export function ManagementView({
  events,
  selectedEventId,
  confirmed,
  waitlist,
  confirmedSupported,
  waitlistSupported,
  isLoading,
  error,
  actionMessage,
  actionPending,
  onRefresh,
  onSelectEvent,
  onCreate,
  onEdit,
  onPublish,
  onCancelEvent,
}: {
  events: EventSummary[];
  selectedEventId: string;
  confirmed: OrganizerRegistration[];
  waitlist: OrganizerRegistration[];
  confirmedSupported: boolean;
  waitlistSupported: boolean;
  isLoading: boolean;
  error: string;
  actionMessage: string;
  actionPending: boolean;
  onRefresh: () => Promise<void> | void;
  onSelectEvent: (eventId: string) => void;
  onCreate: () => void;
  onEdit: (eventId: string) => void;
  onPublish: (event: EventSummary) => Promise<void> | void;
  onCancelEvent: (event: EventSummary) => Promise<void> | void;
}) {
  const [previewMode, setPreviewMode] = useState<"edit" | "student">("edit");
  const selectedEvent = events.find((event) => event.id === selectedEventId) ?? events[0] ?? null;
  const detail = selectedEvent
    ? toEventDetail({
        ...selectedEvent,
        confirmedCount: confirmed.length,
        waitlistCount: waitlist.length,
      })
    : null;
  const overview = detail
    ? [
        { label: "Confirmed", value: String(detail.confirmedCount).padStart(2, "0") },
        { label: "Waitlist", value: String(detail.waitlistCount).padStart(2, "0") },
        { label: "Mode", value: previewMode === "edit" ? "Ops" : "Preview" },
      ]
    : [];

  return (
    <div className="grid gap-4 p-4 sm:p-5 xl:grid-cols-[320px_minmax(0,1fr)]">
      <section className="panel-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-800/70 px-5 py-4">
          <div>
            <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Organizer rail</p>
            <h2 className="mt-2 text-lg font-medium tracking-tight text-zinc-100">Event Management</h2>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => void onRefresh()} size="icon" type="button" variant="outline">
              <RefreshCw className="size-4" />
            </Button>
            <Button onClick={onCreate} type="button">
              <Plus className="size-4" />
              Create
            </Button>
          </div>
        </div>

        {error ? <div className="border-b border-zinc-800/70 px-5 py-3 text-sm text-red-300">{error}</div> : null}

        <div className="space-y-3 p-4">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, index) => (
              <div className="panel-muted p-4" key={index}>
                <div className="h-4 w-24 animate-pulse rounded-full bg-zinc-900" />
                <div className="mt-3 h-5 w-3/4 animate-pulse rounded-full bg-zinc-900" />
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
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">{event.status}</p>
                    <h3 className="mt-2 text-sm font-medium tracking-tight text-zinc-100">{event.title}</h3>
                    <p className="mt-2 font-mono text-[11px] text-zinc-500">{formatAbsoluteTimestamp(event.startsAtUtc)}</p>
                  </div>
                  {selectedEvent?.id === event.id ? <span className="font-mono text-[11px] text-zinc-400">OPEN</span> : null}
                </div>
              </button>
            ))
          ) : (
            <div className="dash-empty p-6 text-center">
              <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">No owned events</p>
              <h3 className="mt-4 text-xl font-medium tracking-tight text-zinc-100">Nothing to manage.</h3>
              <p className="mt-3 text-sm leading-6 text-zinc-400">
                Create a draft event first. Organizer-only events will appear here for editing, publishing, and operational review.
              </p>
              <div className="mt-5 flex justify-center">
                <ShinyButton onClick={onCreate}>Create draft</ShinyButton>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="panel-card overflow-hidden">
        {detail ? (
          <div className="flex h-full flex-col">
            <div className="border-b border-zinc-800/70 px-5 py-5 sm:px-6">
              <div className="mb-5 grid gap-3 sm:grid-cols-3">
                {overview.map((item) => (
                  <div className="metric-tile" key={item.label}>
                    <p className="section-label">{item.label}</p>
                    <p className="mt-3 text-lg font-medium tracking-tight text-zinc-100">{item.value}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-5 2xl:flex-row 2xl:items-start 2xl:justify-between">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusChip status={detail.status} />
                    <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">{detail.category}</span>
                  </div>
                  <h1 className="text-3xl font-medium tracking-tight text-zinc-50 sm:text-4xl">{detail.title}</h1>
                  <p className="max-w-3xl text-sm leading-7 text-zinc-400">{detail.description}</p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  {detail.status !== "Published" ? (
                    <Button disabled={actionPending} onClick={() => void onPublish(detail)} type="button">
                      <Send className="size-4" />
                      Publish
                    </Button>
                  ) : null}
                  <Button onClick={() => onEdit(detail.id)} type="button" variant="outline">
                    <Pencil className="size-4" />
                    Edit
                  </Button>
                  <Button disabled={actionPending} onClick={() => void onCancelEvent(detail)} type="button" variant="destructive">
                    <Trash2 className="size-4" />
                    Cancel Event
                  </Button>
                </div>
              </div>
            </div>

            <div className="px-5 py-5 sm:px-6">
              <CapacityLine capacity={detail.capacity} confirmedCount={detail.confirmedCount} waitlistCount={detail.waitlistCount} />
            </div>

            <div className="px-5 pb-5 sm:px-6">
              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-800/70 bg-zinc-950/70 p-1">
                <button
                  className={`rounded-xl px-4 py-3 font-mono text-[11px] tracking-[0.2em] uppercase transition-all ${
                    previewMode === "edit" ? "bg-zinc-100 text-black" : "text-zinc-500 hover:text-zinc-300"
                  }`}
                  onClick={() => setPreviewMode("edit")}
                  type="button"
                >
                  Edit Mode
                </button>
                <button
                  className={`rounded-xl px-4 py-3 font-mono text-[11px] tracking-[0.2em] uppercase transition-all ${
                    previewMode === "student" ? "bg-zinc-100 text-black" : "text-zinc-500 hover:text-zinc-300"
                  }`}
                  onClick={() => setPreviewMode("student")}
                  type="button"
                >
                  Student Preview
                </button>
              </div>
            </div>

            {actionMessage ? (
              <div className="mx-5 rounded-2xl border border-zinc-800/70 bg-zinc-950/70 px-4 py-3 text-sm text-zinc-300 sm:mx-6">{actionMessage}</div>
            ) : null}

            {previewMode === "student" ? (
              <div className="grid flex-1 gap-4 p-5 sm:p-6 xl:grid-cols-[1.1fr_0.9fr]">
                <div className="hero-sheen panel-muted p-5">
                  <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Published preview</p>
                  <div className="mt-5 space-y-5">
                    <div>
                      <h2 className="text-2xl font-medium tracking-tight text-zinc-100">{detail.title}</h2>
                      <p className="mt-3 text-sm leading-7 text-zinc-400">{detail.description}</p>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">When</p>
                        <p className="mt-2 text-sm text-zinc-200">{formatEventDateRange(detail.startsAtUtc, detail.endsAtUtc)}</p>
                      </div>
                      <div>
                        <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Where</p>
                        <p className="mt-2 text-sm text-zinc-200">{detail.location || "TBA"}</p>
                      </div>
                    </div>
                    <CapacityLine capacity={detail.capacity} confirmedCount={detail.confirmedCount} waitlistCount={detail.waitlistCount} />
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="panel-muted p-5">
                    <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Read-only student frame</p>
                    <p className="mt-5 max-w-xl text-sm leading-7 text-zinc-400">
                      This preview keeps the student-facing copy and capacity treatment visible before the event is published, without exposing organizer controls.
                    </p>
                  </div>
                  <div className="metric-tile">
                    <p className="section-label">Release posture</p>
                    <p className="mt-3 text-sm leading-6 text-zinc-300">Use this preview to validate copy, time, venue, and capacity language before changing event status.</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid flex-1 gap-4 p-5 sm:p-6 xl:grid-cols-[1.2fr_0.8fr]">
                <div className="panel-muted overflow-hidden">
                  <div className="border-b border-zinc-800/70 px-5 py-4">
                    <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Confirmed registrations</p>
                  </div>
                  {confirmedSupported ? (
                    confirmed.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="min-w-full">
                          <thead className="border-b border-zinc-800/70 bg-zinc-950/70">
                            <tr className="text-left">
                              <th className="px-5 py-3 font-mono text-[11px] tracking-[0.2em] text-zinc-500 uppercase">Name</th>
                              <th className="px-5 py-3 font-mono text-[11px] tracking-[0.2em] text-zinc-500 uppercase">Email</th>
                              <th className="px-5 py-3 font-mono text-[11px] tracking-[0.2em] text-zinc-500 uppercase">Registered At</th>
                            </tr>
                          </thead>
                          <tbody>
                            {confirmed.map((entry) => (
                              <tr className="border-b border-zinc-800/60 last:border-b-0" key={entry.id}>
                                <td className="px-5 py-4 text-sm text-zinc-100">{entry.name}</td>
                                <td className="px-5 py-4 text-sm text-zinc-400">{entry.email}</td>
                                <td className="px-5 py-4 font-mono text-xs text-zinc-400">{formatAbsoluteTimestamp(entry.registeredAtUtc)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="p-4">
                        <EmptyPanel
                          description="Confirmed registrations will appear here with absolute timestamps once students start claiming seats."
                          eyebrow="No confirmed seats"
                          title="No confirmed registrations yet."
                        />
                      </div>
                    )
                  ) : (
                    <div className="p-4">
                      <EmptyPanel
                        description="The PDF-required organizer registrations endpoint is not available in the current backend yet. The table will populate automatically when `/api/events/{id}/registrations` exists."
                        eyebrow="Endpoint pending"
                        title="Confirmed roster unavailable."
                      />
                    </div>
                  )}
                </div>

                <div className="relative panel-muted overflow-hidden">
                  {waitlistSupported && waitlist.length > 0 ? (
                    <BorderBeam colorFrom="#f8fafc" colorTo="#71717a" duration={10} size={110} />
                  ) : null}
                  <div className="border-b border-zinc-800/70 px-5 py-4">
                    <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Waitlist FIFO queue</p>
                  </div>
                  {waitlistSupported ? (
                    waitlist.length > 0 ? (
                      <div className="divide-y divide-zinc-800/60">
                        {waitlist.map((entry, index) => (
                          <div className="px-5 py-4" key={entry.id}>
                            <div className="flex items-start gap-4">
                              <span className="font-mono text-sm text-zinc-500">{String(entry.waitlistPosition ?? index + 1).padStart(2, "0")}.</span>
                              <div>
                                <p className="text-sm font-medium tracking-tight text-zinc-100">{entry.name}</p>
                                <p className="mt-1 text-sm text-zinc-400">{entry.email}</p>
                                <p className="mt-2 font-mono text-[11px] text-zinc-500">{formatAbsoluteTimestamp(entry.registeredAtUtc)}</p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-4">
                        <EmptyPanel
                          description="The queue is empty. Once capacity is exceeded, students will appear here in deterministic FIFO order."
                          eyebrow="No waitlist"
                          title="Queue clear."
                        />
                      </div>
                    )
                  ) : (
                    <div className="p-4">
                      <EmptyPanel
                        description="The frontend is ready for `/api/events/{id}/waitlist`, including explicit numeric queue positions."
                        eyebrow="Endpoint pending"
                        title="Waitlist feed unavailable."
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 sm:p-5">
            <EmptyPanel
              description="Select one of your events from the left rail to open the organizer detail surface, preview mode, and queue analytics."
              eyebrow="No selection"
              title="Choose an event."
            />
          </div>
        )}
      </section>
    </div>
  );
}
