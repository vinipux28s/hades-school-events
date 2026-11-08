"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { CalendarClock, CalendarOff, ChevronRight, MapPin, Search, Users } from "lucide-react"
import {
  ApiError,
  activeRegistration,
  occupiedCount,
  useStore,
  waitlistCount,
  waitlistPosition,
} from "@/lib/store"
import type { SchoolEvent } from "@/lib/types"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { EventImage } from "@/components/events/event-image"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { EventStatusBadge, RegistrationStatusBadge } from "@/components/status-badge"
import { formatDateRange } from "@/lib/format"
import { StudentEventDetail } from "@/components/student/student-event-detail"
import { isUrl } from "@/lib/url"
import { cn } from "@/lib/utils"
import { ConfirmDialog } from "@/components/confirm-dialog"

export function StudentCatalog() {
  const {
    state,
    currentUser,
    registerForEvent,
    cancelRegistration,
    filters,
    setFilters,
    refreshEvents,
    navigate,
    pendingPublishedEvents,
    revealPendingPublishedEvents,
    route,
  } = useStore()
  const [actionId, setActionId] = useState("")
  const [selectedEventId, setSelectedEventId] = useState("")
  const [isPreviewOpen, setIsPreviewOpen] = useState(true)
  const [isWideLayout, setIsWideLayout] = useState(false)
  const [showNewEventsBanner, setShowNewEventsBanner] = useState(false)
  const [registeringEvent, setRegisteringEvent] = useState<SchoolEvent | null>(null)
  const [cancellingRegistration, setCancellingRegistration] = useState<{ id: string; title: string } | null>(null)
  const [retainedCancelledEventIds, setRetainedCancelledEventIds] = useState<string[]>([])
  const visibleEventIdsRef = useRef<Set<string>>(new Set())
  const routeEventId = useMemo(() => getRouteEventId(route), [route])

  const events = useMemo(() => {
    const retainedCancelledIds = new Set(retainedCancelledEventIds)
    const published = state.events.filter((e) => e.status === "PUBLISHED" || retainedCancelledIds.has(e.id))
    const q = filters.name.trim().toLowerCase()
    const filtered = q
      ? published.filter(
          (e) =>
            e.title.toLowerCase().includes(q) ||
            e.description.toLowerCase().includes(q) ||
            e.category.toLowerCase().includes(q),
        )
      : published
    return filtered.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  }, [filters.name, retainedCancelledEventIds, state.events])
  const selectedEvent = events.find((event) => event.id === selectedEventId) ?? events[0] ?? null
  const showPreviewPane = Boolean(selectedEvent) && isPreviewOpen && isWideLayout
  const selectedRegistration =
    selectedEvent && currentUser ? activeRegistration(state, selectedEvent.id, currentUser.id) : undefined
  const selectedWaitlistPosition = selectedRegistration ? waitlistPosition(state, selectedRegistration) : null

  useEffect(() => {
    if (routeEventId) {
      setSelectedEventId(routeEventId)
      setIsPreviewOpen(true)
    }
  }, [routeEventId])

  useEffect(() => {
    const syncLayout = () => setIsWideLayout(window.innerWidth >= 1280)
    syncLayout()
    window.addEventListener("resize", syncLayout)
    return () => window.removeEventListener("resize", syncLayout)
  }, [])

  useEffect(() => {
    if (!selectedEvent) return
    setSelectedEventId(selectedEvent.id)
  }, [selectedEvent])

  useEffect(() => {
    const newlyCancelledIds = Array.from(visibleEventIdsRef.current).filter((eventId) => {
      const liveEvent = state.events.find((entry) => entry.id === eventId)
      return liveEvent?.status === "CANCELLED"
    })

    if (newlyCancelledIds.length === 0) {
      return
    }

    setRetainedCancelledEventIds((current) => Array.from(new Set([...current, ...newlyCancelledIds])))
  }, [state.events])

  useEffect(() => {
    visibleEventIdsRef.current = new Set(events.map((event) => event.id))
  }, [events])

  useEffect(() => {
    setShowNewEventsBanner(pendingPublishedEvents.length > 0)
  }, [pendingPublishedEvents.length])

  useEffect(() => {
    if (!registeringEvent) {
      return
    }

    const liveEvent = state.events.find((entry) => entry.id === registeringEvent.id)
    if (liveEvent?.status === "CANCELLED") {
      setRegisteringEvent(null)
    }
  }, [registeringEvent, state.events])

  const onRegister = async (event: SchoolEvent) => {
    if (event.status === "CANCELLED") {
      toast.error(`"${event.title}" was cancelled.`)
      setRegisteringEvent(null)
      return
    }

    if (!currentUser) {
      toast.info("Sign in to reserve a seat.")
      navigate("/login")
      return
    }
    setActionId(event.id)
    try {
      const reg = await registerForEvent(event.id)
      if (reg.status === "CONFIRMED") toast.success(`You're confirmed for "${event.title}".`)
      else toast.warning(`"${event.title}" is full - you've been added to the waitlist.`)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not register.")
    } finally {
      setActionId("")
      setRegisteringEvent(null)
    }
  }

  const openEvent = (eventId: string) => {
    setSelectedEventId(eventId)
    if (!isWideLayout) {
      navigate(`/dashboard/browse/event?id=${eventId}`)
      return
    }

    setIsPreviewOpen(true)
    navigate(`/dashboard/browse?event=${eventId}`)
  }

  const onCancel = async (registrationId: string) => {
    setActionId(registrationId)
    try {
      await cancelRegistration(registrationId)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not cancel.")
    } finally {
      setActionId("")
      setCancellingRegistration(null)
    }
  }

  const handleLoadNewEvents = async () => {
    revealPendingPublishedEvents()
    setShowNewEventsBanner(false)

    try {
      await refreshEvents()
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not refresh events.")
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold tracking-tight">Browse events</h2>
        <p className="text-sm text-muted-foreground">
          Browse upcoming events and reserve your seat. Full events place you on a FIFO waitlist, and live cancellations remain visible until you leave this view.
        </p>
      </div>

      {showNewEventsBanner && (
        <div className="fixed left-1/2 top-6 z-50 -translate-x-1/2">
          <button
            type="button"
            onClick={() => void handleLoadNewEvents()}
            className="flex items-center gap-2 rounded-full border border-orange-500/50 bg-neutral-900 px-6 py-2 text-sm font-medium text-white shadow-xl transition-all hover:bg-neutral-800"
          >
            <span className="size-2 rounded-full bg-orange-400 shadow-[0_0_12px_rgba(251,146,60,0.8)]" aria-hidden="true" />
            <span>New events have been posted. Click to view.</span>
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.name}
            onChange={(e) => setFilters({ ...filters, name: e.target.value })}
            placeholder="Search events..."
            className="pl-9"
          />
        </div>
        <Input
          value={filters.category}
          onChange={(e) => setFilters({ ...filters, category: e.target.value })}
          placeholder="Category"
        />
        <Input
          value={filters.startDate}
          onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
          type="date"
        />
        <Input
          value={filters.endDate}
          onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
          type="date"
        />
        <Button variant="outline" onClick={() => void refreshEvents()}>
          Apply
        </Button>
      </div>

      {events.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarOff />
            </EmptyMedia>
            <EmptyTitle>No events found</EmptyTitle>
            <EmptyDescription>
              {filters.name ? "Try a different search term." : "Check back soon for new events."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div
          className={cn(
            "grid gap-6 xl:items-start",
            showPreviewPane && "xl:grid-cols-[minmax(0,1.35fr)_minmax(22rem,0.9fr)]",
          )}
        >
          <div
            className={cn(
              "grid w-full content-start items-start gap-4",
              showPreviewPane
                ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3"
                : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
            )}
          >
            {events.map((event) => {
              const confirmed = occupiedCount(state, event.id)
              const waitCount = waitlistCount(state, event.id)
              const myReg = currentUser ? activeRegistration(state, event.id, currentUser.id) : undefined
              const pos = myReg ? waitlistPosition(state, myReg) : null
              const isCancelled = event.status === "CANCELLED"

              return (
                <Card
                  key={event.id}
                  className={cn(
                    "flex h-full cursor-pointer self-start overflow-hidden rounded-2xl border border-border/70 bg-card pt-0 pb-0 shadow-sm transition-[border-color,box-shadow,transform] hover:border-primary/40 hover:shadow-md",
                    selectedEvent?.id === event.id && "ring-2 ring-primary/30",
                    isCancelled && "border-destructive/50 bg-destructive/5",
                    "max-h-[110px] sm:max-h-none sm:pb-4",
                  )}
                  onClick={() => openEvent(event.id)}
                >
                  <div className="flex h-full w-full items-stretch sm:hidden">
                    <div className="m-2 w-16 shrink-0 overflow-hidden rounded-xl border border-border/60 bg-muted/30">
                      <EventImage src={event.images[0]?.url} alt={event.title} className="h-16 w-16" />
                    </div>
                    <div className="flex min-w-0 flex-1 items-center gap-3 py-2 pr-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate pr-2 text-sm font-semibold leading-tight">{event.title}</h3>
                        <p className="truncate font-mono text-[0.68rem] text-muted-foreground">
                          {formatDateRange(event.startsAt, event.endsAt)}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-xs text-muted-foreground">
                            {confirmed}/{event.capacity} seats
                          </span>
                          {myReg && <RegistrationStatusBadge status={myReg.status} />}
                          {isCancelled && <EventStatusBadge status={event.status} />}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center">
                        <Button variant="ghost" size="icon-sm" className="rounded-full border border-border/60 bg-background/80">
                          <ChevronRight className="size-4" />
                          <span className="sr-only">Open event</span>
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="hidden h-full sm:flex sm:flex-col">
                    <EventImage src={event.images[0]?.url} alt={event.title} className="aspect-[16/10] w-full" />
                    <CardHeader className="flex flex-1 flex-col justify-between gap-3">
                      <div className="flex flex-wrap items-start gap-2.5">
                        <h3 className="min-w-0 flex-1 break-words text-base font-semibold leading-snug text-pretty">{event.title}</h3>
                        {isCancelled && <EventStatusBadge status={event.status} />}
                      </div>
                      <div className="flex flex-col gap-2.5">
                        <p className="line-clamp-3 flex-1 break-words text-sm text-muted-foreground text-pretty">
                          {event.description || "No description provided."}
                        </p>
                        {myReg && (
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <RegistrationStatusBadge status={myReg.status} />
                            {pos && <span className="font-mono text-xs text-muted-foreground">#{pos}</span>}
                          </div>
                        )}
                      </div>
                    </CardHeader>

                    <CardContent className="flex flex-1 flex-col justify-between gap-3 pb-5 pt-3">
                      {isCancelled && (
                        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium uppercase tracking-[0.16em] text-destructive">
                          Cancelled while viewing
                        </div>
                      )}
                      <div className="flex flex-col gap-2 text-sm">
                        <span className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground whitespace-normal break-words">
                          <CalendarClock className="size-3.5 shrink-0" />
                          {formatDateRange(event.startsAt, event.endsAt)}
                        </span>
                        <span className="flex flex-wrap items-center gap-2 text-muted-foreground whitespace-normal break-words">
                          <MapPin className="size-3.5 shrink-0" />
                          {isUrl(event.location) ? (
                            <span className="break-words">Online event</span>
                          ) : (
                            <span className="break-words">{event.location || "Location TBD"}</span>
                          )}
                        </span>
                      </div>

                      <CapacityMeter confirmed={confirmed} capacity={event.capacity} waitlist={waitCount} />
                    </CardContent>
                  </div>
                </Card>
              )
            })}
          </div>

          {showPreviewPane && selectedEvent && (
            <div className="hidden xl:sticky xl:top-24 xl:block xl:self-start">
              <StudentEventDetail
                event={selectedEvent}
                confirmed={occupiedCount(state, selectedEvent.id)}
                waitlist={waitlistCount(state, selectedEvent.id)}
                registration={selectedRegistration}
                waitlistPosition={selectedWaitlistPosition}
                busy={actionId === selectedEvent.id || actionId === selectedRegistration?.id}
                onRegister={() => setRegisteringEvent(selectedEvent)}
                onCancel={() => {
                  if (!selectedRegistration) return
                  setCancellingRegistration({ id: selectedRegistration.id, title: selectedEvent.title })
                }}
                onOpenDedicatedPage={() => navigate(`/dashboard/browse/event?id=${selectedEvent.id}`)}
                onClose={() => setIsPreviewOpen(false)}
              />
            </div>
          )}
        </div>
      )}

      {registeringEvent && (
        <ConfirmDialog
          open={Boolean(registeringEvent)}
          onOpenChange={(open) => !open && setRegisteringEvent(null)}
          title={`${occupiedCount(state, registeringEvent.id) >= registeringEvent.capacity ? "Join waitlist" : "Register"} for "${registeringEvent.title}"?`}
          description={
            occupiedCount(state, registeringEvent.id) >= registeringEvent.capacity
              ? "This event is full. You will be added to the waitlist if you continue."
              : "Your registration will reserve a seat if capacity is still available."
          }
          confirmLabel={actionId === registeringEvent.id ? "Working..." : occupiedCount(state, registeringEvent.id) >= registeringEvent.capacity ? "Join waitlist" : "Register"}
          onConfirm={() => void onRegister(registeringEvent)}
        />
      )}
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

function getRouteEventId(route: string) {
  if (route.startsWith("/dashboard/browse/event")) {
    const [, search = ""] = route.split("?")
    return new URLSearchParams(search).get("id") ?? ""
  }

  const [, search = ""] = route.split("?")
  return new URLSearchParams(search).get("event") ?? ""
}

export function CapacityMeter({
  confirmed,
  capacity,
  waitlist,
}: {
  confirmed: number
  capacity: number
  waitlist: number
}) {
  const pct = capacity > 0 ? Math.min(100, Math.round((confirmed / capacity) * 100)) : 0
  const isFull = confirmed >= capacity
  return (
    <div className="mt-auto flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="flex flex-wrap items-center gap-1.5 whitespace-normal break-words text-muted-foreground">
          <Users className="size-3.5 shrink-0" />
          {confirmed} / {capacity} seats{waitlist > 0 ? ` - ${waitlist} waitlisted` : ""}
        </span>
        {isFull ? (
          <span className="font-mono uppercase tracking-wide text-warning">
            Full{waitlist > 0 ? ` - ${waitlist} waiting` : ""}
          </span>
        ) : (
          <span className="font-mono text-muted-foreground">{capacity - confirmed} open</span>
        )}
      </div>
      <div className="h-0.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={isFull ? "h-full bg-warning" : "h-full bg-info"}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}
