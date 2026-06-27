"use client"

import { ArrowUpRight, CalendarClock, MapPin, Users, X } from "lucide-react"
import type { Registration, SchoolEvent } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { EventImageGallery } from "@/components/events/event-image-gallery"
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EventStatusBadge } from "@/components/status-badge"
import { formatDateRange } from "@/lib/format"
import { isUrl } from "@/lib/url"
import { CapacityMeter } from "@/components/student/student-catalog"

interface OrganizerEventDetailProps {
  event: SchoolEvent
  confirmed: Registration[]
  waitlist: Registration[]
  onOpenDedicatedPage?: () => void
  onClose?: () => void
}

export function OrganizerEventDetail({
  event,
  confirmed,
  waitlist,
  onOpenDedicatedPage,
  onClose,
}: OrganizerEventDetailProps) {
  const confirmedCountValue = Math.max(confirmed.length, event.confirmedCount)
  const waitCount = waitlist.length || event.waitlistCount
  const isFull = confirmedCountValue >= event.capacity

  return (
    <Card className="overflow-hidden">
      {(onOpenDedicatedPage || onClose) && (
        <div className="flex items-center justify-end gap-2 border-b bg-card/80 px-4 py-3">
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
      )}
      <EventImageGallery images={event.images} alt={event.title} />
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <EventStatusBadge status={event.status} />
              <span className="font-mono text-xs uppercase tracking-wide text-muted-foreground">{event.category}</span>
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-pretty">{event.title}</h3>
            <p className="max-w-2xl text-sm text-muted-foreground text-pretty">{event.description}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="font-mono text-xs text-muted-foreground">
              {confirmedCountValue}/{event.capacity} confirmed - {waitCount} waitlisted
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="edit">
          <TabsList>
            <TabsTrigger value="edit">Edit Mode</TabsTrigger>
            <TabsTrigger value="student">Student Preview</TabsTrigger>
          </TabsList>
          <TabsContent value="edit" className="pt-4">
            <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
              <section className="flex flex-col gap-2">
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
                <h3 className="text-sm font-semibold">Confirmed registrations</h3>
                {confirmed.length === 0 ? (
                  <Empty className="py-6">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Users />
                      </EmptyMedia>
                      <EmptyTitle>No confirmed registrations yet</EmptyTitle>
                    </EmptyHeader>
                  </Empty>
                ) : (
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
                          <TableCell className="font-medium">{registration.userName ?? "Unknown"}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">{registration.userEmail}</TableCell>
                          <TableCell className="text-right font-mono text-xs text-muted-foreground">
                            {new Date(registration.registeredAt).toLocaleString()}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </section>

              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">Waitlist FIFO queue</h3>
                {waitlist.length === 0 ? (
                  <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">No one is waitlisted.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {waitlist.map((registration, index) => {
                      const position = registration.waitlistPosition ?? index + 1
                      return (
                        <div className="flex items-start gap-3 rounded-lg border bg-card p-3" key={registration.id}>
                          <span className="font-mono text-sm text-muted-foreground">{String(position).padStart(2, "0")}.</span>
                          <div className="min-w-0">
                            <p className="font-medium">{registration.userName ?? "Unknown"}</p>
                            <p className="truncate font-mono text-xs text-muted-foreground">{registration.userEmail}</p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            </div>
          </TabsContent>
          <TabsContent value="student" className="pt-4">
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
                <CapacityMeter confirmed={confirmedCountValue} capacity={event.capacity} waitlist={waitCount} />
              </div>
              <Button className="mt-4 w-full" disabled>
                {isFull ? "Join waitlist" : "Register"}
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
