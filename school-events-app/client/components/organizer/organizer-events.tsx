"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { CalendarClock, CalendarPlus, Eye, MapPin, Pencil, Send, Users, XCircle } from "lucide-react"
import {
  ApiError,
  confirmedCount,
  useStore,
  waitlistFor,
} from "@/lib/store"
import type { SchoolEvent } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { EventImage } from "@/components/events/event-image"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { EventStatusBadge } from "@/components/status-badge"
import { ExpandingActionButton } from "@/components/ui/expanding-action-button"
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
  const showPreviewPane = Boolean(selectedEvent) && isPreviewOpen

  useEffect(() => {
    if (routeEventId) {
      setSelectedEventId(routeEventId)
      setIsPreviewOpen(true)
    }
  }, [routeEventId])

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
            showPreviewPane && "xl:grid-cols-[minmax(0,1fr)_minmax(25rem,30rem)]",
          )}
        >
          <div
            className={cn(
              "grid content-start items-start gap-4 xl:max-h-[calc(100vh-12rem)] xl:overflow-y-auto",
              showPreviewPane ? "lg:grid-cols-2 xl:pr-3" : "md:grid-cols-2 xl:grid-cols-3",
            )}
          >
            {myEvents.map((event) => {
              const confirmed = confirmedCount(state, event.id)
              const waitCount = waitlistFor(state, event.id).length || event.waitlistCount
              const isDraft = event.status === "DRAFT"
              const isCancelled = event.status === "CANCELLED"
              return (
                <Card
                  key={event.id}
                  className={`flex h-auto cursor-pointer self-start overflow-hidden transition-colors hover:border-primary/40 ${selectedEvent?.id === event.id ? "ring-2 ring-primary/30" : ""}`}
                  onClick={() => {
                    setSelectedEventId(event.id)
                    setIsPreviewOpen(true)
                    navigate(`/dashboard/manage?event=${event.id}`)
                  }}
                >
                  <EventImage src={event.images[0]?.url} alt={event.title} className="aspect-[16/10] w-full" />
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold leading-snug text-pretty">{event.title}</h3>
                      <EventStatusBadge status={event.status} />
                    </div>
                    <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5 font-mono">
                        <CalendarClock className="size-3.5" />
                        {formatDateRange(event.startsAt, event.endsAt)}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MapPin className="size-3.5" />
                        {isUrl(event.location) ? "Online event" : event.location || "Location TBD"}
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="flex items-center gap-4 py-3 text-sm">
                    <span className="flex items-center gap-1.5">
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
                  </CardContent>

                  <CardFooter className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        void handleViewRegistrations(event)
                      }}
                      disabled={isDraft || actionId === event.id}
                    >
                      <Users data-icon="inline-start" />
                      {actionId === event.id ? "Loading..." : "Registrations"}
                    </Button>
                    <ExpandingActionButton
                      variant="outline"
                      size="sm"
                      icon={<Eye className="size-4" />}
                      label="Student preview"
                      onClick={(e) => {
                        e.stopPropagation()
                        setPreviewing(event)
                      }}
                    />
                    {isDraft && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            navigate(`/events/new?event=${event.id}`)
                          }}
                        >
                          <Pencil data-icon="inline-start" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            setPublishing(event)
                          }}
                          disabled={actionId === event.id}
                        >
                          <Send data-icon="inline-start" />
                          {actionId === event.id ? "Publishing..." : "Publish"}
                        </Button>
                      </>
                    )}
                    {!isDraft && !isCancelled && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          setCancelling(event)
                        }}
                      >
                        <XCircle data-icon="inline-start" />
                        Cancel event
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              )
            })}
          </div>

          {showPreviewPane && selectedEvent && (
            <div className="xl:sticky xl:top-24 xl:self-start">
              <OrganizerEventDetail
                event={selectedEvent}
                confirmed={state.registrations.filter(
                  (registration) => registration.eventId === selectedEvent.id && registration.status === "CONFIRMED",
                )}
                waitlist={waitlistFor(state, selectedEvent.id)}
                onOpenDedicatedPage={() => navigate(`/dashboard/manage/event?id=${selectedEvent.id}`)}
                onOpenStudentPreview={() => setPreviewing(selectedEvent)}
                onClose={() => setIsPreviewOpen(false)}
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
