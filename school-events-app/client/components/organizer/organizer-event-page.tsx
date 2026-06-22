"use client"

import { useEffect, useMemo } from "react"
import { ArrowLeft } from "lucide-react"
import { confirmedCount, useStore, waitlistFor } from "@/lib/store"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { OrganizerEventDetail } from "@/components/organizer/organizer-event-detail"

export function OrganizerEventPage() {
  const { currentUser, loadOrganizerCollections, navigate, route, state } = useStore()
  const eventId = useMemo(() => {
    const [, search = ""] = route.split("?")
    return new URLSearchParams(search).get("id") ?? ""
  }, [route])
  const event = useMemo(() => state.events.find((entry) => entry.id === eventId) ?? null, [eventId, state.events])

  useEffect(() => {
    if (!event || event.status === "DRAFT") return
    void loadOrganizerCollections(event.id).catch(() => undefined)
  }, [event, loadOrganizerCollections])

  useEffect(() => {
    if (!event || event.status === "DRAFT") return

    const intervalId = window.setInterval(() => {
      void loadOrganizerCollections(event.id).catch(() => undefined)
    }, 5000)

    return () => window.clearInterval(intervalId)
  }, [event, loadOrganizerCollections])

  if (!currentUser) return null

  if (!event) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ArrowLeft />
          </EmptyMedia>
          <EmptyTitle>Event not found</EmptyTitle>
          <EmptyDescription>This event may have been removed or you no longer have access to it.</EmptyDescription>
        </EmptyHeader>
        <Button variant="outline" onClick={() => navigate("/dashboard/manage")}>
          Back to events
        </Button>
      </Empty>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button variant="outline" onClick={() => navigate(`/dashboard/manage?event=${event.id}`)}>
          <ArrowLeft data-icon="inline-start" />
          Back to events
        </Button>
      </div>
      <OrganizerEventDetail
        event={event}
        confirmed={state.registrations.filter(
          (registration) => registration.eventId === event.id && registration.status === "CONFIRMED",
        )}
        waitlist={waitlistFor(state, event.id)}
      />
      <div className="rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">
        Snapshot: {confirmedCount(state, event.id)}/{event.capacity} confirmed, {waitlistFor(state, event.id).length || event.waitlistCount} waitlisted.
      </div>
    </div>
  )
}
