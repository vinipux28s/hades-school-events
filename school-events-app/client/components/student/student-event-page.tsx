"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { ArrowLeft } from "lucide-react"
import {
  ApiError,
  activeRegistration,
  occupiedCount,
  useStore,
  waitlistCount,
  waitlistPosition,
} from "@/lib/store"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { StudentEventDetail } from "@/components/student/student-event-detail"
import { ConfirmDialog } from "@/components/confirm-dialog"

export function StudentEventPage() {
  const { state, currentUser, registerForEvent, cancelRegistration, navigate, route } = useStore()
  const [actionId, setActionId] = useState("")
  const [confirmingRegister, setConfirmingRegister] = useState(false)
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [retainedCancelledEventId, setRetainedCancelledEventId] = useState("")
  const wasPublishedRef = useRef(false)
  const eventId = useMemo(() => {
    const [, search = ""] = route.split("?")
    return new URLSearchParams(search).get("id") ?? ""
  }, [route])
  const liveEvent = useMemo(() => state.events.find((entry) => entry.id === eventId) ?? null, [eventId, state.events])

  useEffect(() => {
    setRetainedCancelledEventId("")
    wasPublishedRef.current = false
  }, [eventId])

  useEffect(() => {
    if (!liveEvent) {
      wasPublishedRef.current = false
      return
    }

    if (liveEvent.status === "PUBLISHED") {
      wasPublishedRef.current = true
      return
    }

    if (liveEvent.status === "CANCELLED" && wasPublishedRef.current) {
      setRetainedCancelledEventId(liveEvent.id)
    }
  }, [liveEvent])

  const event = useMemo(() => {
    if (liveEvent?.status === "PUBLISHED") {
      return liveEvent
    }

    if (liveEvent?.status === "CANCELLED" && retainedCancelledEventId === liveEvent.id) {
      return liveEvent
    }

    return null
  }, [liveEvent, retainedCancelledEventId])
  const registration = event && currentUser ? activeRegistration(state, event.id, currentUser.id) : undefined
  const position = registration ? waitlistPosition(state, registration) : null

  useEffect(() => {
    if (event?.status === "CANCELLED") {
      setConfirmingRegister(false)
      setConfirmingCancel(false)
    }
  }, [event?.status])

  const onRegister = async () => {
    if (!event) return
    if (event.status === "CANCELLED") {
      toast.error(`"${event.title}" was cancelled.`)
      setConfirmingRegister(false)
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
      setConfirmingRegister(false)
    }
  }

  const onCancel = async () => {
    if (!registration || !event) return

    setActionId(registration.id)
    try {
      await cancelRegistration(registration.id)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not cancel.")
    } finally {
      setActionId("")
      setConfirmingCancel(false)
    }
  }

  if (!event) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ArrowLeft />
          </EmptyMedia>
          <EmptyTitle>Event not found</EmptyTitle>
          <EmptyDescription>This event may have been removed or is no longer published.</EmptyDescription>
        </EmptyHeader>
        <Button variant="outline" onClick={() => navigate("/dashboard/browse")}>
          Back to events
        </Button>
      </Empty>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button variant="outline" onClick={() => navigate(`/dashboard/browse?event=${event.id}`)}>
          <ArrowLeft data-icon="inline-start" />
          Back to events
        </Button>
      </div>
      <StudentEventDetail
        event={event}
        confirmed={occupiedCount(state, event.id)}
        waitlist={waitlistCount(state, event.id)}
        registration={registration}
        waitlistPosition={position}
        busy={actionId === event.id || actionId === registration?.id}
        onRegister={() => setConfirmingRegister(true)}
        onCancel={() => setConfirmingCancel(true)}
        onOpenTicket={() => registration && navigate(`/dashboard/registrations/ticket?id=${registration.id}`)}
      />
      <ConfirmDialog
        open={confirmingRegister}
        onOpenChange={setConfirmingRegister}
        title={`${occupiedCount(state, event.id) >= event.capacity ? "Join waitlist" : "Register"} for "${event.title}"?`}
        description={
          occupiedCount(state, event.id) >= event.capacity
            ? "This event is full. You will be added to the waitlist if you continue."
            : "Your registration will reserve a seat if capacity is still available."
        }
        confirmLabel={actionId === event.id ? "Working..." : occupiedCount(state, event.id) >= event.capacity ? "Join waitlist" : "Register"}
        onConfirm={() => void onRegister()}
      />
      <ConfirmDialog
        open={confirmingCancel}
        onOpenChange={setConfirmingCancel}
        title={`Cancel registration for "${event.title}"?`}
        description="You will lose your current confirmed seat or waitlist position."
        confirmLabel={actionId === registration?.id ? "Cancelling..." : "Cancel registration"}
        destructive
        onConfirm={() => void onCancel()}
      />
    </div>
  )
}
