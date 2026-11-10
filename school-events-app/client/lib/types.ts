export type Role = "student" | "organizer" | "superadmin"

export type IdentityProvider = "Local" | "Google" | "GitHub"

export type AuthUser = {
  id: string
  email: string
  displayName: string
  role: string
  linkedProviders: IdentityProvider[]
}

export type AuthResponse = {
  accessToken: string
  refreshToken: string
  expiresAtUtc: string
  user: AuthUser
}

export type AuthState = {
  token: string
  refreshToken: string
  expiresAtUtc: string
  user: AuthUser | null
}

export interface User {
  id: string
  name: string
  email: string
  role: Role
  passwordHash?: string
  createdAt?: string
  updatedAt?: string
}

export type EventStatus = "DRAFT" | "PUBLISHED" | "CANCELLED"

export interface EventImage {
  id: string
  url: string
  publicId: string
  displayOrder: number
}

export interface SchoolEvent {
  id: string
  organizerId: string
  title: string
  description: string
  category: string
  startsAt: string
  endsAt: string
  location: string
  images: EventImage[]
  capacity: number
  status: EventStatus
  createdAt: string
  updatedAt: string
  confirmedCount: number
  attendedCount: number
  waitlistCount: number
  isCheckInOpen: boolean
}

export type RegistrationStatus = "CONFIRMED" | "WAITLISTED" | "CANCELLED" | "ATTENDED"

export interface Registration {
  id: string
  eventId: string
  userId: string
  eventTitle?: string
  userName?: string
  userEmail?: string
  status: RegistrationStatus
  registeredAt: string
  waitlistPosition?: number | null
  startsAt?: string
  endsAt?: string
  location?: string
}

export interface RegistrationTicket {
  registrationId: string
  eventId: string
  status: RegistrationStatus
  isCheckInOpen: boolean
  payload?: string
  generatedAt: string
  expiresAt: string
  refreshIntervalSeconds: number
  confirmedCount: number
  attendedCount: number
  waitlistCount: number
}

export interface CheckInResult {
  eventId: string
  registration: Registration
  confirmedCount: number
  attendedCount: number
  waitlistCount: number
}

export type JobType =
  | "RegistrationConfirmed"
  | "RegistrationWaitlisted"
  | "RegistrationCancelled"
  | "WaitlistPromoted"
  | "EventPublished"
  | "EventUpdated"
  | "EventCancelled"
  | "OrganizerRegistrationAlert"

export type JobStatus = "pending" | "processing" | "sent" | "failed"

export interface NotificationJob {
  id: string
  type: JobType
  eventId: string
  userId: string
  registrationId?: string
  status: JobStatus
  attempts: number
  maxAttempts: number
  idempotencyKey: string
  createdAt: string
  updatedAt: string
  lastError?: string
}

export interface NotificationLogEntry {
  id: string
  jobId: string
  type: JobType
  recipientEmail: string
  recipientName: string
  channel: "console"
  subject: string
  body: string
  idempotencyKey: string
  createdAt: string
}

export type NotificationType =
  | "RegistrationConfirmed"
  | "RegistrationWaitlisted"
  | "RegistrationCancelled"
  | "WaitlistPromoted"
  | "EventPublished"
  | "EventUpdated"
  | "EventCancelled"
  | "EventReminder"
  | "OrganizerMilestone"
  | "OrganizerStatsDigest"
  | "OrganizerRegistrationAlert"
  | "UserRoleDemoted"
  | "UserRoleUpdated"
  | "UserRegistered"
  | "RegistrationAttended"
  | "RegistrationDemotedToWaitlist"
  | "CheckInOpened"
  | "WaitlistPositionChanged"

export type OrganizerStatsFrequency = "Instant" | "Batch10" | "Batch100" | "Hourly2" | "Disabled"

export interface NotificationMessage {
  id: string
  jobId?: string
  type: NotificationType
  subject: string
  body: string
  payload: Record<string, unknown>
  createdAt: string
  readAt?: string
}

export interface NotificationPreferences {
  emailEnabled: boolean
  pushEnabled: boolean
  roleChangeNotifications: boolean
  reminderHoursBefore: number[]
  organizerStatsFrequency: OrganizerStatsFrequency
  lastStatsSentAtUtc: string
}

export type NotificationConnectionState = "idle" | "connected" | "reconnecting" | "offline"

export interface DBState {
  users: User[]
  events: SchoolEvent[]
  registrations: Registration[]
  jobs: NotificationJob[]
  log: NotificationLogEntry[]
  notifications: NotificationMessage[]
  seeded: boolean
}

export type EventFilters = {
  name: string
  category: string
  startDate: string
  endDate: string
}

export type EventInput = {
  title: string
  description: string
  category: string
  startsAt: string
  endsAt: string
  location: string
  capacity: number
  status?: EventStatus
  images: EventImageInput[]
}

export type EventImageInput = {
  id?: string
  url: string
  publicId?: string
  file?: File | null
}

export type EventApiResponse = {
  id: unknown
  organizerId: unknown
  title: unknown
  description: unknown
  category?: unknown
  startsAtUtc: unknown
  endsAtUtc: unknown
  location: unknown
  images?: unknown
  imageUrl?: unknown
  capacity: unknown
  status: unknown
  createdAtUtc: unknown
  updatedAtUtc: unknown
  confirmedCount?: unknown
  attendedCount?: unknown
  waitlistCount?: unknown
  isCheckInOpen?: unknown
}

export type RegistrationTicketApiResponse = {
  registrationId?: unknown
  eventId?: unknown
  status?: unknown
  isCheckInOpen?: unknown
  payload?: unknown
  generatedAtUtc?: unknown
  expiresAtUtc?: unknown
  refreshIntervalSeconds?: unknown
  confirmedCount?: unknown
  attendedCount?: unknown
  waitlistCount?: unknown
}

export type CheckInResultApiResponse = {
  eventId?: unknown
  registration?: unknown
  confirmedCount?: unknown
  attendedCount?: unknown
  waitlistCount?: unknown
}

export type AdminUserApiResponse = {
  id: unknown
  email: unknown
  displayName: unknown
  role: unknown
  createdAtUtc: unknown
  updatedAtUtc: unknown
}
