"use client"

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { CalendarClock, ChevronRight, MapPin, Ticket } from "lucide-react"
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
            <Card key={reg.id} className="overflow-hidden">
              <CardContent className="flex max-h-[110px] items-center gap-3 px-4 py-3 sm:max-h-none sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate font-medium">{event.title}</h3>
                    <RegistrationStatusBadge status={reg.status} />
                    {position && (
                      <span className="font-mono text-xs text-muted-foreground">
                        Position #{position}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-col gap-1 text-xs text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-1">
                    <span className="flex items-center gap-1.5 font-mono whitespace-normal break-words">
                      <CalendarClock className="size-3.5 shrink-0" />
                      {event.startsAt && event.endsAt ? formatDateRange(event.startsAt, event.endsAt) : "Time TBA"}
                    </span>
                    <span className="hidden items-center gap-1.5 whitespace-normal break-words sm:flex">
                      <MapPin className="size-3.5 shrink-0" />
                      {isUrl(event.location) ? "Online event" : event.location || "Location TBD"}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="hidden sm:inline-flex"
                    onClick={() => setCancellingRegistration({ id: reg.id, title: event.title })}
                    disabled={actionId === reg.id}
                  >
                    {actionId === reg.id ? "Cancelling..." : "Cancel registration"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="sm:hidden"
                    onClick={() => setCancellingRegistration({ id: reg.id, title: event.title })}
                    disabled={actionId === reg.id}
                  >
                    <ChevronRight className="size-4" />
                    <span className="sr-only">Manage registration</span>
                  </Button>
                </div>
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
