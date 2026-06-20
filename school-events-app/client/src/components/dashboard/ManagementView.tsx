import { Pencil, Plus, RefreshCw, Send, Trash2 } from "lucide-react";
import { useState } from "react";

import { CapacityLine } from "./CapacityLine";
import { EmptyPanel } from "./EmptyPanel";
import { StatusChip } from "./StatusChip";
import { Button } from "@/components/ui/button";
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
  const detail = selectedEvent ? toEventDetail(selectedEvent, confirmed.length, waitlist.length) : null;

  return (
    <div className="grid min-h-[calc(100vh-140px)] lg:grid-cols-[320px_minmax(0,1fr)]">
      <section className="border-b border-zinc-800 lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div>
            <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Organizer rail</p>
            <h2 className="mt-2 text-lg font-medium tracking-tight text-zinc-100">Event Management</h2>
          </div>
          <div className="flex items-center gap-2">
            <Button className="rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950" onClick={() => void onRefresh()} size="icon" type="button" variant="outline">
              <RefreshCw className="size-4" />
            </Button>
            <Button className="rounded-none border border-zinc-100 bg-zinc-100 text-black hover:bg-zinc-200" onClick={onCreate} type="button">
              <Plus className="size-4" />
              Create
            </Button>
          </div>
        </div>

        {error ? <div className="border-b border-zinc-800 px-5 py-3 text-sm text-red-400">{error}</div> : null}

        <div className="divide-y divide-zinc-800">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, index) => (
              <div className="px-5 py-4" key={index}>
                <div className="h-4 w-24 animate-pulse bg-zinc-900" />
                <div className="mt-3 h-5 w-3/4 animate-pulse bg-zinc-900" />
              </div>
            ))
          ) : events.length > 0 ? (
            events.map((event) => (
              <button
                className="w-full px-5 py-4 text-left transition hover:bg-zinc-950"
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
                  {selectedEvent?.id === event.id ? <span className="font-mono text-[11px] text-zinc-400">[ OPEN ]</span> : null}
                </div>
              </button>
            ))
          ) : (
            <EmptyPanel
              description="Create a draft event first. Organizer-only events will appear here for editing, publishing, and operational review."
              eyebrow="No owned events"
              title="Nothing to manage."
            />
          )}
        </div>
      </section>

      <section>
        {detail ? (
          <div className="flex h-full flex-col">
            <div className="border-b border-zinc-800 px-5 py-5">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusChip status={detail.status} />
                    <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">{detail.category}</span>
                  </div>
                  <h1 className="text-3xl font-medium tracking-tight text-zinc-50">{detail.title}</h1>
                  <p className="max-w-3xl text-sm leading-6 text-zinc-400">{detail.description}</p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  {detail.status !== "Published" ? (
                    <Button
                      className="rounded-none border border-zinc-100 bg-zinc-100 text-black hover:bg-zinc-200"
                      disabled={actionPending}
                      onClick={() => void onPublish(detail)}
                      type="button"
                    >
                      <Send className="size-4" />
                      Publish
                    </Button>
                  ) : null}
                  <Button
                    className="rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950"
                    onClick={() => onEdit(detail.id)}
                    type="button"
                    variant="outline"
                  >
                    <Pencil className="size-4" />
                    Edit
                  </Button>
                  <Button
                    className="rounded-none border-red-900 bg-black text-red-300 hover:bg-zinc-950"
                    disabled={actionPending}
                    onClick={() => void onCancelEvent(detail)}
                    type="button"
                    variant="outline"
                  >
                    <Trash2 className="size-4" />
                    Cancel Event
                  </Button>
                </div>
              </div>
            </div>

            <div className="border-b border-zinc-800 px-5 py-4">
              <CapacityLine capacity={detail.capacity} confirmedCount={detail.confirmedCount} waitlistCount={detail.waitlistCount} />
            </div>

            <div className="flex items-center border-b border-zinc-800 px-5">
              <button
                className={`border-r border-zinc-800 px-4 py-3 font-mono text-[11px] tracking-[0.2em] uppercase ${previewMode === "edit" ? "text-zinc-100" : "text-zinc-500"}`}
                onClick={() => setPreviewMode("edit")}
                type="button"
              >
                [ Edit Mode ]
              </button>
              <button
                className={`px-4 py-3 font-mono text-[11px] tracking-[0.2em] uppercase ${previewMode === "student" ? "text-zinc-100" : "text-zinc-500"}`}
                onClick={() => setPreviewMode("student")}
                type="button"
              >
                [ Student Preview ]
              </button>
            </div>

            {actionMessage ? <div className="border-b border-zinc-800 px-5 py-3 text-sm text-zinc-400">{actionMessage}</div> : null}

            {previewMode === "student" ? (
              <div className="grid flex-1 divide-y divide-zinc-800 xl:grid-cols-[1.1fr_0.9fr] xl:divide-x xl:divide-y-0">
                <div className="px-5 py-5">
                  <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Published preview</p>
                  <div className="mt-5 space-y-5">
                    <div>
                      <h2 className="text-2xl font-medium tracking-tight text-zinc-100">{detail.title}</h2>
                      <p className="mt-3 text-sm leading-6 text-zinc-400">{detail.description}</p>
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
                <div className="px-5 py-5">
                  <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Read-only student frame</p>
                  <p className="mt-5 max-w-xl text-sm leading-6 text-zinc-400">
                    This preview keeps the student-facing copy and capacity treatment visible before the event is published, without exposing organizer controls.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid flex-1 divide-y divide-zinc-800 xl:grid-cols-[1.2fr_0.8fr] xl:divide-x xl:divide-y-0">
                <div className="flex flex-col">
                  <div className="border-b border-zinc-800 px-5 py-4">
                    <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Confirmed registrations</p>
                  </div>
                  {confirmedSupported ? (
                    confirmed.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="min-w-full">
                          <thead className="border-b border-zinc-800">
                            <tr className="text-left">
                              <th className="px-5 py-3 font-mono text-[11px] tracking-[0.2em] text-zinc-500 uppercase">Name</th>
                              <th className="px-5 py-3 font-mono text-[11px] tracking-[0.2em] text-zinc-500 uppercase">Email</th>
                              <th className="px-5 py-3 font-mono text-[11px] tracking-[0.2em] text-zinc-500 uppercase">Registered At</th>
                            </tr>
                          </thead>
                          <tbody>
                            {confirmed.map((entry) => (
                              <tr className="border-b border-zinc-800" key={entry.id}>
                                <td className="px-5 py-4 text-sm text-zinc-100">{entry.name}</td>
                                <td className="px-5 py-4 text-sm text-zinc-400">{entry.email}</td>
                                <td className="px-5 py-4 font-mono text-xs text-zinc-400">
                                  {formatAbsoluteTimestamp(entry.registeredAtUtc)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <EmptyPanel
                        description="Confirmed registrations will appear here with absolute timestamps once students start claiming seats."
                        eyebrow="No confirmed seats"
                        title="No confirmed registrations yet."
                      />
                    )
                  ) : (
                    <EmptyPanel
                      description="The PDF-required organizer registrations endpoint is not available in the current backend yet. The table will populate automatically when `/api/events/{id}/registrations` exists."
                      eyebrow="Endpoint pending"
                      title="Confirmed roster unavailable."
                    />
                  )}
                </div>

                <div className="flex flex-col">
                  <div className="border-b border-zinc-800 px-5 py-4">
                    <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Waitlist FIFO queue</p>
                  </div>
                  {waitlistSupported ? (
                    waitlist.length > 0 ? (
                      <div className="divide-y divide-zinc-800">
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
                      <EmptyPanel
                        description="The queue is empty. Once capacity is exceeded, students will appear here in deterministic FIFO order."
                        eyebrow="No waitlist"
                        title="Queue clear."
                      />
                    )
                  ) : (
                    <EmptyPanel
                      description="The frontend is ready for `/api/events/{id}/waitlist`, including explicit numeric queue positions."
                      eyebrow="Endpoint pending"
                      title="Waitlist feed unavailable."
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <EmptyPanel
            description="Select one of your events from the left rail to open the organizer detail surface, preview mode, and queue analytics."
            eyebrow="No selection"
            title="Choose an event."
          />
        )}
      </section>
    </div>
  );
}
