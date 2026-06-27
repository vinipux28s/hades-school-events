"use client"

import { ArrowUpRight, CalendarClock, MapPin, X } from "lucide-react"
import type { Registration, SchoolEvent } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { EventImageGallery } from "@/components/events/event-image-gallery"
import { EventStatusBadge, RegistrationStatusBadge } from "@/components/status-badge"
import { formatDateRange } from "@/lib/format"
import { isUrl } from "@/lib/url"
import { CapacityMeter } from "@/components/student/student-catalog"

interface StudentEventDetailProps {
  event: SchoolEvent
  confirmed: number
  waitlist: number
  registration?: Registration
  waitlistPosition?: number | null
  busy: boolean
  onRegister: () => void
  onCancel: () => void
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
  onOpenDedicatedPage,
  onClose,
}: StudentEventDetailProps) {
  const isFull = confirmed >= event.capacity

  return (
    <Card className="overflow-hidden">
      <EventImageGallery images={event.images} alt={event.title} />
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <EventStatusBadge status={event.status} />
              <span className="font-mono text-xs uppercase tracking-wide text-muted-foreground">{event.category}</span>
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-pretty">{event.title}</h3>
            <p className="max-w-2xl text-sm text-muted-foreground text-pretty">
              {event.description || "No description provided."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="font-mono text-xs text-muted-foreground">
              {confirmed}/{event.capacity} confirmed - {waitlist} waitlisted
            </div>
            {onOpenDedicatedPage && (
              <Button variant="outline" size="sm" onClick={onOpenDedicatedPage}>
                <ArrowUpRight data-icon="inline-start" />
                Open page
              </Button>
            )}
            {onClose && (
              <Button variant="outline" size="sm" onClick={onClose} aria-label="Close event preview">
                <X data-icon="inline-start" className="size-4" />
                Close preview
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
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
          <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <RegistrationStatusBadge status={registration.status} />
              {waitlistPosition && (
                <span className="font-mono text-xs text-muted-foreground">#{waitlistPosition} in line</span>
              )}
            </div>
            <Button variant="outline" onClick={onCancel} disabled={busy}>
              {busy ? "Cancelling..." : "Cancel registration"}
            </Button>
          </div>
        ) : (
          <Button onClick={onRegister} disabled={busy}>
            {busy ? "Working..." : isFull ? "Join waitlist" : "Register"}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
