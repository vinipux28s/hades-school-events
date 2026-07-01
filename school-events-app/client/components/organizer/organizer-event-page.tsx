"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { ArrowLeft, Pencil, Send, XCircle } from "lucide-react"
import { ApiError, confirmedCount, useStore, waitlistFor } from "@/lib/store"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { OrganizerEventDetail } from "@/components/organizer/organizer-event-detail"
import { StudentPreviewDialog } from "@/components/organizer/student-preview-dialog"
import { ConfirmDialog } from "@/components/confirm-dialog"

export function OrganizerEventPage() {
  const { cancelEvent, currentUser, loadOrganizerCollections, navigate, publishEvent, route, state } = useStore()
  const [actionId, setActionId] = useState("")
  const [cancelling, setCancelling] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const eventId = useMemo(() => {
    const [, search = ""] = route.split("?")
    return new URLSearchParams(search).get("id") ?? ""
  }, [route])
  const event = useMemo(() => state.events.find((entry) => entry.id === eventId) ?? null, [eventId, state.events])

  useEffect(() => {
    if (!event || event.status === "DRAFT") return
    void loadOrganizerCollections(event.id).catch(() => undefined)
  }, [event, loadOrganizerCollections])

  const handlePublish = async () => {
    if (!event) return

    setActionId(event.id)
    try {
      await publishEvent(event.id)
      toast.success(`"${event.title}" is now published.`)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not publish.")
    } finally {
      setActionId("")
      setPublishing(false)
    }
  }

  const handleCancel = async () => {
    if (!event) return

    setActionId(event.id)
    try {
      await cancelEvent(event.id)
      toast.success(`"${event.title}" cancelled. Affected students are being notified.`)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not cancel event.")
    } finally {
      setActionId("")
      setCancelling(false)
    }
  }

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
        onOpenStudentPreview={() => setPreviewing(true)}
        actionSlot={
          event.status === "DRAFT" ? (
            <>
              <Button variant="outline" size="sm" onClick={() => navigate(`/events/new?event=${event.id}`)}>
                <Pencil data-icon="inline-start" />
                Edit
              </Button>
              <Button size="sm" onClick={() => setPublishing(true)} disabled={actionId === event.id}>
                <Send data-icon="inline-start" />
                {actionId === event.id ? "Publishing..." : "Publish"}
              </Button>
            </>
          ) : event.status !== "CANCELLED" ? (
            <Button variant="outline" size="sm" onClick={() => setCancelling(true)} disabled={actionId === event.id}>
              <XCircle data-icon="inline-start" />
              {actionId === event.id ? "Cancelling..." : "Cancel event"}
            </Button>
          ) : undefined
        }
      />
      <div className="rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">
        Snapshot: {confirmedCount(state, event.id)}/{event.capacity} confirmed, {waitlistFor(state, event.id).length || event.waitlistCount} waitlisted.
      </div>
      <StudentPreviewDialog open={previewing} onOpenChange={setPreviewing} event={event} />
      <ConfirmDialog
        open={cancelling}
        onOpenChange={setCancelling}
        title={`Cancel "${event.title}"?`}
        description="This closes the event to new registrations and cancels all existing registrations. Affected students are being notified. This cannot be undone."
        confirmLabel={actionId === event.id ? "Cancelling..." : "Cancel event"}
        destructive
        onConfirm={() => void handleCancel()}
      />
      <ConfirmDialog
        open={publishing}
        onOpenChange={setPublishing}
        title={`Publish "${event.title}"?`}
        description="Publishing makes this event visible to students and opens registration immediately."
        confirmLabel={actionId === event.id ? "Publishing..." : "Publish event"}
        onConfirm={() => void handlePublish()}
      />
    </div>
  )
}
