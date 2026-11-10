"use client"

import { CalendarClock, Eye, MapPin } from "lucide-react"
import { occupiedCount, useStore, waitlistCount } from "@/lib/store"
import type { SchoolEvent } from "@/lib/types"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { EventImageGallery } from "@/components/events/event-image-gallery"
import { CapacityMeter } from "@/components/student/student-catalog"
import { formatDateRange } from "@/lib/format"
import { isUrl } from "@/lib/url"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  event: SchoolEvent
}

export function StudentPreviewDialog({ open, onOpenChange, event }: Props) {
  const { state } = useStore()
  const confirmed = occupiedCount(state, event.id)
  const waitCount = waitlistCount(state, event.id)
  const isFull = confirmed >= event.capacity

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="size-4 text-muted-foreground" />
            Student preview
          </DialogTitle>
          <DialogDescription>This is how the event appears to students.</DialogDescription>
        </DialogHeader>

        {event.status === "DRAFT" && (
          <Alert>
            <AlertTitle>Not published yet</AlertTitle>
            <AlertDescription>
              Students cannot see or register for this event until you publish it.
            </AlertDescription>
          </Alert>
        )}

        <div className="rounded-lg border bg-card p-4">
          <EventImageGallery images={event.images} alt={event.title} />
          <h3 className="mt-4 text-lg font-semibold leading-snug text-pretty">{event.title}</h3>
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
            <CapacityMeter confirmed={confirmed} capacity={event.capacity} waitlist={waitCount} />
          </div>

          <Button className="mt-4 w-full" disabled>
            {isFull ? "Join waitlist" : "Register"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
