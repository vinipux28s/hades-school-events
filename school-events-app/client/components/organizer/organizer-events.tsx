"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { CalendarClock, CalendarPlus, ChevronRight, MapPin, Pencil, Send, Users, XCircle } from "lucide-react"
import {
  ApiError,
  confirmedCount,
  useStore,
  waitlistFor,
} from "@/lib/store"
import type { SchoolEvent } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { EventImage } from "@/components/events/event-image"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { EventStatusBadge } from "@/components/status-badge"
import { formatDateRange } from "@/lib/format"
import { isUrl } from "@/lib/url"
import { EventFormDialog } from "@/components/organizer/event-form-dialog"
import { EventRegistrationsDialog } from "@/components/organizer/event-registrations-dialog"
import { OrganizerEventDetail } from "@/components/organizer/organizer-event-detail"
import { StudentPreviewDialog } from "@/components/organizer/student-preview-dialog"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { cn } from "@/lib/utils"

export function OrganizerEvents() {
  const { state, currentUser, publishEvent, cancelEvent, loadOrganizerCollections, route, navigate } = useStore()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<SchoolEvent | null>(null)
  const [viewingRegs, setViewingRegs] = useState<SchoolEvent | null>(null)
  const [previewing, setPreviewing] = useState<SchoolEvent | null>(null)
  const [publishing, setPublishing] = useState<SchoolEvent | null>(null)
  const [cancelling, setCancelling] = useState<SchoolEvent | null>(null)
  const [selectedEventId, setSelectedEventId] = useState("")
  const [isPreviewOpen, setIsPreviewOpen] = useState(true)
  const [isWideLayout, setIsWideLayout] = useState(false)
  const [actionId, setActionId] = useState("")
  const routeEventId = useMemo(() => getRouteEventId(route), [route])

  const myEvents = useMemo(() => {
    if (!currentUser) return []
    if (currentUser.role === "superadmin") {
      return [...state.events].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    }
    return state.events
      .filter((e) => e.organizerId === currentUser.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [state.events, currentUser])
  const selectedEvent = myEvents.find((event) => event.id === selectedEventId) ?? myEvents[0] ?? null
  const showPreviewPane = Boolean(selectedEvent) && isPreviewOpen && isWideLayout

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
    if (!selectedEvent) return
    if (selectedEvent.status === "DRAFT") return
    void loadOrganizerCollections(selectedEvent.id).catch(() => undefined)
  }, [loadOrganizerCollections, selectedEvent])

  useEffect(() => {
    if (!route.startsWith("/events/new")) return
    if (routeEventId) {
      const eventToEdit = myEvents.find((event) => event.id === routeEventId)
      if (eventToEdit) {
        setCreating(false)
        setEditing(eventToEdit)
      }
      return
    }

    if (route.startsWith("/events/new")) {
      setCreating(true)
    }
  }, [myEvents, route, routeEventId])

  if (!currentUser) return null

  const handlePublish = async (event: SchoolEvent) => {
    setActionId(event.id)
    try {
      await publishEvent(event.id)
      toast.success(`"${event.title}" is now published.`)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not publish.")
    } finally {
      setActionId("")
      setPublishing(null)
    }
  }

  const handleCancel = async (event: SchoolEvent) => {
    setActionId(event.id)
    try {
      await cancelEvent(event.id)
      toast.success(`"${event.title}" cancelled. Affected students are being notified.`)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not cancel event.")
    } finally {
      setActionId("")
      setCancelling(null)
    }
  }

  const handleViewRegistrations = async (event: SchoolEvent) => {
    setActionId(event.id)
    try {
      await loadOrganizerCollections(event.id)
      setViewingRegs(event)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not load registrations.")
    } finally {
      setActionId("")
    }
  }

  const openEvent = (eventId: string) => {
    setSelectedEventId(eventId)
    if (!isWideLayout) {
      navigate(`/dashboard/manage/event?id=${eventId}`)
      return
    }

    setIsPreviewOpen(true)
    navigate(`/dashboard/manage?event=${eventId}`)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold tracking-tight">My events</h2>
          <p className="text-sm text-muted-foreground">
            Create drafts, publish them, and manage registrations &amp; waitlists.
          </p>
        </div>
        <Button onClick={() => navigate("/events/new")}>
          <CalendarPlus data-icon="inline-start" />
          New event
        </Button>
      </div>

      {myEvents.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarPlus />
            </EmptyMedia>
            <EmptyTitle>No events yet</EmptyTitle>
            <EmptyDescription>Create your first draft event to get started.</EmptyDescription>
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
              showPreviewPane && "xl:max-h-[calc(100vh-12rem)] xl:overflow-y-auto xl:pr-3 app-scrollbar",
              showPreviewPane
                ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3"
                : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
            )}
          >
            {myEvents.map((event) => {
              const confirmed = confirmedCount(state, event.id)
              const waitCount = waitlistFor(state, event.id).length || event.waitlistCount
              return (
                <Card
                  key={event.id}
                  className={cn(
                    "flex h-full cursor-pointer self-start overflow-hidden rounded-2xl border border-border/70 bg-card pt-0 pb-0 shadow-sm transition-[border-color,box-shadow,transform] hover:border-primary/40 hover:shadow-md",
                    selectedEvent?.id === event.id && "ring-2 ring-primary/30",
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
                          <EventStatusBadge status={event.status} />
                          <span className="text-xs text-muted-foreground">
                            {confirmed}/{event.capacity} seats
                          </span>
                        </div>
                      </div>
                      <Button variant="ghost" size="icon-sm" className="rounded-full border border-border/60 bg-background/80">
                        <ChevronRight className="size-4" />
                        <span className="sr-only">Open event</span>
                      </Button>
                    </div>
                  </div>

                  <div className="hidden h-full sm:flex sm:flex-col">
                    <EventImage src={event.images[0]?.url} alt={event.title} className="aspect-[16/10] w-full" />
                    <CardHeader className="flex flex-1 flex-col justify-between gap-3">
                      <div className="flex flex-wrap items-start gap-2.5">
                        <h3 className="min-w-0 flex-1 break-words font-semibold leading-snug text-pretty">{event.title}</h3>
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <EventStatusBadge status={event.status} />
                        </div>
                      </div>
                      <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                        <span className="flex flex-wrap items-center gap-1.5 font-mono whitespace-normal break-words">
                          <CalendarClock className="size-3.5 shrink-0" />
                          {formatDateRange(event.startsAt, event.endsAt)}
                        </span>
                        <span className="flex flex-wrap items-center gap-1.5 whitespace-normal break-words">
                          <MapPin className="size-3.5 shrink-0" />
                          {isUrl(event.location) ? "Online event" : event.location || "Location TBD"}
                        </span>
                      </div>
                    </CardHeader>

                    <CardContent className="flex flex-1 flex-col justify-end gap-3 py-3 text-sm">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="flex flex-wrap items-center gap-1.5 whitespace-normal break-words">
                          <Users className="size-4 text-muted-foreground" />
                          <span className="font-mono">
                            {confirmed}/{event.capacity}
                          </span>
                          <span className="text-muted-foreground">confirmed</span>
                        </span>
                        {waitCount > 0 && (
                          <span className="font-mono text-xs text-muted-foreground">
                            {waitCount} waitlisted
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </div>
                </Card>
              )
            })}
          </div>

          {showPreviewPane && selectedEvent && (
            <div className="hidden xl:sticky xl:top-24 xl:block xl:self-start">
              <OrganizerEventDetail
                event={selectedEvent}
                confirmed={state.registrations.filter(
                  (registration) => registration.eventId === selectedEvent.id && registration.status === "CONFIRMED",
                )}
                waitlist={waitlistFor(state, selectedEvent.id)}
                onOpenDedicatedPage={() => navigate(`/dashboard/manage/event?id=${selectedEvent.id}`)}
                onOpenStudentPreview={() => setPreviewing(selectedEvent)}
                onClose={() => setIsPreviewOpen(false)}
                actionSlot={
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleViewRegistrations(selectedEvent)}
                      disabled={selectedEvent.status === "DRAFT" || actionId === selectedEvent.id}
                    >
                      <Users data-icon="inline-start" />
                      {actionId === selectedEvent.id ? "Loading..." : "Registrations"}
                    </Button>
                    {selectedEvent.status === "DRAFT" && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => navigate(`/events/new?event=${selectedEvent.id}`)}
                        >
                          <Pencil data-icon="inline-start" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => setPublishing(selectedEvent)}
                          disabled={actionId === selectedEvent.id}
                        >
                          <Send data-icon="inline-start" />
                          {actionId === selectedEvent.id ? "Publishing..." : "Publish"}
                        </Button>
                      </>
                    )}
                    {selectedEvent.status !== "DRAFT" && selectedEvent.status !== "CANCELLED" && (
                      <Button variant="outline" size="sm" onClick={() => setCancelling(selectedEvent)}>
                        <XCircle data-icon="inline-start" />
                        Cancel event
                      </Button>
                    )}
                  </>
                }
              />
            </div>
          )}
        </div>
      )}

      {creating && <EventFormDialog open={creating} onOpenChange={(open) => {
        setCreating(open)
        if (!open && route.startsWith("/events/new")) navigate("/dashboard/manage")
      }} />}
      {editing && (
        <EventFormDialog
          open={Boolean(editing)}
          onOpenChange={(open) => {
            if (open) return
            const id = editing.id
            setEditing(null)
            if (route.startsWith("/events/new")) navigate(`/dashboard/manage?event=${id}`)
          }}
          event={editing}
        />
      )}
      {viewingRegs && (
        <EventRegistrationsDialog
          open={Boolean(viewingRegs)}
          onOpenChange={(o) => !o && setViewingRegs(null)}
          event={viewingRegs}
        />
      )}
      {previewing && (
        <StudentPreviewDialog
          open={Boolean(previewing)}
          onOpenChange={(o) => !o && setPreviewing(null)}
          event={previewing}
        />
      )}
      {publishing && (
        <ConfirmDialog
          open={Boolean(publishing)}
          onOpenChange={(o) => !o && setPublishing(null)}
          title={`Publish "${publishing.title}"?`}
          description="Publishing makes this event visible to students and opens registration immediately."
          confirmLabel={actionId === publishing.id ? "Publishing..." : "Publish event"}
          onConfirm={() => void handlePublish(publishing)}
        />
      )}
      {cancelling && (
        <ConfirmDialog
          open={Boolean(cancelling)}
          onOpenChange={(o) => !o && setCancelling(null)}
          title={`Cancel "${cancelling.title}"?`}
          description="This closes the event to new registrations and cancels all existing registrations. Affected students are being notified. This cannot be undone."
          confirmLabel={actionId === cancelling.id ? "Cancelling..." : "Cancel event"}
          destructive
          onConfirm={() => void handleCancel(cancelling)}
        />
      )}
    </div>
  )
}

function getRouteEventId(route: string) {
  const [, search = ""] = route.split("?")
  return new URLSearchParams(search).get("event") ?? ""
}
