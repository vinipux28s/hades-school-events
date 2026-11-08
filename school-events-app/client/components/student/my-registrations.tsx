"use client"

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { AlertTriangle, CalendarClock, ChevronRight, History, MapPin, Ticket } from "lucide-react"
import { ApiError, useStore, waitlistPosition } from "@/lib/store"
import type { DBState, NotificationMessage, Registration, SchoolEvent } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { EventStatusBadge, RegistrationStatusBadge } from "@/components/status-badge"
import { formatDateRange, formatDateTime, formatTimeAgo } from "@/lib/format"
import { isUrl } from "@/lib/url"
import { ConfirmDialog } from "@/components/confirm-dialog"

type RegistrationOutcome = "active" | "attended" | "registration_cancelled" | "event_cancelled" | "event_unavailable"

type RegistrationRow = {
  canOpenEvent: boolean
  reg: Registration
  event: SchoolEvent
  latestNotice?: NotificationMessage
  outcome: RegistrationOutcome
  position: number | null
  summary: string
  detail: string
}

export function MyRegistrations() {
  const { state, currentUser, cancelRegistration, navigate } = useStore()
  const [actionId, setActionId] = useState("")
  const [cancellingRegistration, setCancellingRegistration] = useState<{ id: string; title: string } | null>(null)

  const rows = useMemo(() => {
    if (!currentUser) return []

    return state.registrations
      .filter((registration) => registration.userId === currentUser.id)
      .map((registration) => buildRegistrationRow(state.events, state.notifications, state, registration))
  }, [currentUser, state])

  const activeRows = useMemo(
    () =>
      rows
        .filter((row) => row.outcome === "active")
        .sort((left, right) => compareAscending(left.event.startsAt || left.reg.registeredAt, right.event.startsAt || right.reg.registeredAt)),
    [rows],
  )

  const historyRows = useMemo(
    () =>
      rows
        .filter((row) => row.outcome !== "active")
        .sort((left, right) =>
          compareDescending(
            left.latestNotice?.createdAt || left.reg.registeredAt || left.event.updatedAt,
            right.latestNotice?.createdAt || right.reg.registeredAt || right.event.updatedAt,
          ),
        ),
    [rows],
  )

  if (!currentUser) return null

  const onCancel = async (id: string) => {
    setActionId(id)
    try {
      await cancelRegistration(id)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not cancel.")
    } finally {
      setActionId("")
      setCancellingRegistration(null)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold tracking-tight">My registrations</h2>
        <p className="text-sm text-muted-foreground">
          Track active seats, waitlist positions, cancellations, and unavailable events from one place.
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground">Active</h3>
            <p className="text-sm text-muted-foreground">Registrations you can still act on right now.</p>
          </div>
          <Badge variant="outline" className="font-mono">
            {activeRows.length}
          </Badge>
        </div>

        {activeRows.length === 0 ? (
          <Empty className="rounded-2xl border bg-card/70 py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Ticket />
              </EmptyMedia>
              <EmptyTitle>No active registrations</EmptyTitle>
              <EmptyDescription>Register for an event to see upcoming seats and waitlist spots here.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="flex flex-col gap-3">
            {activeRows.map((row) => (
              <Card key={row.reg.id} className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
                <CardContent className="flex flex-col gap-4 px-4 py-4 sm:px-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="break-words text-base font-semibold leading-tight">{row.event.title}</h3>
                        <RegistrationStatusBadge status={row.reg.status} />
                        {row.position && (
                          <Badge variant="outline" className="font-mono text-[0.7rem]">
                            Position #{row.position}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-2 text-sm text-muted-foreground">{row.summary}</p>
                      <div className="mt-3 flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-2">
                        <span className="flex items-center gap-1.5 font-mono whitespace-normal break-words">
                          <CalendarClock className="size-3.5 shrink-0" />
                          {row.event.startsAt && row.event.endsAt ? formatDateRange(row.event.startsAt, row.event.endsAt) : "Time TBA"}
                        </span>
                        <span className="flex items-center gap-1.5 whitespace-normal break-words">
                          <MapPin className="size-3.5 shrink-0" />
                          {isUrl(row.event.location) ? "Online event" : row.event.location || "Location TBD"}
                        </span>
                        <span className="font-mono">Registered {formatTimeAgo(row.reg.registeredAt)}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 self-end sm:self-start">
                      {row.reg.status === "CONFIRMED" ? (
                        <Button variant="outline" size="sm" onClick={() => navigate(`/dashboard/registrations/ticket?id=${row.reg.id}`)}>
                          View ticket
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => navigate(`/dashboard/browse/event?id=${row.event.id}`)}
                          disabled={!row.canOpenEvent}
                        >
                          View event
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCancellingRegistration({ id: row.reg.id, title: row.event.title })}
                        disabled={actionId === row.reg.id}
                      >
                        {actionId === row.reg.id ? "Cancelling..." : "Cancel registration"}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground">History</h3>
            <p className="text-sm text-muted-foreground">Past outcomes, cancellations, and unavailable events.</p>
          </div>
          <Badge variant="outline" className="font-mono">
            {historyRows.length}
          </Badge>
        </div>

        {historyRows.length === 0 ? (
          <Empty className="rounded-2xl border bg-card/70 py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <History />
              </EmptyMedia>
              <EmptyTitle>No history yet</EmptyTitle>
              <EmptyDescription>Completed or cancelled registrations will appear here with their latest status.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="flex flex-col gap-3">
            {historyRows.map((row) => (
              <Card key={row.reg.id} className="overflow-hidden rounded-2xl border border-border/70 bg-card/90 shadow-sm">
                <CardContent className="flex flex-col gap-4 px-4 py-4 sm:px-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="break-words text-base font-semibold leading-tight">{row.event.title}</h3>
                        {row.outcome === "event_cancelled" ? (
                          <EventStatusBadge status="CANCELLED" />
                        ) : row.outcome === "attended" ? (
                          <RegistrationStatusBadge status="ATTENDED" />
                        ) : (
                          <RegistrationStatusBadge status="CANCELLED" />
                        )}
                        {row.reg.status === "WAITLISTED" && row.outcome !== "registration_cancelled" ? (
                          <Badge variant="outline" className="font-mono text-[0.7rem]">
                            Formerly waitlisted
                          </Badge>
                        ) : null}
                      </div>
                      <p className="mt-2 text-sm text-foreground">{row.summary}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{row.detail}</p>
                      <div className="mt-3 flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-2">
                        <span className="flex items-center gap-1.5 font-mono whitespace-normal break-words">
                          <CalendarClock className="size-3.5 shrink-0" />
                          {row.event.startsAt && row.event.endsAt ? formatDateRange(row.event.startsAt, row.event.endsAt) : "Time TBA"}
                        </span>
                        <span className="flex items-center gap-1.5 whitespace-normal break-words">
                          <MapPin className="size-3.5 shrink-0" />
                          {isUrl(row.event.location) ? "Online event" : row.event.location || "Location TBD"}
                        </span>
                        <span className="font-mono">Registered {formatDateTime(row.reg.registeredAt)}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 self-start">
                      <Badge variant="secondary" className="font-mono text-[0.7rem]">
                        {row.latestNotice ? formatTimeAgo(row.latestNotice.createdAt) : "history"}
                      </Badge>
                      {row.canOpenEvent ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => navigate(`/dashboard/browse/event?id=${row.event.id}`)}
                        >
                          <ChevronRight className="size-4" />
                          <span className="sr-only">View event</span>
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {row.latestNotice && (
                    <div className="rounded-xl border bg-muted/30 px-3 py-3 text-sm">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0">
                          <p className="font-medium">{row.latestNotice.subject}</p>
                          <p className="text-muted-foreground">{row.latestNotice.body}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {cancellingRegistration && (
        <ConfirmDialog
          open={Boolean(cancellingRegistration)}
          onOpenChange={(open) => !open && setCancellingRegistration(null)}
          title={`Cancel registration for "${cancellingRegistration.title}"?`}
          description="You will lose your current confirmed seat or waitlist position."
          confirmLabel={actionId === cancellingRegistration.id ? "Cancelling..." : "Cancel registration"}
          destructive
          onConfirm={() => void onCancel(cancellingRegistration.id)}
        />
      )}
    </div>
  )
}

function buildRegistrationRow(
  events: SchoolEvent[],
  notifications: NotificationMessage[],
  state: DBState,
  registration: Registration,
): RegistrationRow {
  const liveEvent = events.find((event) => event.id === registration.eventId) ?? null
  const event = liveEvent ?? buildFallbackEvent(registration)
  const position = registration.status === "WAITLISTED" ? waitlistPosition(state, registration) : null
  const notices = notifications
    .filter((notification) => {
      const bookingId = getNotificationBookingId(notification)
      const eventId = getNotificationEventId(notification)
      return bookingId === registration.id || eventId === registration.eventId
    })
    .sort((left, right) => compareDescending(left.createdAt, right.createdAt))
  const latestNotice = notices[0]
  const eventCancelledNotice = notices.find((notification) => notification.type === "EventCancelled")
  const registrationCancelledNotice = notices.find((notification) => notification.type === "RegistrationCancelled")
  const eventCancelled = liveEvent?.status === "CANCELLED" || Boolean(eventCancelledNotice)
  const eventUnavailable = !liveEvent && registration.status !== "CANCELLED" && !eventCancelled

  if (registration.status === "ATTENDED") {
    return {
      canOpenEvent: Boolean(liveEvent),
      reg: registration,
      event,
      latestNotice,
      outcome: "attended",
      position,
      summary: "You already checked in for this event.",
      detail: "Your QR ticket has been consumed and now shows a checked-in confirmation instead of a live code.",
    }
  }

  if (eventCancelled) {
    return {
      canOpenEvent: Boolean(liveEvent),
      reg: registration,
      event,
      latestNotice,
      outcome: "event_cancelled",
      position,
      summary: "This event was cancelled by the organizer.",
      detail: "Your registration is no longer active because the event itself is no longer running.",
    }
  }

  if (registration.status === "CANCELLED" || registrationCancelledNotice) {
    return {
      canOpenEvent: Boolean(liveEvent),
      reg: registration,
      event,
      latestNotice,
      outcome: "registration_cancelled",
      position,
      summary: "You cancelled this registration.",
      detail: "The seat or waitlist position was released and is now only part of your history.",
    }
  }

  if (eventUnavailable) {
    return {
      canOpenEvent: false,
      reg: registration,
      event,
      latestNotice,
      outcome: "event_unavailable",
      position,
      summary: "This event is no longer visible in the active student catalog.",
      detail: "It may have been cancelled, removed, or otherwise closed after you registered.",
    }
  }

  return {
    canOpenEvent: true,
    reg: registration,
    event,
    latestNotice,
    outcome: "active",
    position,
    summary:
      registration.status === "WAITLISTED"
        ? `You are still on the waitlist${position ? ` at position #${position}` : ""}.`
        : "Your seat is currently confirmed.",
    detail:
      registration.status === "WAITLISTED"
        ? "If a confirmed attendee leaves, the queue will promote the next student automatically."
        : "You can still open the event page or cancel this registration if your plans change.",
  }
}

function buildFallbackEvent(registration: Registration): SchoolEvent {
  return {
    id: registration.eventId,
    organizerId: "",
    title: registration.eventTitle ?? "Registered event",
    description: "",
    category: "General",
    startsAt: registration.startsAt ?? "",
    endsAt: registration.endsAt ?? "",
    location: registration.location ?? "",
    images: [],
    capacity: 0,
    status: "PUBLISHED",
    createdAt: "",
    updatedAt: "",
    confirmedCount: 0,
    attendedCount: 0,
    waitlistCount: 0,
    isCheckInOpen: false,
  }
}

function getNotificationEventId(notification: NotificationMessage) {
  const direct = notification.payload.eventId
  if (typeof direct === "string" && direct.length > 0) {
    return direct
  }

  const nested = notification.payload.data
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    const nestedEventId = (nested as Record<string, unknown>).eventId
    if (typeof nestedEventId === "string" && nestedEventId.length > 0) {
      return nestedEventId
    }
  }

  return ""
}

function getNotificationBookingId(notification: NotificationMessage) {
  const direct = notification.payload.bookingId
  if (typeof direct === "string" && direct.length > 0) {
    return direct
  }

  const nested = notification.payload.data
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    const nestedBookingId = (nested as Record<string, unknown>).bookingId
    if (typeof nestedBookingId === "string" && nestedBookingId.length > 0) {
      return nestedBookingId
    }
  }

  return ""
}

function compareAscending(left: string, right: string) {
  return new Date(left || 0).getTime() - new Date(right || 0).getTime()
}

function compareDescending(left: string, right: string) {
  return new Date(right || 0).getTime() - new Date(left || 0).getTime()
}
