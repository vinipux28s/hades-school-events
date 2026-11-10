"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import QRCode from "react-qr-code"
import { ArrowLeft, CalendarClock, Loader2, MapPin, ShieldCheck, TicketX } from "lucide-react"
import { ApiError, useStore } from "@/lib/store"
import type { Registration, SchoolEvent } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { EventStatusBadge, RegistrationStatusBadge } from "@/components/status-badge"
import { formatDateRange } from "@/lib/format"
import { isUrl } from "@/lib/url"

export function StudentTicketPage() {
  const { currentUser, fetchRegistrationTicket, navigate, route, state } = useStore()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [payload, setPayload] = useState<string | null>(null)
  const [expiresAt, setExpiresAt] = useState("")
  const [remainingSeconds, setRemainingSeconds] = useState(0)
  const [isRotating, setIsRotating] = useState(false)
  const [isCheckInOpen, setIsCheckInOpen] = useState(false)
  const payloadRef = useRef<string | null>(null)
  payloadRef.current = payload
  const registrationId = useMemo(() => {
    const [, search = ""] = route.split("?")
    return new URLSearchParams(search).get("id") ?? ""
  }, [route])
  const registration = useMemo(
    () => state.registrations.find((entry) => entry.id === registrationId && entry.userId === currentUser?.id) ?? null,
    [currentUser?.id, registrationId, state.registrations],
  )
  const event = useMemo(() => {
    if (!registration) return null
    return state.events.find((entry) => entry.id === registration.eventId) ?? buildFallbackEvent(registration)
  }, [registration, state.events])

  useEffect(() => {
    if (!currentUser || !registrationId) {
      setLoading(false)
      return
    }

    if (registration?.status === "ATTENDED") {
      setLoading(false)
      setPayload(null)
      setError("")
      return
    }

    let cancelled = false
    let refreshTimer: number | null = null
    let countdownInterval: number | null = null
    let rotationInFlight = false

    const clearRefreshTimer = () => {
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer)
        refreshTimer = null
      }
    }

    const clearCountdownInterval = () => {
      if (countdownInterval !== null) {
        window.clearInterval(countdownInterval)
        countdownInterval = null
      }
    }

    const scheduleNextRefresh = (expiresAtIso: string, delayOverrideMs?: number) => {
      clearRefreshTimer()
      const delayMs = delayOverrideMs ?? new Date(expiresAtIso).getTime() - Date.now() + 100
      refreshTimer = window.setTimeout(() => {
        void loadTicket(true)
      }, Math.max(100, delayMs))
    }

    const startCountdown = (expiresAtIso: string) => {
      clearCountdownInterval()

      const tick = () => {
        if (cancelled) return

        const remainingMs = new Date(expiresAtIso).getTime() - Date.now()
        const remaining = Math.max(0, Math.ceil(remainingMs / 1000))
        setRemainingSeconds(remaining)

        if (remainingMs <= 0 && !rotationInFlight) {
          clearRefreshTimer()
          setIsRotating(true)
          void loadTicket(true)
        }
      }

      tick()
      countdownInterval = window.setInterval(tick, 250)
    }

    const loadTicket = async (isRotation = false) => {
      if (isRotation && rotationInFlight) {
        return
      }

      if (isRotation) {
        rotationInFlight = true
      }

      try {
        if (isRotation) {
          setIsRotating(true)
        }

        const previousPayload = payloadRef.current
        const ticket = await fetchRegistrationTicket(registrationId)
        if (cancelled) return

        const nextPayload = ticket.status === "CONFIRMED" ? ticket.payload ?? null : null

        setIsCheckInOpen(ticket.isCheckInOpen)
        setExpiresAt(ticket.expiresAt)
        setPayload(nextPayload)
        setError("")

        if (ticket.status === "CONFIRMED" && ticket.expiresAt && nextPayload) {
          if (isRotation && nextPayload === previousPayload) {
            scheduleNextRefresh(ticket.expiresAt, 400)
            return
          }

          payloadRef.current = nextPayload
          setIsRotating(false)
          scheduleNextRefresh(ticket.expiresAt)
          startCountdown(ticket.expiresAt)
          return
        }

        clearRefreshTimer()
        clearCountdownInterval()
        setRemainingSeconds(0)
        setIsRotating(false)
      } catch (err) {
        if (cancelled) return
        setPayload(null)
        clearRefreshTimer()
        clearCountdownInterval()
        setRemainingSeconds(0)
        setIsRotating(false)
        setError(err instanceof ApiError ? `${err.status} - ${err.message}` : "Could not load this ticket.")
      } finally {
        rotationInFlight = false
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    setLoading(true)
    void loadTicket()

    return () => {
      cancelled = true
      clearRefreshTimer()
      clearCountdownInterval()
      setIsRotating(false)
    }
  }, [currentUser, fetchRegistrationTicket, registration?.status, registrationId])

  useEffect(() => {
    setIsCheckInOpen(event?.isCheckInOpen ?? false)
  }, [event?.isCheckInOpen])

  useEffect(() => {
    if (!currentUser || !registrationId || registration?.status !== "CONFIRMED" || !event?.isCheckInOpen || payload) {
      return
    }

    let cancelled = false

    void fetchRegistrationTicket(registrationId)
      .then((ticket) => {
        if (cancelled) return
        setIsCheckInOpen(ticket.isCheckInOpen)
        setExpiresAt(ticket.expiresAt)
        setPayload(ticket.status === "CONFIRMED" ? ticket.payload ?? null : null)
        setError("")
      })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof ApiError ? `${err.status} - ${err.message}` : "Could not load this ticket.")
      })

    return () => {
      cancelled = true
    }
  }, [currentUser, event?.isCheckInOpen, fetchRegistrationTicket, payload, registration?.status, registrationId])

  if (!currentUser) return null

  if (!registration || !event) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TicketX />
          </EmptyMedia>
          <EmptyTitle>Ticket not found</EmptyTitle>
          <EmptyDescription>This ticket may have been removed or you no longer have access to it.</EmptyDescription>
        </EmptyHeader>
        <Button variant="outline" onClick={() => navigate("/dashboard/registrations")}>
          Back to registrations
        </Button>
      </Empty>
    )
  }

  const status = registration.status
  const hasLiveTicket = status === "CONFIRMED" && payload
  const isAttended = status === "ATTENDED"
  const isUnavailable = status === "WAITLISTED" || status === "CANCELLED"

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button variant="outline" onClick={() => navigate("/dashboard/registrations")}>
          <ArrowLeft data-icon="inline-start" />
          Back to registrations
        </Button>
      </div>

      <Card className="overflow-hidden rounded-2xl border pt-0">
        <CardHeader className="gap-3 border-b bg-card/70 px-5 py-5">
          <div className="flex flex-wrap items-center gap-2">
            <RegistrationStatusBadge status={registration.status} />
            {event.status === "CANCELLED" && <EventStatusBadge status="CANCELLED" />}
            <span className="font-mono text-xs uppercase tracking-wide text-muted-foreground">{event.category}</span>
          </div>
          <div>
            <h2 className="text-xl font-semibold tracking-tight">{event.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{event.description || "Your secure attendance ticket refreshes automatically while this page is open."}</p>
          </div>
          <div className="flex flex-col gap-2 text-sm">
            <span className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
              <CalendarClock className="size-3.5" />
              {formatDateRange(event.startsAt, event.endsAt)}
            </span>
            <span className="flex flex-wrap items-center gap-2 text-muted-foreground">
              <MapPin className="size-3.5" />
              {isUrl(event.location) ? "Online event" : event.location || "Location TBD"}
            </span>
          </div>
        </CardHeader>

        <CardContent className="grid gap-6 px-5 py-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex flex-col gap-4">
            {isAttended ? (
              <div className="rounded-2xl border border-cyan-500/35 bg-cyan-500/10 px-5 py-5">
                <div className="flex items-center gap-2 text-cyan-100">
                  <ShieldCheck className="size-5" />
                  <p className="text-lg font-semibold">Checked In - Enjoy the Event!</p>
                </div>
                <p className="mt-2 text-sm text-cyan-50/85">
                  This ticket has already been accepted by the organizer scanner and cannot be reused.
                </p>
              </div>
            ) : isUnavailable ? (
              <div className="rounded-2xl border border-border/70 bg-muted/30 px-5 py-5">
                <p className="text-lg font-semibold">This registration does not have an active ticket.</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Only confirmed registrations can present a live attendance QR code. Waitlisted or cancelled registrations remain unavailable here.
                </p>
              </div>
            ) : loading && !payload ? (
              <div className="flex min-h-72 flex-col items-center justify-center gap-3 rounded-2xl border border-border/70 bg-muted/20">
                <Loader2 className="size-6 animate-spin text-cyan-300" />
                <p className="text-sm text-muted-foreground">Generating your secure ticket...</p>
              </div>
            ) : hasLiveTicket ? (
              <div className="flex flex-col items-center gap-4 rounded-2xl border border-border/70 bg-white px-6 py-6 text-center text-slate-900 shadow-sm">
                <div className="relative flex min-h-[16rem] w-full max-w-[16rem] items-center justify-center">
                  <QRCode key={payload} value={payload} size={240} className="h-auto w-full max-w-[16rem]" />
                  {isRotating ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-white/85 backdrop-blur-sm">
                      <Loader2 className="size-5 animate-spin text-slate-700" />
                      <p className="text-xs font-medium text-slate-700">Rotating QR code...</p>
                    </div>
                  ) : null}
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold">Present this code to the organizer scanner</p>
                  <p className="text-xs text-slate-600">
                    It refreshes automatically every 30 seconds to block reused screenshots.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-destructive/30 bg-destructive/10 px-5 py-5">
                <p className="text-lg font-semibold text-destructive">Ticket unavailable</p>
                <p className="mt-2 text-sm text-destructive/90">
                  {error || "The server could not issue a live ticket for this registration right now."}
                </p>
              </div>
            )}

            {error && hasLiveTicket ? (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                {error}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border bg-card/60 p-4">
            <p className="text-sm font-semibold">Ticket status</p>
            <div className="rounded-xl border bg-background/70 px-4 py-3">
              <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">Organizer gate</p>
              <p className="mt-1 text-sm font-medium">{isCheckInOpen ? "Check-in is open" : "Waiting for organizer to open check-in"}</p>
            </div>
            <div className="rounded-xl border bg-background/70 px-4 py-3">
              <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">QR refresh</p>
              <p className="mt-1 text-sm font-medium">
                {hasLiveTicket
                  ? isRotating
                    ? "Fetching the next QR code..."
                    : `${remainingSeconds}s until the next rotation`
                  : "No live QR payload"}
              </p>
            </div>
            <div className="rounded-xl border bg-background/70 px-4 py-3">
              <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">Registration state</p>
              <p className="mt-1 text-sm font-medium">{registration.status}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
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
