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
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { EventStatusBadge } from "@/components/status-badge"
import { formatDateRange } from "@/lib/format"
import { isUrl } from "@/lib/url"
import { CapacityMeter } from "@/components/student/student-catalog"
import { EventFormDialog } from "@/components/organizer/event-form-dialog"
import { EventRegistrationsDialog } from "@/components/organizer/event-registrations-dialog"
import { StudentPreviewDialog } from "@/components/organizer/student-preview-dialog"
import { ConfirmDialog } from "@/components/confirm-dialog"

export function OrganizerEvents() {
  const { state, currentUser, publishEvent, cancelEvent, loadOrganizerCollections, route, navigate } = useStore()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<SchoolEvent | null>(null)
  const [viewingRegs, setViewingRegs] = useState<SchoolEvent | null>(null)
  const [previewing, setPreviewing] = useState<SchoolEvent | null>(null)
  const [cancelling, setCancelling] = useState<SchoolEvent | null>(null)
  const [selectedEventId, setSelectedEventId] = useState("")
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

  useEffect(() => {
    if (routeEventId) {
      setSelectedEventId(routeEventId)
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
        <div className="grid gap-4 lg:grid-cols-2">
          {myEvents.map((event) => {
            const confirmed = confirmedCount(state, event.id)
            const waitCount = waitlistFor(state, event.id).length || event.waitlistCount
            const isDraft = event.status === "DRAFT"
            const isCancelled = event.status === "CANCELLED"
            return (
              <Card
                key={event.id}
                className={`flex flex-col ${selectedEvent?.id === event.id ? "ring-2 ring-primary/30" : ""}`}
                onClick={() => setSelectedEventId(event.id)}
              >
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

                <CardContent className="flex flex-1 items-center gap-4 text-sm">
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
                    onClick={() => void handleViewRegistrations(event)}
                    disabled={isDraft || actionId === event.id}
                  >
                    <Users data-icon="inline-start" />
                    {actionId === event.id ? "Loading..." : "Registrations"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setPreviewing(event)}>
                    <Eye data-icon="inline-start" />
                    Preview
                  </Button>
                  {isDraft && (
                    <>
                      <Button variant="outline" size="sm" onClick={() => navigate(`/events/new?event=${event.id}`)}>
                        <Pencil data-icon="inline-start" />
                        Edit
                      </Button>
                      <Button size="sm" onClick={() => void handlePublish(event)} disabled={actionId === event.id}>
                        <Send data-icon="inline-start" />
                        {actionId === event.id ? "Publishing..." : "Publish"}
                      </Button>
                    </>
                  )}
                  {!isDraft && !isCancelled && (
                    <Button variant="outline" size="sm" onClick={() => setCancelling(event)}>
                      <XCircle data-icon="inline-start" />
                      Cancel event
                    </Button>
                  )}
                </CardFooter>
              </Card>
            )
          })}
        </div>
      )}

      {selectedEvent && (
        <OrganizerDetail
          event={selectedEvent}
          confirmed={state.registrations.filter((registration) => registration.eventId === selectedEvent.id && registration.status === "CONFIRMED")}
          waitlist={waitlistFor(state, selectedEvent.id)}
        />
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

function OrganizerDetail({
  event,
  confirmed,
  waitlist,
}: {
  event: SchoolEvent
  confirmed: ReturnType<typeof waitlistFor>
  waitlist: ReturnType<typeof waitlistFor>
}) {
  const confirmedCountValue = Math.max(confirmed.length, event.confirmedCount)
  const waitCount = waitlist.length || event.waitlistCount
  const isFull = confirmedCountValue >= event.capacity

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <EventStatusBadge status={event.status} />
              <span className="font-mono text-xs uppercase tracking-wide text-muted-foreground">{event.category}</span>
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-pretty">{event.title}</h3>
            <p className="max-w-2xl text-sm text-muted-foreground text-pretty">{event.description}</p>
          </div>
          <div className="font-mono text-xs text-muted-foreground">
            {confirmedCountValue}/{event.capacity} confirmed - {waitCount} waitlisted
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="edit">
          <TabsList>
            <TabsTrigger value="edit">Edit Mode</TabsTrigger>
            <TabsTrigger value="student">Student Preview</TabsTrigger>
          </TabsList>
          <TabsContent value="edit" className="pt-4">
            <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">Confirmed registrations</h3>
                {confirmed.length === 0 ? (
                  <Empty className="py-6">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Users />
                      </EmptyMedia>
                      <EmptyTitle>No confirmed registrations yet</EmptyTitle>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">#</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead className="text-right">Registered</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {confirmed.map((registration, index) => (
                        <TableRow key={registration.id}>
                          <TableCell className="font-mono text-muted-foreground">{String(index + 1).padStart(2, "0")}.</TableCell>
                          <TableCell className="font-medium">{registration.userName ?? "Unknown"}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">{registration.userEmail}</TableCell>
                          <TableCell className="text-right font-mono text-xs text-muted-foreground">
                            {new Date(registration.registeredAt).toLocaleString()}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </section>

              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">Waitlist FIFO queue</h3>
                {waitlist.length === 0 ? (
                  <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">No one is waitlisted.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {waitlist.map((registration, index) => {
                      const position = registration.waitlistPosition ?? index + 1
                      return (
                        <div className="flex items-start gap-3 rounded-lg border bg-card p-3" key={registration.id}>
                          <span className="font-mono text-sm text-muted-foreground">{String(position).padStart(2, "0")}.</span>
                          <div className="min-w-0">
                            <p className="font-medium">{registration.userName ?? "Unknown"}</p>
                            <p className="truncate font-mono text-xs text-muted-foreground">{registration.userEmail}</p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            </div>
          </TabsContent>
          <TabsContent value="student" className="pt-4">
            <div className="rounded-lg border bg-card p-4">
              <h3 className="text-lg font-semibold leading-snug text-pretty">{event.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground text-pretty">
                {event.description || "No description provided."}
              </p>
              <div className="mt-4 flex flex-col gap-2 text-sm">
                <span className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                  <CalendarClock className="size-3.5" />
                  {formatDateRange(event.startsAt, event.endsAt)}
                </span>
                <span className="flex items-center gap-2 text-muted-foreground">
                  <MapPin className="size-3.5" />
                  {isUrl(event.location) ? "Online event" : event.location || "Location TBD"}
                </span>
              </div>
              <div className="mt-4">
                <CapacityMeter confirmed={confirmedCountValue} capacity={event.capacity} waitlist={waitCount} />
              </div>
              <Button className="mt-4 w-full" disabled>
                {isFull ? "Join waitlist" : "Register"}
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
