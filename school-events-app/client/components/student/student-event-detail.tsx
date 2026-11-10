"use client"

import { AlertTriangle, ArrowUpRight, CalendarClock, MapPin, X } from "lucide-react"
import type { Registration, SchoolEvent } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { EventImageGallery } from "@/components/events/event-image-gallery"
import { EventStatusBadge, RegistrationStatusBadge } from "@/components/status-badge"
import { ExpandingActionButton } from "@/components/ui/expanding-action-button"
import { formatDateRange } from "@/lib/format"
import { isUrl } from "@/lib/url"
import { CapacityMeter } from "@/components/student/student-catalog"
import { cn } from "@/lib/utils"

interface StudentEventDetailProps {
  event: SchoolEvent
  confirmed: number
  waitlist: number
  registration?: Registration
  waitlistPosition?: number | null
  busy: boolean
  onRegister: () => void
  onCancel: () => void
  onOpenTicket?: () => void
  onOpenDedicatedPage?: () => void
  onClose?: () => void
}

export function StudentEventDetail({
  event,
  confirmed,
  waitlist,
  registration,
  waitlistPosition,
  busy,
  onRegister,
  onCancel,
  onOpenTicket,
  onOpenDedicatedPage,
  onClose,
}: StudentEventDetailProps) {
  const isFull = confirmed >= event.capacity
  const isCancelled = event.status === "CANCELLED"
  const isAttended = registration?.status === "ATTENDED"
  const canOpenTicket = registration?.status === "CONFIRMED" || registration?.status === "ATTENDED"

  return (
    <Card className={cn("gap-0 overflow-hidden pt-0", isCancelled && "border-destructive/50 bg-destructive/5")}>
      <EventImageGallery images={event.images} alt={event.title} />
      <CardHeader className="pt-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs uppercase tracking-wide text-muted-foreground">{event.category}</span>
              {isCancelled && <EventStatusBadge status={event.status} />}
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-pretty">{event.title}</h3>
            <p className="max-w-2xl text-sm text-muted-foreground text-pretty">
              {event.description || "No description provided."}
            </p>
          </div>
          {(onOpenDedicatedPage || onClose) && (
            <div className="flex shrink-0 items-start gap-2">
              {onOpenDedicatedPage && (
                <ExpandingActionButton icon={<ArrowUpRight className="size-4" />} label="Open page" onClick={onOpenDedicatedPage} />
              )}
              {onClose && (
                <ExpandingActionButton icon={<X className="size-4" />} label="Close preview" onClick={onClose} />
              )}
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {isCancelled && (
          <div className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div className="flex flex-col gap-1">
              <span className="font-semibold uppercase tracking-[0.18em]">Cancelled</span>
              <p className="text-sm leading-relaxed text-destructive/90">
                This event was cancelled while you were viewing it. Registration actions are now locked.
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2 text-sm">
          <span className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <CalendarClock className="size-3.5" />
            {formatDateRange(event.startsAt, event.endsAt)}
          </span>
          <span className="flex items-center gap-2 text-muted-foreground">
            <MapPin className="size-3.5" />
            {isUrl(event.location) ? "Online event" : event.location || "Location TBD"}
          </span>
        </div>

        <CapacityMeter confirmed={confirmed} capacity={event.capacity} waitlist={waitlist} />

        {registration ? (
          <div className="flex flex-col items-start gap-3 rounded-lg border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <RegistrationStatusBadge status={registration.status} />
              {waitlistPosition && (
                <span className="font-mono text-xs text-muted-foreground">#{waitlistPosition} in line</span>
              )}
            </div>
            {isAttended && (
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-sm font-medium text-cyan-100">
                Checked In - Enjoy the Event!
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {canOpenTicket && onOpenTicket && (
                <Button onClick={onOpenTicket} className="w-fit justify-center px-6">
                  {isAttended ? "View confirmation" : "Open ticket"}
                </Button>
              )}
              {!isAttended && (
                <Button
                  variant="outline"
                  onClick={onCancel}
                  disabled={busy || isCancelled}
                  className="w-fit justify-center px-6"
                >
                  {isCancelled ? "Registration locked" : busy ? "Cancelling..." : "Cancel registration"}
                </Button>
              )}
            </div>
          </div>
        ) : (
          <Button onClick={onRegister} disabled={busy || isCancelled} className="w-fit justify-center px-6">
            {isCancelled ? "Cancelled" : busy ? "Working..." : isFull ? "Join waitlist" : "Register"}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
