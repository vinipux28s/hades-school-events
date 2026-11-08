import { apiBaseUrl } from "@/lib/runtime"
import type {
  AdminUserApiResponse,
  AuthResponse,
  AuthState,
  CheckInResult,
  CheckInResultApiResponse,
  EventApiResponse,
  EventFilters,
  EventImage,
  EventImageInput,
  EventInput,
  EventStatus,
  Registration,
  RegistrationTicket,
  RegistrationTicketApiResponse,
  RegistrationStatus,
  NotificationMessage,
  NotificationPreferences,
  SchoolEvent,
  User,
} from "@/lib/types"

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
    this.name = "ApiError"
  }
}

export function buildEventQuery(filters: EventFilters) {
  const params = new URLSearchParams()
  if (filters.name) params.set("name", filters.name)
  if (filters.category) params.set("category", filters.category)
  if (filters.startDate) params.set("startDate", `${filters.startDate}T00:00:00Z`)
  if (filters.endDate) params.set("endDate", `${filters.endDate}T23:59:59Z`)
  const query = params.toString()
  return query ? `?${query}` : ""
}

export async function fetchEvents(filters: EventFilters, auth: AuthState) {
  const response = await fetch(`${apiBaseUrl}/api/events${buildEventQuery(filters)}`, {
    headers: buildHeaders(auth),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to load events.")
  }

  const events = ((await response.json()) as EventApiResponse[]).map(normalizeEvent)
  return applyRoleVisibility(events, auth)
}

export async function fetchEvent(id: string, auth: AuthState) {
  const response = await fetch(`${apiBaseUrl}/api/events/${id}`, {
    headers: buildHeaders(auth),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to load the event.")
  }

  return normalizeEvent((await response.json()) as EventApiResponse)
}

export async function uploadEventImages(auth: AuthState, files: File[]) {
  const formData = new FormData()
  files.forEach((file) => formData.append("files", file))

  const response = await fetch(`${apiBaseUrl}/api/events/images`, {
    method: "POST",
    headers: buildHeaders(auth),
    body: formData,
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to upload the event images.")
  }

  const payload = (await response.json()) as Array<Record<string, unknown>>
  const uploadedImages = payload.map(normalizeUploadedEventImage)
  if (uploadedImages.length !== files.length) {
    throw new ApiError(500, "The event image upload response was invalid.")
  }

  return uploadedImages
}

export async function releaseEventImages(auth: AuthState, publicIds: string[]) {
  const response = await fetch(`${apiBaseUrl}/api/events/images/release`, {
    method: "POST",
    headers: {
      ...buildHeaders(auth),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ publicIds }),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to release unused event images.")
  }
}

export async function upsertEvent(auth: AuthState, input: EventInput, eventId?: string) {
  const images = await buildEventImagePayload(auth, input.images)

  const response = await fetch(eventId ? `${apiBaseUrl}/api/events/${eventId}` : `${apiBaseUrl}/api/events`, {
    method: eventId ? "PUT" : "POST",
    headers: {
      ...buildHeaders(auth),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      title: input.title.trim(),
      description: input.description.trim(),
      category: input.category.trim(),
      startsAtUtc: new Date(input.startsAt).toISOString(),
      endsAtUtc: new Date(input.endsAt).toISOString(),
      location: input.location.trim() || null,
      images,
      capacity: Number(input.capacity),
      status: statusToNumber(input.status ?? "DRAFT"),
    }),
  })

  if (!response.ok) {
    throw await toApiError(response, eventId ? "Unable to update the event." : "Unable to create the event.")
  }

  return normalizeEvent((await response.json()) as EventApiResponse)
}

export async function publishEvent(auth: AuthState, event: SchoolEvent) {
  const response = await fetch(`${apiBaseUrl}/api/events/${event.id}/publish`, {
    method: "POST",
    headers: buildHeaders(auth),
  })

  if (response.ok) {
    return response.status === 204 ? { ...event, status: "PUBLISHED" as const } : normalizeEvent((await response.json()) as EventApiResponse)
  }

  if (response.status !== 404) {
    throw await toApiError(response, "Unable to publish the event.")
  }

  return upsertEvent(auth, toEventInput(event, "PUBLISHED"), event.id)
}

export async function cancelEvent(auth: AuthState, event: SchoolEvent) {
  const response = await fetch(`${apiBaseUrl}/api/events/${event.id}/cancel`, {
    method: "POST",
    headers: buildHeaders(auth),
  })

  if (response.ok) {
    return response.status === 204 ? { ...event, status: "CANCELLED" as const } : normalizeEvent((await response.json()) as EventApiResponse)
  }

  if (response.status !== 404) {
    throw await toApiError(response, "Unable to cancel the event.")
  }

  return upsertEvent(auth, toEventInput(event, "CANCELLED"), event.id)
}

export async function startEventCheckIn(auth: AuthState, eventId: string) {
  const response = await fetch(`${apiBaseUrl}/api/events/${eventId}/start-checkin`, {
    method: "POST",
    headers: buildHeaders(auth),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to open check-in.")
  }

  return normalizeEvent((await response.json()) as EventApiResponse)
}

export async function checkInEventRegistration(auth: AuthState, eventId: string, registrationId: string) {
  const response = await fetch(`${apiBaseUrl}/api/events/${eventId}/registrations/${registrationId}/check-in`, {
    method: "POST",
    headers: buildHeaders(auth),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to check in this registration.")
  }

  return normalizeCheckInResult((await response.json()) as CheckInResultApiResponse)
}

export async function verifyEventTicket(auth: AuthState, eventId: string, payload: string) {
  const response = await fetch(`${apiBaseUrl}/api/events/${eventId}/verify-ticket`, {
    method: "POST",
    headers: {
      ...buildHeaders(auth),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ payload }),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to verify this ticket.")
  }

  return normalizeCheckInResult((await response.json()) as CheckInResultApiResponse)
}

export async function registerForEvent(auth: AuthState, eventId: string) {
  const response = await fetch(`${apiBaseUrl}/api/events/${eventId}/registrations`, {
    method: "POST",
    headers: {
      ...buildHeaders(auth),
      "Content-Type": "application/json",
    },
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to register for this event.")
  }

  return normalizeRegistration((await response.json()) as Record<string, unknown>)
}

export async function cancelRegistration(auth: AuthState, registrationId: string) {
  const response = await fetch(`${apiBaseUrl}/api/registrations/${registrationId}`, {
    method: "DELETE",
    headers: buildHeaders(auth),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to cancel this registration.")
  }
}

export async function fetchRegistrationTicket(auth: AuthState, registrationId: string) {
  const response = await fetch(`${apiBaseUrl}/api/registrations/${registrationId}/ticket`, {
    headers: buildHeaders(auth),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to load this ticket.")
  }

  return normalizeRegistrationTicket((await response.json()) as RegistrationTicketApiResponse)
}

export async function fetchMyRegistrations(auth: AuthState) {
  const response = await fetch(`${apiBaseUrl}/api/registrations/me`, {
    headers: buildHeaders(auth),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to load your registrations.")
  }

  const userId = auth.user?.id ?? ""
  return ((await response.json()) as Array<Record<string, unknown>>).map((entry) =>
    normalizeRegistration({ ...entry, userId }, "student"),
  )
}

export async function updateProfile(auth: AuthState, input: { name: string }) {
  const response = await fetch(`${apiBaseUrl}/api/users/me`, {
    method: "PUT",
    headers: {
      ...buildHeaders(auth),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ displayName: input.name.trim() }),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to update your profile.")
  }

  return (await response.json()) as AuthResponse
}

export async function fetchAdminUsers(auth: AuthState, query: string) {
  const normalizedQuery = query.trim().toLowerCase()
  const params = new URLSearchParams()
  if (normalizedQuery) {
    params.set("query", normalizedQuery)
  }

  const response = await fetch(`${apiBaseUrl}/api/admin/users${params.size > 0 ? `?${params.toString()}` : ""}`, {
    headers: buildHeaders(auth),
  })

  if (response.status === 404) {
    return null
  }

  if (!response.ok) {
    throw await toApiError(response, "Unable to load users.")
  }

  const users = ((await response.json()) as AdminUserApiResponse[]).map(normalizeAdminUser)
  if (!normalizedQuery) {
    return users
  }

  return users.filter((user) => {
    const haystacks = [user.name, user.email]
    return haystacks.some((value) => value.toLowerCase().includes(normalizedQuery))
  })
}

export async function fetchAdminMaintenance(auth: AuthState) {
  const response = await fetch(`${apiBaseUrl}/api/admin/maintenance`, { headers: buildHeaders(auth) })
  if (!response.ok) throw await toApiError(response, "Unable to load maintenance report.")
  return response.json() as Promise<{
    invalidRecords: { type: string; id: string; reason: string; createdAtUtc: string }[]
    expiredSessions: { id: string; userName: string; userEmail: string; createdAtUtc: string; expiresAtUtc: string }[]
  }>
}

export async function updateAdminUserRole(auth: AuthState, user: User, role: User["role"]) {
  if (role === "organizer") {
    const promoteResponse = await fetch(`${apiBaseUrl}/api/admin/users/promote`, {
      method: "POST",
      headers: {
        ...buildHeaders(auth),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: user.email }),
    })

    if (promoteResponse.ok) {
      return { ...user, role: "organizer" as const }
    }

    if (promoteResponse.status !== 404) {
      throw await toApiError(promoteResponse, "Unable to update user role.")
    }
  }

  const response = await fetch(`${apiBaseUrl}/api/admin/users/${user.id}/role`, {
    method: "PUT",
    headers: {
      ...buildHeaders(auth),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ role: roleToNumber(role) }),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to update user role.")
  }

  return normalizeAdminUser((await response.json()) as AdminUserApiResponse)
}

export async function fetchOrganizerRegistrations(auth: AuthState, eventId: string) {
  const response = await fetch(`${apiBaseUrl}/api/events/${eventId}/registrations`, {
    headers: buildHeaders(auth),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to load confirmed registrations.")
  }

  return ((await response.json()) as Array<Record<string, unknown>>).map((entry) =>
    normalizeRegistration({ ...entry, eventId }, "organizer"),
  )
}

export async function fetchOrganizerWaitlist(auth: AuthState, eventId: string) {
  const response = await fetch(`${apiBaseUrl}/api/events/${eventId}/waitlist`, {
    headers: buildHeaders(auth),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to load the waitlist.")
  }

  return ((await response.json()) as Array<Record<string, unknown>>).map((entry, index) =>
    normalizeRegistration({ ...entry, eventId }, "waitlist", index),
  )
}

export async function fetchNotificationInbox(auth: AuthState, includeRead = true) {
  const response = await fetch(`${apiBaseUrl}/api/notifications/inbox?includeRead=${includeRead ? "true" : "false"}`, {
    headers: buildHeaders(auth),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to load notifications.")
  }

  return ((await response.json()) as Array<Record<string, unknown>>).map(normalizeNotificationMessage)
}

export async function fetchNotificationById(auth: AuthState, id: string) {
  const response = await fetch(`${apiBaseUrl}/api/notifications/inbox/${id}`, {
    headers: buildHeaders(auth),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to load this notification.")
  }

  return normalizeNotificationMessage((await response.json()) as Record<string, unknown>)
}

export async function markAllNotificationsRead(auth: AuthState) {
  const response = await fetch(`${apiBaseUrl}/api/notifications/inbox/read-all`, {
    method: "POST",
    headers: buildHeaders(auth),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to mark notifications as read.")
  }
}

export async function fetchNotificationPreferences(auth: AuthState) {
  const response = await fetch(`${apiBaseUrl}/api/notifications/preferences`, {
    headers: buildHeaders(auth),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to load notification preferences.")
  }

  return normalizeNotificationPreferences((await response.json()) as Record<string, unknown>)
}

export async function saveNotificationPreferences(auth: AuthState, preferences: NotificationPreferences) {
  const response = await fetch(`${apiBaseUrl}/api/notifications/preferences`, {
    method: "PUT",
    headers: {
      ...buildHeaders(auth),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(preferences),
  })

  if (!response.ok) {
    throw await toApiError(response, "Unable to save notification preferences.")
  }

  return normalizeNotificationPreferences((await response.json()) as Record<string, unknown>)
}

export function buildNotificationStreamUrl(token: string) {
  const streamUrl = `${apiBaseUrl}/api/notifications/stream?access_token=${encodeURIComponent(token)}`
  console.debug("SSE EventSource connection string", streamUrl)
  return streamUrl
}

export function normalizeEvent(event: EventApiResponse): SchoolEvent {
  const normalizedImages = normalizeEventImages(event.images)
  const legacyImageUrl = normalizeScalarValue(event.imageUrl)
  return {
    id: normalizeScalarValue(event.id),
    organizerId: normalizeScalarValue(event.organizerId),
    title: normalizeScalarValue(event.title),
    description: normalizeScalarValue(event.description),
    category: normalizeScalarValue(event.category) || "General",
    startsAt: normalizeScalarValue(event.startsAtUtc),
    endsAt: normalizeScalarValue(event.endsAtUtc),
    location: normalizeScalarValue(event.location),
    images:
      normalizedImages.length > 0
        ? normalizedImages
        : legacyImageUrl
          ? [{ id: "", url: legacyImageUrl, publicId: "", displayOrder: 0 }]
          : [],
    capacity: normalizeOptionalNumber(event.capacity) ?? 0,
    status: normalizeEventStatus(event.status),
    createdAt: normalizeScalarValue(event.createdAtUtc),
    updatedAt: normalizeScalarValue(event.updatedAtUtc),
    confirmedCount: normalizeOptionalNumber(event.confirmedCount) ?? 0,
    attendedCount: normalizeOptionalNumber(event.attendedCount) ?? 0,
    waitlistCount: normalizeOptionalNumber(event.waitlistCount) ?? 0,
    isCheckInOpen: normalizeOptionalBoolean(event.isCheckInOpen),
  }
}

export function userFromAuth(auth: AuthState): User | null {
  if (!auth.user) {
    return null
  }

  return {
    id: auth.user.id,
    name: auth.user.displayName || auth.user.email,
    email: auth.user.email,
    role: normalizeRole(auth.user.role),
  }
}

export function normalizeAdminUser(entry: AdminUserApiResponse): User {
  return {
    id: normalizeScalarValue(entry.id),
    name: normalizeScalarValue(entry.displayName),
    email: normalizeScalarValue(entry.email),
    role: normalizeRole(entry.role),
    createdAt: normalizeScalarValue(entry.createdAtUtc),
    updatedAt: normalizeScalarValue(entry.updatedAtUtc),
  }
}

function normalizeRegistration(
  entry: Record<string, unknown>,
  source: "student" | "organizer" | "waitlist" | "mutation" = "mutation",
  index = 0,
): Registration {
  const status = source === "waitlist" ? "WAITLISTED" : normalizeRegistrationStatus(entry.status)
  const eventId = normalizeScalarValue(entry.eventId)
  const userId = normalizeScalarValue(entry.userId)
  return {
    id: normalizeScalarValue(entry.id),
    eventId,
    userId,
    eventTitle: normalizeScalarValue(entry.eventTitle) || normalizeScalarValue(entry.title),
    userName:
      normalizeScalarValue(entry.name) ||
      normalizeScalarValue(entry.displayName) ||
      normalizeScalarValue(entry.userName),
    userEmail: normalizeScalarValue(entry.email),
    status,
    registeredAt:
      normalizeScalarValue(entry.registeredAtUtc) ||
      normalizeScalarValue(entry.createdAtUtc) ||
      normalizeScalarValue(entry.confirmedAtUtc),
    waitlistPosition:
      source === "waitlist"
        ? normalizeOptionalNumber(entry.position) ?? normalizeOptionalNumber(entry.waitlistPosition) ?? index + 1
        : normalizeOptionalNumber(entry.waitlistPosition) ?? normalizeOptionalNumber(entry.position),
    startsAt: normalizeScalarValue(entry.startsAtUtc),
    endsAt: normalizeScalarValue(entry.endsAtUtc),
    location: normalizeScalarValue(entry.location),
  }
}

function normalizeRegistrationTicket(entry: RegistrationTicketApiResponse): RegistrationTicket {
  return {
    registrationId: normalizeScalarValue(entry.registrationId),
    eventId: normalizeScalarValue(entry.eventId),
    status: normalizeRegistrationStatus(entry.status),
    isCheckInOpen: normalizeOptionalBoolean(entry.isCheckInOpen),
    payload: normalizeScalarValue(entry.payload) || undefined,
    generatedAt: normalizeScalarValue(entry.generatedAtUtc),
    expiresAt: normalizeScalarValue(entry.expiresAtUtc),
    refreshIntervalSeconds: normalizeOptionalNumber(entry.refreshIntervalSeconds) ?? 30,
    confirmedCount: normalizeOptionalNumber(entry.confirmedCount) ?? 0,
    attendedCount: normalizeOptionalNumber(entry.attendedCount) ?? 0,
    waitlistCount: normalizeOptionalNumber(entry.waitlistCount) ?? 0,
  }
}

function normalizeCheckInResult(entry: CheckInResultApiResponse): CheckInResult {
  const registrationEntry = isObjectRecord(entry.registration) ? entry.registration : {}
  const eventId = normalizeScalarValue(entry.eventId)
  return {
    eventId,
    registration: normalizeRegistration({ ...registrationEntry, eventId }, "organizer"),
    confirmedCount: normalizeOptionalNumber(entry.confirmedCount) ?? 0,
    attendedCount: normalizeOptionalNumber(entry.attendedCount) ?? 0,
    waitlistCount: normalizeOptionalNumber(entry.waitlistCount) ?? 0,
  }
}

function normalizeNotificationMessage(entry: Record<string, unknown>): NotificationMessage {
  return {
    id: normalizeScalarValue(entry.id),
    jobId: normalizeScalarValue(entry.jobId) || undefined,
    type: normalizeScalarValue(entry.type) as NotificationMessage["type"],
    subject: normalizeScalarValue(entry.subject),
    body: normalizeScalarValue(entry.body),
    payload: isObjectRecord(entry.payload) ? entry.payload : {},
    createdAt: normalizeScalarValue(entry.createdAtUtc),
    readAt: normalizeScalarValue(entry.readAtUtc) || undefined,
  }
}

async function buildEventImagePayload(auth: AuthState, images: EventImageInput[]) {
  const filesToUpload = images
    .filter((image) => image.file && !(image.publicId && image.url))
    .map((image) => image.file)
    .filter((file): file is File => Boolean(file))
  const uploadedImages = filesToUpload.length > 0 ? await uploadEventImages(auth, filesToUpload) : []
  let uploadedIndex = 0

  return images.map((image) => {
    if (image.publicId && image.url) {
      return {
        id: image.id,
        publicId: image.publicId.trim(),
        url: image.url.trim(),
      }
    }

    if (image.file) {
      const uploadedImage = uploadedImages[uploadedIndex++]
      return {
        publicId: uploadedImage.publicId,
        url: uploadedImage.url,
      }
    }

    return {
      id: image.id,
      publicId: (image.publicId || "").trim(),
      url: image.url.trim(),
    }
  })
}

function normalizeEventImages(images: unknown): EventImage[] {
  if (!Array.isArray(images)) {
    return []
  }

  return images
    .map((image) => normalizeEventImage(image))
    .filter((image): image is EventImage => image !== null)
    .sort((left, right) => left.displayOrder - right.displayOrder)
}

function normalizeEventImage(image: unknown): EventImage | null {
  if (!isObjectRecord(image)) {
    return null
  }

  return {
    id: normalizeScalarValue(image.id),
    url: normalizeScalarValue(image.url),
    publicId: normalizeScalarValue(image.publicId),
    displayOrder: normalizeOptionalNumber(image.displayOrder) ?? 0,
  }
}

function normalizeUploadedEventImage(entry: Record<string, unknown>) {
  const publicId = normalizeScalarValue(entry.publicId)
  const url = normalizeScalarValue(entry.url)
  if (!publicId || !url) {
    throw new ApiError(500, "The event image upload response was invalid.")
  }

  return { publicId, url }
}

function toEventInput(event: SchoolEvent, status: EventStatus): EventInput {
  return {
    title: event.title,
    description: event.description,
    category: event.category,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    location: event.location,
    capacity: event.capacity,
    status,
    images: event.images.map((image) => ({
      id: image.id,
      url: image.url,
      publicId: image.publicId,
    })),
  }
}

function normalizeNotificationPreferences(entry: Record<string, unknown>): NotificationPreferences {
  return {
    emailEnabled: Boolean(entry.emailEnabled),
    pushEnabled: Boolean(entry.pushEnabled),
    roleChangeNotifications: Boolean(entry.roleChangeNotifications),
    reminderHoursBefore: Array.isArray(entry.reminderHoursBefore)
      ? entry.reminderHoursBefore.map(Number).filter(Number.isFinite)
      : [24, 2],
    organizerStatsFrequency:
      normalizeScalarValue(entry.organizerStatsFrequency) as NotificationPreferences["organizerStatsFrequency"],
    lastStatsSentAtUtc: normalizeScalarValue(entry.lastStatsSentAtUtc),
  }
}

function applyRoleVisibility(events: SchoolEvent[], auth: AuthState) {
  if (!auth.user || auth.user.role === "Student") {
    return events.filter((event) => event.status === "PUBLISHED")
  }

  return events
}

function normalizeEventStatus(status: unknown): EventStatus {
  if (status === 1 || status === "1" || status === "Draft" || status === "DRAFT") return "DRAFT"
  if (status === 2 || status === "2" || status === "Published" || status === "PUBLISHED") return "PUBLISHED"
  if (status === 3 || status === "3" || status === "Cancelled" || status === "CANCELLED") return "CANCELLED"
  return "DRAFT"
}

function normalizeRegistrationStatus(status: unknown): RegistrationStatus {
  if (status === 1 || status === "1" || status === "Confirmed" || status === "CONFIRMED") return "CONFIRMED"
  if (status === 2 || status === "2" || status === "Waitlisted" || status === "WAITLISTED") return "WAITLISTED"
  if (status === 4 || status === "4" || status === "Attended" || status === "ATTENDED") return "ATTENDED"
  return "CANCELLED"
}

function normalizeRole(role: unknown): User["role"] {
  if (role === 3 || role === "3" || role === "SuperAdmin" || role === "SUPERADMIN") return "superadmin"
  if (role === 2 || role === "2" || role === "Organizer" || role === "ORGANIZER") return "organizer"
  return "student"
}

function statusToNumber(status: EventStatus) {
  if (status === "PUBLISHED") return 2
  if (status === "CANCELLED") return 3
  return 1
}

function roleToNumber(role: User["role"]) {
  if (role === "organizer") return 2
  if (role === "superadmin") return 3
  return 1
}

function buildHeaders(auth: AuthState) {
  const headers: Record<string, string> = {}
  if (auth.token) {
    headers.Authorization = `Bearer ${auth.token}`
  }
  return headers
}

async function toApiError(response: Response, fallback: string) {
  const problem = await response.json().catch(() => null)
  return new ApiError(response.status, typeof problem?.detail === "string" ? problem.detail : fallback)
}

function normalizeOptionalNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function normalizeOptionalBoolean(value: unknown) {
  if (typeof value === "boolean") return value
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase()
    return normalized === "true" || normalized === "1"
  }

  if (typeof value === "number") {
    return value !== 0
  }

  return false
}

function normalizeScalarValue(value: unknown) {
  if (Array.isArray(value)) {
    const firstString = value.find((item): item is string => typeof item === "string" && item.length > 0)
    return firstString ?? ""
  }
  return typeof value === "string" ? value : ""
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
