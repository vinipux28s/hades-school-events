"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { ArrowLeft, Pencil, Send, XCircle } from "lucide-react"
import { ApiError, attendedCount, checkInRosterFor, occupiedCount, useStore, waitlistCount, waitlistFor } from "@/lib/store"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { OrganizerEventDetail } from "@/components/organizer/organizer-event-detail"
import { QrScannerDialog } from "@/components/organizer/qr-scanner-dialog"
import { StudentPreviewDialog } from "@/components/organizer/student-preview-dialog"
import { ConfirmDialog } from "@/components/confirm-dialog"

export function OrganizerEventPage() {
  const {
    cancelEvent,
    checkInRegistration,
    currentUser,
    loadOrganizerCollections,
    navigate,
    publishEvent,
    route,
    startCheckIn,
    state,
    verifyTicket,
  } = useStore()
  const [actionId, setActionId] = useState("")
  const [cancelling, setCancelling] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [startingCheckIn, setStartingCheckIn] = useState(false)
  const [checkInActionId, setCheckInActionId] = useState("")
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

  const handleStartCheckIn = async () => {
    if (!event) return

    setStartingCheckIn(true)
    try {
      await startCheckIn(event.id)
      toast.success(`Check-in is now live for "${event.title}".`)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not open check-in.")
    } finally {
      setStartingCheckIn(false)
    }
  }

  const handleCheckInRegistration = async (registrationId: string) => {
    if (!event) return

    setCheckInActionId(registrationId)
    try {
      const registration = await checkInRegistration(event.id, registrationId)
      toast.success(`${registration.userName ?? "Student"} checked in.`)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not check in this registration.")
    } finally {
      setCheckInActionId("")
    }
  }

  const handleVerifyTicket = async (payload: string) => {
    if (!event) {
      throw new ApiError(404, "Event not found.")
    }

    return verifyTicket(event.id, payload)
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
        roster={checkInRosterFor(state, event.id)}
        waitlist={waitlistFor(state, event.id)}
        onOpenStudentPreview={() => setPreviewing(true)}
        onStartCheckIn={() => void handleStartCheckIn()}
        onOpenScanner={() => setScanning(true)}
        onCheckInRegistration={(registrationId) => void handleCheckInRegistration(registrationId)}
        startCheckInBusy={startingCheckIn}
        activeCheckInRegistrationId={checkInActionId}
        actionSlot={
          <>
            {event.status !== "CANCELLED" && (
              <Button variant="outline" size="sm" onClick={() => navigate(`/events/new?event=${event.id}`)}>
                <Pencil data-icon="inline-start" />
                Edit
              </Button>
            )}
            {event.status === "DRAFT" ? (
              <Button size="sm" onClick={() => setPublishing(true)} disabled={actionId === event.id}>
                <Send data-icon="inline-start" />
                {actionId === event.id ? "Publishing..." : "Publish"}
              </Button>
            ) : event.status !== "CANCELLED" ? (
              <Button variant="outline" size="sm" onClick={() => setCancelling(true)} disabled={actionId === event.id}>
                <XCircle data-icon="inline-start" />
                {actionId === event.id ? "Cancelling..." : "Cancel event"}
              </Button>
            ) : null}
          </>
        }
      />
      <div className="rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">
        Snapshot: {occupiedCount(state, event.id)}/{event.capacity} seated, {attendedCount(state, event.id)} attended, {waitlistCount(state, event.id)} waitlisted.
      </div>
      <QrScannerDialog open={scanning} onOpenChange={setScanning} event={event} onScan={handleVerifyTicket} />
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
