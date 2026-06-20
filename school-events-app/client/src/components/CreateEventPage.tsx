import { FormEvent, useState } from "react";
import { apiBaseUrl } from "../lib/runtime";
import type { AuthState } from "../types/auth";

type EventFormState = {
  title: string;
  description: string;
  category: string;
  startsAt: string;
  endsAt: string;
  location: string;
  capacity: string;
  status: "Draft" | "Published";
};

const initialFormState: EventFormState = {
  title: "",
  description: "",
  category: "",
  startsAt: "",
  endsAt: "",
  location: "",
  capacity: "30",
  status: "Draft",
};

export function CreateEventPage({
  auth,
  onNavigate,
}: {
  auth: AuthState;
  onNavigate: (route: string) => void;
}) {
  const [form, setForm] = useState<EventFormState>(initialFormState);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateField<K extends keyof EventFormState>(key: K, value: EventFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.startsAt || !form.endsAt) {
      setError("Start and end time are required.");
      return;
    }

    if (new Date(form.startsAt) >= new Date(form.endsAt)) {
      setError("Start time must be earlier than end time.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch(`${apiBaseUrl}/api/events`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${auth.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: form.title.trim(),
          description: form.description.trim(),
          category: form.category.trim(),
          startsAtUtc: new Date(form.startsAt).toISOString(),
          endsAtUtc: new Date(form.endsAt).toISOString(),
          location: form.location.trim() || null,
          capacity: Number(form.capacity),
          status: form.status === "Draft" ? 1 : 2,
        }),
      });

      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        throw new Error(problem?.detail ?? "Unable to create the event.");
      }

      setForm(initialFormState);
      setSuccess("Event created successfully.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to create the event.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="create-event-page">
      <div className="page-header">
        <div>
          <p className="eyebrow">Organizer tools</p>
          <h1>Create an event</h1>
          <p className="muted-copy">
            Draft an event, choose whether it starts as a draft or goes live immediately, and publish it under your
            organizer account.
          </p>
        </div>
        <button className="secondary-button" type="button" onClick={() => onNavigate("/")}>
          Back to dashboard
        </button>
      </div>

      <form className="create-event-form" onSubmit={handleSubmit}>
        <div className="create-event-grid">
          <label className="field-span-2">
            Title
            <input
              value={form.title}
              onChange={(event) => updateField("title", event.currentTarget.value)}
              minLength={2}
              maxLength={200}
              required
            />
          </label>

          <label>
            Category
            <input
              value={form.category}
              onChange={(event) => updateField("category", event.currentTarget.value)}
              minLength={2}
              maxLength={100}
              required
            />
          </label>

          <label>
            Capacity
            <input
              value={form.capacity}
              onChange={(event) => updateField("capacity", event.currentTarget.value)}
              type="number"
              min={1}
              required
            />
          </label>

          <label>
            Start time
            <input
              value={form.startsAt}
              onChange={(event) => updateField("startsAt", event.currentTarget.value)}
              type="datetime-local"
              required
            />
          </label>

          <label>
            End time
            <input
              value={form.endsAt}
              onChange={(event) => updateField("endsAt", event.currentTarget.value)}
              type="datetime-local"
              required
            />
          </label>

          <label className="field-span-2">
            Location
            <input
              value={form.location}
              onChange={(event) => updateField("location", event.currentTarget.value)}
              maxLength={300}
              placeholder="Auditorium, Building B, online..."
            />
          </label>

          <label className="field-span-2">
            Description
            <textarea
              value={form.description}
              onChange={(event) => updateField("description", event.currentTarget.value)}
              minLength={2}
              maxLength={4000}
              rows={7}
              required
            />
          </label>

          <label>
            Status
            <select
              value={form.status}
              onChange={(event) => updateField("status", event.currentTarget.value as EventFormState["status"])}
            >
              <option value="Draft">Draft</option>
              <option value="Published">Published</option>
            </select>
          </label>
        </div>

        {error ? <p className="form-error">{error}</p> : null}
        {success ? <p className="form-success-dark">{success}</p> : null}

        <div className="create-event-actions">
          <button className="primary-button" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Creating..." : "Create event"}
          </button>
          <button className="secondary-button" type="button" onClick={() => onNavigate("/")}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
