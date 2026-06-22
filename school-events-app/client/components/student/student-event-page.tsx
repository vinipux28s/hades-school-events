"use client"

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { ArrowLeft } from "lucide-react"
import {
  ApiError,
  activeRegistration,
  confirmedCount,
  useStore,
  waitlistFor,
  waitlistPosition,
} from "@/lib/store"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { StudentEventDetail } from "@/components/student/student-event-detail"

export function StudentEventPage() {
  const { state, currentUser, registerForEvent, cancelRegistration, navigate, route } = useStore()
  const [actionId, setActionId] = useState("")
  const eventId = useMemo(() => {
    const [, search = ""] = route.split("?")
    return new URLSearchParams(search).get("id") ?? ""
  }, [route])
  const event = useMemo(
    () => state.events.find((entry) => entry.id === eventId && entry.status === "PUBLISHED") ?? null,
    [eventId, state.events],
  )
  const registration = event && currentUser ? activeRegistration(state, event.id, currentUser.id) : undefined
  const position = registration ? waitlistPosition(state, registration) : null

  const onRegister = async () => {
    if (!event) return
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
    }
  }

  const onCancel = async () => {
    if (!registration || !event) return

    setActionId(registration.id)
    try {
      await cancelRegistration(registration.id)
      toast.success(`Registration for "${event.title}" cancelled.`)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not cancel.")
    } finally {
      setActionId("")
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
        confirmed={confirmedCount(state, event.id)}
        waitlist={waitlistFor(state, event.id).length || event.waitlistCount}
        registration={registration}
        waitlistPosition={position}
        busy={actionId === event.id || actionId === registration?.id}
        onRegister={() => void onRegister()}
        onCancel={() => void onCancel()}
      />
    </div>
  )
}
