import { FormEvent, useEffect, useState } from "react";
import { apiBaseUrl } from "../lib/runtime";
import { buildEventQuery, countActiveFilters, formatEventDateRange, normalizeEventSummary } from "../lib/events";
import type { EventApiResponse, EventFilters, EventSummary } from "../types/events";

export function EventExplorer() {
  const [draftFilters, setDraftFilters] = useState<EventFilters>({
    name: "",
    category: "",
    startDate: "",
    endDate: "",
  });
  const [appliedFilters, setAppliedFilters] = useState<EventFilters>({
    name: "",
    category: "",
    startDate: "",
    endDate: "",
  });
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadEvents() {
      setIsLoading(true);
      setError("");

      try {
        const response = await fetch(`${apiBaseUrl}/api/events${buildEventQuery(appliedFilters)}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          const problem = await response.json().catch(() => null);
          throw new Error(problem?.detail ?? "Unable to load events.");
        }

        const payload = (await response.json()) as EventApiResponse[];
        setEvents(payload.map(normalizeEventSummary));
      } catch (caught) {
        if (controller.signal.aborted) {
          return;
        }

        setEvents([]);
        setError(caught instanceof Error ? caught.message : "Unable to load events.");
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadEvents();
    return () => controller.abort();
  }, [appliedFilters]);

  const categories = Array.from(new Set(events.map((event) => event.category).filter(Boolean))).sort((left, right) =>
    left.localeCompare(right),
  );
  const activeFilterCount = countActiveFilters(appliedFilters);

  function updateFilter<K extends keyof EventFilters>(key: K, value: EventFilters[K]) {
    setDraftFilters((current) => ({ ...current, [key]: value }));
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draftFilters.startDate && draftFilters.endDate && draftFilters.startDate > draftFilters.endDate) {
      setError("Start date must be earlier than or equal to end date.");
      return;
    }

    setError("");
    setAppliedFilters({
      name: draftFilters.name.trim(),
      category: draftFilters.category.trim(),
      startDate: draftFilters.startDate,
      endDate: draftFilters.endDate,
    });
  }

  function resetFilters() {
    const emptyFilters = { name: "", category: "", startDate: "", endDate: "" };
    setDraftFilters(emptyFilters);
    setAppliedFilters(emptyFilters);
  }

  return (
    <section className="event-explorer">
      <form className="filters-panel" onSubmit={applyFilters}>
        <div className="filters-header">
          <div>
            <p className="eyebrow">Discover</p>
            <h2>Search and filter events</h2>
          </div>
          <div className="filter-count">{activeFilterCount} active</div>
        </div>

        <div className="filters-grid">
          <label>
            Event name
            <input
              value={draftFilters.name}
              onChange={(event) => updateFilter("name", event.currentTarget.value)}
              placeholder="Hackathon, workshop, robotics..."
            />
          </label>
          <label>
            Category
            <input
              value={draftFilters.category}
              onChange={(event) => updateFilter("category", event.currentTarget.value)}
              list="event-category-options"
              placeholder="Technology"
            />
            <datalist id="event-category-options">
              {categories.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </label>
          <label>
            Start date
            <input
              value={draftFilters.startDate}
              onChange={(event) => updateFilter("startDate", event.currentTarget.value)}
              type="date"
            />
          </label>
          <label>
            End date
            <input
              value={draftFilters.endDate}
              onChange={(event) => updateFilter("endDate", event.currentTarget.value)}
              type="date"
            />
          </label>
        </div>

        <div className="filters-actions">
          <button className="primary-button" type="submit">
            Apply filters
          </button>
          <button className="secondary-button" type="button" onClick={resetFilters}>
            Clear
          </button>
        </div>
      </form>

      {error ? <p className="form-error">{error}</p> : null}

      <div className="results-header">
        <div>
          <p className="eyebrow">Results</p>
          <h2>{isLoading ? "Loading events..." : `${events.length} events found`}</h2>
        </div>
      </div>

      {isLoading ? (
        <div className="event-grid">
          {Array.from({ length: 3 }).map((_, index) => (
            <article className="event-card event-card-skeleton" key={index}>
              <div className="skeleton-line skeleton-title" />
              <div className="skeleton-line" />
              <div className="skeleton-line short" />
            </article>
          ))}
        </div>
      ) : events.length > 0 ? (
        <div className="event-grid">
          {events.map((event) => (
            <article className="event-card" key={event.id}>
              <div className="event-card-topline">
                <span className="event-category">{event.category}</span>
                <span className={`event-status event-status-${event.status.toLowerCase()}`}>{event.status}</span>
              </div>
              <h3>{event.title}</h3>
              <p className="event-meta">{formatEventDateRange(event.startsAtUtc, event.endsAtUtc)}</p>
              <p className="event-description">{event.description}</p>
              <dl className="event-details">
                <div>
                  <dt>Location</dt>
                  <dd>{event.location || "TBA"}</dd>
                </div>
                <div>
                  <dt>Capacity</dt>
                  <dd>{event.capacity}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      ) : (
        <section className="empty-results">
          <p className="eyebrow">No matches</p>
          <h2>No events matched these filters.</h2>
          <p className="muted-copy">Try broadening the date range, clearing the category, or using a shorter name.</p>
        </section>
      )}
    </section>
  );
}
