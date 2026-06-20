export type EventStatus = "Draft" | "Published" | "Cancelled";

export type EventSummary = {
  id: string;
  organizerId: string;
  title: string;
  description: string;
  category: string;
  startsAtUtc: string;
  endsAtUtc: string;
  location: string | null;
  capacity: number;
  confirmedCount: number;
  waitlistCount: number;
  status: EventStatus;
  createdAtUtc: string;
  updatedAtUtc: string;
};

export type EventDetail = EventSummary & {
  confirmedCount: number;
  waitlistCount: number;
  occupancyPercent: number;
};

export type EventApiResponse = {
  id: unknown;
  organizerId: unknown;
  title: unknown;
  description: unknown;
  category: unknown;
  startsAtUtc: unknown;
  endsAtUtc: unknown;
  location: unknown;
  capacity: unknown;
  status: unknown;
  createdAtUtc: unknown;
  updatedAtUtc: unknown;
  confirmedCount?: unknown;
  waitlistCount?: unknown;
};

export type EventFilters = {
  name: string;
  category: string;
  startDate: string;
  endDate: string;
};

export type EventDraftInput = {
  title: string;
  description: string;
  category: string;
  startsAt: string;
  endsAt: string;
  location: string;
  capacity: string;
  status: EventStatus;
};

export type OrganizerRegistration = {
  id: string;
  userId: string;
  name: string;
  email: string;
  registeredAtUtc: string;
  status: "Confirmed" | "Waitlisted" | "Cancelled";
  waitlistPosition?: number;
};

export type MyRegistration = {
  id: string;
  eventId: string;
  eventTitle: string;
  status: "Confirmed" | "Waitlisted" | "Cancelled";
  registeredAtUtc: string;
  waitlistPosition: number | null;
  startsAtUtc: string;
  endsAtUtc: string;
  location: string | null;
};

export type RegistrationMutationResult = {
  id: string;
  eventId: string;
  userId: string;
  status: "Confirmed" | "Waitlisted" | "Cancelled";
  registeredAtUtc: string;
  waitlistPosition: number | null;
};
