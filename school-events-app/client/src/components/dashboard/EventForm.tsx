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
    <form className="border border-zinc-800" onSubmit={handleSubmit}>
      <div className="border-b border-zinc-800 px-4 py-4">
        <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">{mode === "create" ? "New draft" : "Edit event"}</p>
        <h3 className="mt-2 text-lg font-medium tracking-tight text-zinc-100">
          {mode === "create" ? "Create organizer draft" : "Update event metadata"}
        </h3>
      </div>

      <div className="grid gap-0 md:grid-cols-2">
        <label className="border-b border-zinc-800 px-4 py-3 md:col-span-2">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Title</span>
          <Input
            className="mt-3 rounded-none border-zinc-800 bg-black px-0 text-zinc-100 placeholder:text-zinc-600 focus-visible:border-zinc-500"
            onChange={(eventTarget) => update("title", eventTarget.currentTarget.value)}
            required
            value={draft.title}
          />
        </label>

        <label className="border-b border-zinc-800 px-4 py-3 md:border-r">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Category</span>
          <Input
            className="mt-3 rounded-none border-zinc-800 bg-black px-0 text-zinc-100 placeholder:text-zinc-600 focus-visible:border-zinc-500"
            onChange={(eventTarget) => update("category", eventTarget.currentTarget.value)}
            required
            value={draft.category}
          />
        </label>

        <label className="border-b border-zinc-800 px-4 py-3">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Capacity</span>
          <Input
            className="mt-3 rounded-none border-zinc-800 bg-black px-0 font-mono text-zinc-100 placeholder:text-zinc-600 focus-visible:border-zinc-500"
            min={1}
            onChange={(eventTarget) => update("capacity", eventTarget.currentTarget.value)}
            required
            type="number"
            value={draft.capacity}
          />
        </label>

        <label className="border-b border-zinc-800 px-4 py-3 md:border-r">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Starts at</span>
          <Input
            className="mt-3 rounded-none border-zinc-800 bg-black px-0 font-mono text-zinc-100 placeholder:text-zinc-600 focus-visible:border-zinc-500"
            onChange={(eventTarget) => update("startsAt", eventTarget.currentTarget.value)}
            required
            type="datetime-local"
            value={draft.startsAt}
          />
        </label>

        <label className="border-b border-zinc-800 px-4 py-3">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Ends at</span>
          <Input
            className="mt-3 rounded-none border-zinc-800 bg-black px-0 font-mono text-zinc-100 placeholder:text-zinc-600 focus-visible:border-zinc-500"
            onChange={(eventTarget) => update("endsAt", eventTarget.currentTarget.value)}
            required
            type="datetime-local"
            value={draft.endsAt}
          />
        </label>

        <label className="border-b border-zinc-800 px-4 py-3 md:col-span-2">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Location / URL</span>
          <Input
            className="mt-3 rounded-none border-zinc-800 bg-black px-0 text-zinc-100 placeholder:text-zinc-600 focus-visible:border-zinc-500"
            onChange={(eventTarget) => update("location", eventTarget.currentTarget.value)}
            value={draft.location}
          />
        </label>

        <label className="border-b border-zinc-800 px-4 py-3 md:col-span-2">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Description</span>
          <Textarea
            className="mt-3 min-h-40 rounded-none border-zinc-800 bg-black px-0 text-zinc-100 placeholder:text-zinc-600 focus-visible:border-zinc-500"
            onChange={(eventTarget) => update("description", eventTarget.currentTarget.value)}
            required
            value={draft.description}
          />
        </label>

        <label className="border-b border-zinc-800 px-4 py-3 md:col-span-2">
          <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Status</span>
          <select
            className="mt-3 w-full border border-zinc-800 bg-black px-3 py-2 font-mono text-sm text-zinc-100 outline-none focus:border-zinc-500"
            onChange={(eventTarget) => update("status", eventTarget.currentTarget.value as EventDraftInput["status"])}
            value={draft.status}
          >
            <option value="Draft">Draft</option>
            <option value="Published">Published</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </label>
      </div>

      <div className="flex flex-col gap-3 border-t border-zinc-800 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-h-5 text-sm text-red-400">{error}</div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            className="rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950"
            onClick={onCancel}
            type="button"
            variant="outline"
          >
            Cancel
          </Button>
          <Button className="rounded-none border border-zinc-100 bg-zinc-100 text-black hover:bg-zinc-200" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Saving..." : mode === "create" ? "Create Draft" : "Save Changes"}
          </Button>
        </div>
      </div>
    </form>
  );
}
