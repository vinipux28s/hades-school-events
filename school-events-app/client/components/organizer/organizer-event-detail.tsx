"use client"

import type { ReactNode } from "react"
import { ArrowUpRight, CalendarClock, Eye, MapPin, Users, X } from "lucide-react"
import type { Registration, SchoolEvent } from "@/lib/types"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { EventImageGallery } from "@/components/events/event-image-gallery"
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EventStatusBadge } from "@/components/status-badge"
import { ExpandingActionButton } from "@/components/ui/expanding-action-button"
import { formatDateRange } from "@/lib/format"
import { isUrl } from "@/lib/url"
import { CapacityMeter } from "@/components/student/student-catalog"

interface OrganizerEventDetailProps {
  event: SchoolEvent
  confirmed: Registration[]
  waitlist: Registration[]
  onOpenDedicatedPage?: () => void
  onClose?: () => void
  onOpenStudentPreview?: () => void
  actionSlot?: ReactNode
}

export function OrganizerEventDetail({
  event,
  confirmed,
  waitlist,
  onOpenDedicatedPage,
  onClose,
  onOpenStudentPreview,
  actionSlot,
}: OrganizerEventDetailProps) {
  const confirmedCountValue = Math.max(confirmed.length, event.confirmedCount)
  const waitCount = waitlist.length || event.waitlistCount

  return (
    <Card className="overflow-hidden">
      <EventImageGallery images={event.images} alt={event.title} />
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-center gap-2">
              <EventStatusBadge status={event.status} />
              <span className="font-mono text-xs uppercase tracking-wide text-muted-foreground">{event.category}</span>
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-pretty">{event.title}</h3>
            <p className="max-w-2xl text-sm text-muted-foreground text-pretty">{event.description}</p>
          </div>
          {(onOpenDedicatedPage || onOpenStudentPreview || onClose) && (
            <div className="flex shrink-0 items-start gap-2">
              {onOpenDedicatedPage && (
                <ExpandingActionButton icon={<ArrowUpRight className="size-4" />} label="Open page" onClick={onOpenDedicatedPage} />
              )}
              {onOpenStudentPreview && (
                <ExpandingActionButton icon={<Eye className="size-4" />} label="Student preview" onClick={onOpenStudentPreview} />
              )}
              {onClose && (
                <ExpandingActionButton icon={<X className="size-4" />} label="Close preview" onClick={onClose} />
              )}
            </div>
          )}
        </div>
        {actionSlot && <div className="flex flex-wrap gap-2 pt-4">{actionSlot}</div>}
      </CardHeader>
      <CardContent className="pt-0">
        <div className="max-h-[34rem] space-y-4 overflow-y-auto pr-2 app-scrollbar">
          <div className="rounded-xl border bg-card/60 p-4">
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
            <div className="mt-4">
              <CapacityMeter confirmed={confirmedCountValue} capacity={event.capacity} waitlist={waitCount} />
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Confirmed registrations</h3>
              {confirmed.length === 0 ? (
                <Empty className="rounded-xl border bg-card/60 py-6">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Users />
                    </EmptyMedia>
                    <EmptyTitle>No confirmed registrations yet</EmptyTitle>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="overflow-x-auto rounded-xl border bg-card/60 app-scrollbar">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">#</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead className="text-right">Registered</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {confirmed.map((registration, index) => (
                        <TableRow key={registration.id}>
                          <TableCell className="font-mono text-muted-foreground">{String(index + 1).padStart(2, "0")}.</TableCell>
                          <TableCell className="max-w-44 truncate font-medium" title={registration.userName ?? "Unknown"}>
                            {registration.userName ?? "Unknown"}
                          </TableCell>
                          <TableCell className="max-w-52 truncate font-mono text-xs text-muted-foreground" title={registration.userEmail}>
                            {registration.userEmail}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs text-muted-foreground">
                            {new Date(registration.registeredAt).toLocaleString()}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </section>

            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Waitlist FIFO queue</h3>
              {waitlist.length === 0 ? (
                <p className="rounded-xl border bg-card/60 p-4 text-sm text-muted-foreground">No one is waitlisted.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {waitlist.map((registration, index) => {
                    const position = registration.waitlistPosition ?? index + 1
                    return (
                      <div className="flex items-start gap-3 rounded-xl border bg-card/60 p-3" key={registration.id}>
                        <span className="font-mono text-sm text-muted-foreground">{String(position).padStart(2, "0")}.</span>
                        <div className="min-w-0">
                          <p className="truncate font-medium" title={registration.userName ?? "Unknown"}>{registration.userName ?? "Unknown"}</p>
                          <p className="truncate font-mono text-xs text-muted-foreground" title={registration.userEmail}>{registration.userEmail}</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
