import { FormEvent, useEffect, useState } from "react";

import { emptyEventDraft, eventToDraftInput } from "@/lib/events";
import type { EventDraftInput, EventSummary } from "@/types/events";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function EventForm({
  event,
  mode,
  isSubmitting,
  error,
  onCancel,
  onSubmit,
}: {
  event?: EventSummary | null;
  mode: "create" | "edit";
  isSubmitting: boolean;
  error: string;
  onCancel: () => void;
  onSubmit: (draft: EventDraftInput) => Promise<void>;
}) {
  const [draft, setDraft] = useState<EventDraftInput>(() => (event ? eventToDraftInput(event) : emptyEventDraft()));

  useEffect(() => {
    setDraft(event ? eventToDraftInput(event) : emptyEventDraft());
  }, [event]);

  async function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    await onSubmit(draft);
  }

  function update<K extends keyof EventDraftInput>(key: K, value: EventDraftInput[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  return (
    <form className="panel-card overflow-hidden" onSubmit={handleSubmit}>
      <div className="border-b border-zinc-800/70 px-5 py-5">
        <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">{mode === "create" ? "New draft" : "Edit event"}</p>
        <h3 className="mt-2 text-xl font-medium tracking-tight text-zinc-100">
          {mode === "create" ? "Create organizer draft" : "Update event metadata"}
        </h3>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-zinc-400">
          Keep the event metadata clean here first. Publish later from management when copy, timing, and capacity are ready for students.
        </p>
      </div>

      <div className="grid gap-5 px-5 py-5 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-5">
        <label className="block space-y-2 md:col-span-2">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Title</span>
          <Input onChange={(eventTarget) => update("title", eventTarget.currentTarget.value)} required value={draft.title} />
        </label>

        <label className="block space-y-2">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Category</span>
          <Input onChange={(eventTarget) => update("category", eventTarget.currentTarget.value)} required value={draft.category} />
        </label>

        <label className="block space-y-2">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Capacity</span>
          <Input className="font-mono" min={1} onChange={(eventTarget) => update("capacity", eventTarget.currentTarget.value)} required type="number" value={draft.capacity} />
        </label>

        <label className="block space-y-2">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Starts at</span>
          <Input className="font-mono" onChange={(eventTarget) => update("startsAt", eventTarget.currentTarget.value)} required type="datetime-local" value={draft.startsAt} />
        </label>

        <label className="block space-y-2">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Ends at</span>
          <Input className="font-mono" onChange={(eventTarget) => update("endsAt", eventTarget.currentTarget.value)} required type="datetime-local" value={draft.endsAt} />
        </label>

        <label className="block space-y-2 md:col-span-2">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Location / URL</span>
          <Input onChange={(eventTarget) => update("location", eventTarget.currentTarget.value)} value={draft.location} />
        </label>

        <label className="block space-y-2 md:col-span-2">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Description</span>
          <Textarea className="min-h-44" onChange={(eventTarget) => update("description", eventTarget.currentTarget.value)} required value={draft.description} />
        </label>
        </div>

        <div className="space-y-5">
          <div className="hero-sheen panel-muted p-5">
            <p className="section-label">Publishing posture</p>
            <p className="mt-3 text-sm leading-6 text-zinc-300">
              Drafts remain private to organizers. Published events move into the student catalog. Cancelled events stay visible operationally but close activity.
            </p>
          </div>

          <label className="block space-y-2">
            <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Status</span>
            <select
              className="h-11 w-full rounded-xl border border-zinc-800/70 bg-gradient-to-b from-zinc-900/75 to-zinc-950/90 px-3.5 font-mono text-sm text-zinc-100 outline-none transition-all duration-200 focus:border-zinc-700 focus:ring-2 focus:ring-zinc-700/60"
              onChange={(eventTarget) => update("status", eventTarget.currentTarget.value as EventDraftInput["status"])}
              value={draft.status}
            >
              <option value="Draft">Draft</option>
              <option value="Published">Published</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </label>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
            <div className="metric-tile">
              <p className="section-label">Capacity</p>
              <p className="mt-3 text-sm leading-6 text-zinc-300">Seat limits shape the confirmed roster and FIFO waitlist behavior once registrations open.</p>
            </div>
            <div className="metric-tile">
              <p className="section-label">Venue</p>
              <p className="mt-3 text-sm leading-6 text-zinc-300">Use a room, hall, or meeting URL so students can act on the event detail page immediately.</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-zinc-800/70 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-h-5 text-sm text-red-300">{error}</div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button onClick={onCancel} type="button" variant="outline">
            Cancel
          </Button>
          <Button disabled={isSubmitting} type="submit">
            {isSubmitting ? "Saving..." : mode === "create" ? "Create Draft" : "Save Changes"}
          </Button>
        </div>
      </div>
    </form>
  );
}
