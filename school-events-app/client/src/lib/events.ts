import type { EventApiResponse, EventFilters, EventSummary } from "../types/events";

export function buildEventQuery(filters: EventFilters) {
  const params = new URLSearchParams();

  if (filters.name) {
    params.set("name", filters.name);
  }

  if (filters.category) {
    params.set("category", filters.category);
  }

  if (filters.startDate) {
    params.set("startDate", `${filters.startDate}T00:00:00Z`);
  }

  if (filters.endDate) {
    params.set("endDate", `${filters.endDate}T23:59:59Z`);
  }

  const query = params.toString();
  return query ? `?${query}` : "";
}

export function countActiveFilters(filters: EventFilters) {
  return [filters.name, filters.category, filters.startDate, filters.endDate].filter(Boolean).length;
}

export function formatEventDateRange(startsAtUtc: string, endsAtUtc: string) {
  const startsAt = new Date(startsAtUtc);
  const endsAt = new Date(endsAtUtc);
  const formatter = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return `${formatter.format(startsAt)} - ${formatter.format(endsAt)}`;
}

export function normalizeEventSummary(event: EventApiResponse): EventSummary {
  return {
    id: normalizeScalarValue(event.id),
    organizerId: normalizeScalarValue(event.organizerId),
    title: normalizeScalarValue(event.title),
    description: normalizeScalarValue(event.description),
    category: normalizeScalarValue(event.category),
    startsAtUtc: normalizeScalarValue(event.startsAtUtc),
    endsAtUtc: normalizeScalarValue(event.endsAtUtc),
    location: typeof event.location === "string" ? event.location : null,
    capacity: typeof event.capacity === "number" ? event.capacity : 0,
    status: normalizeEventStatus(event.status),
    createdAtUtc: normalizeScalarValue(event.createdAtUtc),
    updatedAtUtc: normalizeScalarValue(event.updatedAtUtc),
  };
}

function normalizeEventStatus(status: unknown) {
  if (status === 1 || status === "1") {
    return "Draft";
  }

  if (status === 2 || status === "2") {
    return "Published";
  }

  if (status === 3 || status === "3") {
    return "Cancelled";
  }

  return normalizeScalarValue(status);
}

function normalizeScalarValue(value: unknown) {
  if (Array.isArray(value)) {
    const firstString = value.find((item): item is string => typeof item === "string" && item.length > 0);
    return firstString ?? "";
  }

  return typeof value === "string" ? value : "";
}
