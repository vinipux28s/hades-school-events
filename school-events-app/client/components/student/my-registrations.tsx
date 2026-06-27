"use client"

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { CalendarClock, MapPin, Ticket } from "lucide-react"
import { ApiError, useStore, waitlistPosition } from "@/lib/store"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { RegistrationStatusBadge } from "@/components/status-badge"
import { formatDateRange } from "@/lib/format"
import { isUrl } from "@/lib/url"
import { ConfirmDialog } from "@/components/confirm-dialog"

export function MyRegistrations() {
  const { state, currentUser, cancelRegistration } = useStore()
  const [actionId, setActionId] = useState("")
  const [cancellingRegistration, setCancellingRegistration] = useState<{ id: string; title: string } | null>(null)

  const rows = useMemo(() => {
    if (!currentUser) return []
    return state.registrations
      .filter((r) => r.userId === currentUser.id && r.status !== "CANCELLED")
      .map((r) => ({
        reg: r,
        event: state.events.find((e) => e.id === r.eventId) ?? {
          id: r.eventId,
          organizerId: "",
          title: r.eventTitle ?? "Registered event",
          description: "",
          category: "General",
          startsAt: r.startsAt ?? "",
          endsAt: r.endsAt ?? "",
          location: r.location ?? "",
          capacity: 0,
          status: "PUBLISHED" as const,
          createdAt: "",
          updatedAt: "",
          confirmedCount: 0,
          waitlistCount: 0,
        },
        position: waitlistPosition(state, r),
      }))
      .sort((a, b) => (a.event.startsAt > b.event.startsAt ? 1 : -1))
  }, [state, currentUser])

  if (!currentUser) return null

  const onCancel = async (id: string, title: string) => {
    setActionId(id)
    try {
      await cancelRegistration(id)
      toast.success(`Registration for "${title}" cancelled.`)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not cancel.")
    } finally {
      setActionId("")
      setCancellingRegistration(null)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold tracking-tight">My registrations</h2>
        <p className="text-sm text-muted-foreground">
          Your confirmed seats and waitlist positions. Cancelling a confirmed seat promotes the next
          person in line.
        </p>
      </div>

      {rows.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Ticket />
            </EmptyMedia>
            <EmptyTitle>No active registrations</EmptyTitle>
            <EmptyDescription>Register for an event to see it listed here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map(({ reg, event, position }) => (
            <Card key={reg.id}>
              <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <h3 className="font-medium">{event.title}</h3>
                    <RegistrationStatusBadge status={reg.status} />
                    {position && (
                      <span className="font-mono text-xs text-muted-foreground">
                        Position #{position}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5 font-mono">
                      <CalendarClock className="size-3.5" />
                      {event.startsAt && event.endsAt ? formatDateRange(event.startsAt, event.endsAt) : "Time TBA"}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <MapPin className="size-3.5" />
                      {isUrl(event.location) ? "Online event" : event.location || "Location TBD"}
                    </span>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCancellingRegistration({ id: reg.id, title: event.title })}
                  disabled={actionId === reg.id}
                >
                  {actionId === reg.id ? "Cancelling..." : "Cancel registration"}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {cancellingRegistration && (
        <ConfirmDialog
          open={Boolean(cancellingRegistration)}
          onOpenChange={(open) => !open && setCancellingRegistration(null)}
          title={`Cancel registration for "${cancellingRegistration.title}"?`}
          description="You will lose your current confirmed seat or waitlist position."
          confirmLabel={actionId === cancellingRegistration.id ? "Cancelling..." : "Cancel registration"}
          destructive
          onConfirm={() => void onCancel(cancellingRegistration.id, cancellingRegistration.title)}
        />
      )}
    </div>
  )
}
