import { useEffect, useState } from "react";

import { EventForm } from "./dashboard/EventForm";
import { Button } from "./ui/button";
import { EmptyPanel } from "./dashboard/EmptyPanel";
import { fetchEvent, upsertEvent } from "../lib/events";
import type { AuthState } from "../types/auth";
import type { EventDraftInput, EventSummary } from "../types/events";

export function CreateEventPage({
  auth,
  eventId,
  onNavigate,
}: {
  auth: AuthState;
  eventId: string;
  onNavigate: (route: string) => void;
}) {
  const [event, setEvent] = useState<EventSummary | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!eventId) {
      setEvent(null);
      return;
    }

    setIsLoading(true);
    setError("");

    fetchEvent(eventId, auth)
      .then((loaded) => {
        setEvent(loaded);
      })
      .catch((caught) => {
        setError(caught instanceof Error ? caught.message : "Unable to load the event.");
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [eventId, auth]);

  async function handleSubmit(draft: EventDraftInput) {
    setIsSubmitting(true);
    setError("");

    try {
      const saved = await upsertEvent(auth, draft, eventId || undefined);
      onNavigate(`/dashboard/manage?event=${saved.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save the event.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="bg-black text-zinc-100">
      <div className="mx-auto max-w-7xl border-x border-zinc-800">
        <div className="border-b border-zinc-800 px-5 py-5 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">{eventId ? "Edit event" : "Create draft"}</p>
              <h1 className="mt-2 text-3xl font-medium tracking-tight text-zinc-50">
                {eventId ? "Update organizer draft" : "Create organizer draft"}
              </h1>
            </div>
            <Button className="rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950" onClick={() => onNavigate("/dashboard/manage")} type="button" variant="outline">
              Back to management
            </Button>
          </div>
        </div>

        <div className="px-5 py-6 lg:px-8 lg:py-8">
          {isLoading ? (
            <div className="border border-zinc-800 p-6">
              <div className="h-5 w-48 animate-pulse bg-zinc-900" />
              <div className="mt-4 h-4 w-80 animate-pulse bg-zinc-900" />
            </div>
          ) : eventId && !event ? (
            <EmptyPanel
              description="The requested event could not be loaded. It may not exist, or the current role does not have access to it."
              eyebrow="Unavailable"
              title="Event not found."
            />
          ) : (
            <EventForm error={error} event={event} isSubmitting={isSubmitting} mode={eventId ? "edit" : "create"} onCancel={() => onNavigate("/dashboard/manage")} onSubmit={handleSubmit} />
          )}
        </div>
      </div>
    </section>
  );
}
