import { apiBaseUrl } from "./runtime";
import type { AuthState } from "../types/auth";
import type {
  EventApiResponse,
  EventDetail,
  EventDraftInput,
  EventFilters,
  EventStatus,
  EventSummary,
  MyRegistration,
  OrganizerRegistration,
  RegistrationMutationResult,
} from "../types/events";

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

export function formatAbsoluteTimestamp(value: string) {
  const date = new Date(value);
  const formatter = new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  return formatter.format(date).replace(",", "");
}

export function getStatusMarker(status: EventStatus) {
  if (status === "Published") {
    return "[ • PUBLISHED ]";
  }

  if (status === "Cancelled") {
    return "[ • CANCELLED ]";
  }

  return "[ • DRAFT ]";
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
    confirmedCount: normalizeOptionalNumber(event.confirmedCount) ?? 0,
    waitlistCount: normalizeOptionalNumber(event.waitlistCount) ?? 0,
    status: normalizeEventStatus(event.status),
    createdAtUtc: normalizeScalarValue(event.createdAtUtc),
    updatedAtUtc: normalizeScalarValue(event.updatedAtUtc),
  };
}

export function toEventDetail(event: EventSummary): EventDetail {
  return {
    ...event,
    occupancyPercent:
      event.capacity > 0 ? Math.min(100, Math.round((event.confirmedCount / event.capacity) * 100)) : 0,
  };
}

export function emptyEventDraft(status: EventStatus = "Draft"): EventDraftInput {
  return {
    title: "",
    description: "",
    category: "",
    startsAt: "",
    endsAt: "",
    location: "",
    capacity: "30",
    status,
  };
}

export function eventToDraftInput(event: EventSummary): EventDraftInput {
  return {
    title: event.title,
    description: event.description,
    category: event.category,
    startsAt: toDateTimeLocalValue(event.startsAtUtc),
    endsAt: toDateTimeLocalValue(event.endsAtUtc),
    location: event.location ?? "",
    capacity: String(event.capacity),
    status: event.status,
  };
}

export async function fetchEvents(filters: EventFilters, auth: AuthState) {
  const response = await fetch(`${apiBaseUrl}/api/events${buildEventQuery(filters)}`, {
    headers: buildHeaders(auth),
  });

  if (!response.ok) {
    throw new Error(await readProblemDetail(response, "Unable to load events."));
  }

  const payload = ((await response.json()) as EventApiResponse[]).map(normalizeEventSummary);
  return applyRoleVisibility(payload, auth);
}

export async function fetchEvent(id: string, auth: AuthState) {
  const response = await fetch(`${apiBaseUrl}/api/events/${id}`, {
    headers: buildHeaders(auth),
  });

  if (!response.ok) {
    throw new Error(await readProblemDetail(response, "Unable to load the event."));
  }

  return normalizeEventSummary((await response.json()) as EventApiResponse);
}

export async function upsertEvent(auth: AuthState, draft: EventDraftInput, eventId?: string) {
  const response = await fetch(eventId ? `${apiBaseUrl}/api/events/${eventId}` : `${apiBaseUrl}/api/events`, {
    method: eventId ? "PUT" : "POST",
    headers: {
      ...buildHeaders(auth),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      title: draft.title.trim(),
      description: draft.description.trim(),
      category: draft.category.trim(),
      startsAtUtc: new Date(draft.startsAt).toISOString(),
      endsAtUtc: new Date(draft.endsAt).toISOString(),
      location: draft.location.trim() || null,
      capacity: Number(draft.capacity),
      status: statusToNumber(draft.status),
    }),
  });

  if (!response.ok) {
    throw new Error(await readProblemDetail(response, eventId ? "Unable to update the event." : "Unable to create the event."));
  }

  return normalizeEventSummary((await response.json()) as EventApiResponse);
}

export async function publishEvent(auth: AuthState, event: EventSummary) {
  const publishResponse = await fetch(`${apiBaseUrl}/api/events/${event.id}/publish`, {
    method: "POST",
    headers: buildHeaders(auth),
  });

  if (publishResponse.ok) {
    return publishResponse.status === 204 ? { ...event, status: "Published" as const } : normalizeEventSummary((await publishResponse.json()) as EventApiResponse);
  }

  if (publishResponse.status !== 404) {
    throw new Error(await readProblemDetail(publishResponse, "Unable to publish the event."));
  }

  // The current backend still uses the generic event update surface, so the UI falls back
  // to a status update until the PDF-specified publish endpoint lands.
  return upsertEvent(auth, eventToDraftInput({ ...event, status: "Published" }), event.id);
}

export async function cancelEvent(auth: AuthState, event: EventSummary) {
  const cancelResponse = await fetch(`${apiBaseUrl}/api/events/${event.id}/cancel`, {
    method: "POST",
    headers: buildHeaders(auth),
  });

  if (cancelResponse.ok) {
    return cancelResponse.status === 204 ? { ...event, status: "Cancelled" as const } : normalizeEventSummary((await cancelResponse.json()) as EventApiResponse);
  }

  if (cancelResponse.status !== 404) {
    throw new Error(await readProblemDetail(cancelResponse, "Unable to cancel the event."));
  }

  // Same compatibility path as publish: preserve the organizer control now, then swap
  // to the dedicated cancel endpoint automatically once the API exposes it.
  return upsertEvent(auth, eventToDraftInput({ ...event, status: "Cancelled" }), event.id);
}

export async function fetchOrganizerRegistrations(auth: AuthState, eventId: string) {
  return fetchRegistrationCollection(`${apiBaseUrl}/api/events/${eventId}/registrations`, auth, "confirmed");
}

export async function fetchOrganizerWaitlist(auth: AuthState, eventId: string) {
  return fetchRegistrationCollection(`${apiBaseUrl}/api/events/${eventId}/waitlist`, auth, "waitlist");
}

export async function fetchMyRegistrations(auth: AuthState) {
  const response = await fetch(`${apiBaseUrl}/api/registrations/me`, {
    headers: buildHeaders(auth),
  });

  if (response.status === 404) {
    return { supported: false as const, data: [] as MyRegistration[] };
  }

  if (!response.ok) {
    throw new Error(await readProblemDetail(response, "Unable to load your registrations."));
  }

  const payload = (await response.json()) as Array<Record<string, unknown>>;
  return {
    supported: true as const,
    data: payload.map(normalizeMyRegistration),
  };
}

export async function registerForEvent(auth: AuthState, eventId: string) {
  const response = await fetch(`${apiBaseUrl}/api/events/${eventId}/registrations`, {
    method: "POST",
    headers: {
      ...buildHeaders(auth),
      "Content-Type": "application/json",
    },
  });

  if (response.status === 404) {
    return { supported: false as const };
  }

  if (!response.ok) {
    throw new Error(await readProblemDetail(response, "Unable to register for this event."));
  }

  return {
    supported: true as const,
    registration: normalizeRegistrationMutation((await response.json()) as Record<string, unknown>),
  };
}

export async function cancelRegistration(auth: AuthState, registrationId: string) {
  const response = await fetch(`${apiBaseUrl}/api/registrations/${registrationId}`, {
    method: "DELETE",
    headers: buildHeaders(auth),
  });

  if (response.status === 404) {
    return { supported: false as const };
  }

  if (!response.ok) {
    throw new Error(await readProblemDetail(response, "Unable to cancel this registration."));
  }

  return { supported: true as const };
}

export function groupEventsForBrowse(events: EventSummary[]) {
  const upcoming = events.filter((event) => event.status === "Published");
  const drafts = events.filter((event) => event.status === "Draft");
  const cancelled = events.filter((event) => event.status === "Cancelled");

  return { upcoming, drafts, cancelled };
}

function applyRoleVisibility(events: EventSummary[], auth: AuthState) {
  if (!auth.user) {
    return events.filter((event) => event.status === "Published");
  }

  if (auth.user.role === "Student") {
    return events.filter((event) => event.status === "Published");
  }

  return events;
}

async function fetchRegistrationCollection(
  endpoint: string,
  auth: AuthState,
  type: "confirmed" | "waitlist",
) {
  const response = await fetch(endpoint, {
    headers: buildHeaders(auth),
  });

  if (response.status === 404) {
    return { supported: false as const, data: [] as OrganizerRegistration[] };
  }

  if (!response.ok) {
    throw new Error(
      await readProblemDetail(
        response,
        type === "confirmed" ? "Unable to load confirmed registrations." : "Unable to load the waitlist.",
      ),
    );
  }

  const payload = (await response.json()) as Array<Record<string, unknown>>;
  return {
    supported: true as const,
    data: payload.map((entry, index) => normalizeOrganizerRegistration(entry, type, index)),
  };
}

function normalizeOrganizerRegistration(
  entry: Record<string, unknown>,
  type: "confirmed" | "waitlist",
  index: number,
): OrganizerRegistration {
  return {
    id: normalizeScalarValue(entry.id),
    userId: normalizeScalarValue(entry.userId),
    name:
      normalizeScalarValue(entry.name) ||
      normalizeScalarValue(entry.displayName) ||
      normalizeScalarValue(entry.userName) ||
      "Unknown",
    email: normalizeScalarValue(entry.email),
    registeredAtUtc:
      normalizeScalarValue(entry.registeredAtUtc) ||
      normalizeScalarValue(entry.createdAtUtc) ||
      normalizeScalarValue(entry.confirmedAtUtc),
    status: type === "confirmed" ? "Confirmed" : "Waitlisted",
    waitlistPosition:
      type === "waitlist"
        ? normalizeOptionalNumber(entry.position) ?? normalizeOptionalNumber(entry.waitlistPosition) ?? index + 1
        : undefined,
  };
}

function normalizeMyRegistration(entry: Record<string, unknown>): MyRegistration {
  return {
    id: normalizeScalarValue(entry.id),
    eventId: normalizeScalarValue(entry.eventId),
    eventTitle: normalizeScalarValue(entry.eventTitle) || normalizeScalarValue(entry.title),
    status: normalizeRegistrationStatus(entry.status),
    registeredAtUtc: normalizeScalarValue(entry.registeredAtUtc) || normalizeScalarValue(entry.createdAtUtc),
    waitlistPosition: normalizeOptionalNumber(entry.waitlistPosition) ?? normalizeOptionalNumber(entry.position),
    startsAtUtc: normalizeScalarValue(entry.startsAtUtc),
    endsAtUtc: normalizeScalarValue(entry.endsAtUtc),
    location: typeof entry.location === "string" ? entry.location : null,
  };
}

function normalizeRegistrationMutation(entry: Record<string, unknown>): RegistrationMutationResult {
  return {
    id: normalizeScalarValue(entry.id),
    eventId: normalizeScalarValue(entry.eventId),
    userId: normalizeScalarValue(entry.userId),
    status: normalizeRegistrationStatus(entry.status),
    registeredAtUtc: normalizeScalarValue(entry.registeredAtUtc) || normalizeScalarValue(entry.createdAtUtc),
    waitlistPosition: normalizeOptionalNumber(entry.waitlistPosition) ?? normalizeOptionalNumber(entry.position),
  };
}

function normalizeRegistrationStatus(status: unknown): "Confirmed" | "Waitlisted" | "Cancelled" {
  if (status === 1 || status === "1" || status === "Confirmed") {
    return "Confirmed";
  }

  if (status === 2 || status === "2" || status === "Waitlisted") {
    return "Waitlisted";
  }

  return "Cancelled";
}

function statusToNumber(status: EventStatus) {
  if (status === "Published") {
    return 2;
  }

  if (status === "Cancelled") {
    return 3;
  }

  return 1;
}

function normalizeEventStatus(status: unknown): EventStatus {
  if (status === 1 || status === "1" || status === "Draft") {
    return "Draft";
  }

  if (status === 2 || status === "2" || status === "Published") {
    return "Published";
  }

  if (status === 3 || status === "3" || status === "Cancelled") {
    return "Cancelled";
  }

  return "Draft";
}

function normalizeOptionalNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function normalizeScalarValue(value: unknown) {
  if (Array.isArray(value)) {
    const firstString = value.find((item): item is string => typeof item === "string" && item.length > 0);
    return firstString ?? "";
  }

  return typeof value === "string" ? value : "";
}

async function readProblemDetail(response: Response, fallback: string) {
  const problem = await response.json().catch(() => null);
  return typeof problem?.detail === "string" ? problem.detail : fallback;
}

function buildHeaders(auth: AuthState) {
  const headers: Record<string, string> = {};

  if (auth.token) {
    headers.Authorization = `Bearer ${auth.token}`;
  }

  return headers;
}

function toDateTimeLocalValue(value: string) {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}
