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
  status: string;
  createdAtUtc: string;
  updatedAtUtc: string;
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
};

export type EventFilters = {
  name: string;
  category: string;
  startDate: string;
  endDate: string;
};
