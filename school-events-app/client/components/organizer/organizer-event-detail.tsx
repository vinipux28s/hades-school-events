"use client"

import { useDeferredValue, useMemo, useState, type ReactNode } from "react"
import { ArrowUpRight, CalendarClock, Eye, MapPin, QrCode, Search, ShieldCheck, Users, X } from "lucide-react"
import type { Registration, SchoolEvent } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { EventImageGallery } from "@/components/events/event-image-gallery"
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EventStatusBadge, RegistrationStatusBadge } from "@/components/status-badge"
import { ExpandingActionButton } from "@/components/ui/expanding-action-button"
import { formatDateRange } from "@/lib/format"
import { isUrl } from "@/lib/url"
import { CapacityMeter } from "@/components/student/student-catalog"

interface OrganizerEventDetailProps {
  event: SchoolEvent
  roster: Registration[]
  waitlist: Registration[]
  onOpenDedicatedPage?: () => void
  onClose?: () => void
  onOpenStudentPreview?: () => void
  onStartCheckIn?: () => void
  onOpenScanner?: () => void
  onCheckInRegistration?: (registrationId: string) => void
  startCheckInBusy?: boolean
  activeCheckInRegistrationId?: string
  actionSlot?: ReactNode
}

export function OrganizerEventDetail({
  event,
  roster,
  waitlist,
  onOpenDedicatedPage,
  onClose,
  onOpenStudentPreview,
  onStartCheckIn,
  onOpenScanner,
  onCheckInRegistration,
  startCheckInBusy = false,
  activeCheckInRegistrationId = "",
  actionSlot,
}: OrganizerEventDetailProps) {
  const [search, setSearch] = useState("")
  const deferredSearch = useDeferredValue(search)
  const attended = event.attendedCount
  const occupied = event.confirmedCount + event.attendedCount

  const filteredRoster = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase()
    if (!query) return roster

    return roster.filter((registration) =>
      [registration.userName ?? "", registration.userEmail ?? ""].some((value) => value.toLowerCase().includes(query)),
    )
  }, [deferredSearch, roster])

  return (
    <Card className="gap-0 overflow-hidden pt-0">
      <EventImageGallery images={event.images} alt={event.title} />
      <CardHeader className="pt-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <EventStatusBadge status={event.status} />
              <span className="font-mono text-xs uppercase tracking-wide text-muted-foreground">{event.category}</span>
              {event.isCheckInOpen && (
                <Badge variant="outline" className="border-cyan-500/25 bg-cyan-500/10 font-mono text-[0.7rem] uppercase tracking-wide text-cyan-300">
                  Check-in live
                </Badge>
              )}
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-pretty">{event.title}</h3>
            <p className="max-w-2xl break-words text-sm text-muted-foreground text-pretty">{event.description}</p>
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
        {actionSlot && <div className="flex flex-wrap items-center gap-2 pt-4">{actionSlot}</div>}
      </CardHeader>
      <CardContent className="pt-0">
        <div className="max-h-[34rem] space-y-4 overflow-y-auto pr-2 app-scrollbar">
          <div className="rounded-xl border bg-card/60 p-4">
            <div className="flex flex-col gap-2 text-sm">
              <span className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground whitespace-normal break-words">
                <CalendarClock className="size-3.5" />
                {formatDateRange(event.startsAt, event.endsAt)}
              </span>
              <span className="flex flex-wrap items-center gap-2 text-muted-foreground whitespace-normal break-words">
                <MapPin className="size-3.5" />
                {isUrl(event.location) ? "Online event" : event.location || "Location TBD"}
              </span>
            </div>
            <div className="mt-4">
              <CapacityMeter confirmed={occupied} capacity={event.capacity} waitlist={event.waitlistCount} />
            </div>
          </div>

          <section className="rounded-xl border bg-card/60 p-4">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-cyan-300" />
                  <h3 className="text-sm font-semibold">Check-in console</h3>
                </div>
                <p className="text-sm text-muted-foreground">
                  Open check-in for the event, scan rotating tickets, or mark confirmed students as attended manually.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  onClick={onStartCheckIn}
                  disabled={event.isCheckInOpen || startCheckInBusy || event.status !== "PUBLISHED"}
                >
                  <ShieldCheck data-icon="inline-start" />
                  {event.isCheckInOpen ? "Check-in live" : startCheckInBusy ? "Opening..." : "Start check-in"}
                </Button>
                <Button variant="outline" size="sm" onClick={onOpenScanner} disabled={!event.isCheckInOpen || event.status !== "PUBLISHED"}>
                  <QrCode data-icon="inline-start" />
                  Scan QR Code Ticket
                </Button>
                <Badge variant="outline" className="font-mono text-[0.7rem] uppercase tracking-wide">
                  {event.isCheckInOpen ? "Organizer gate open" : "Organizer gate closed"}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{event.confirmedCount} confirmed</span>
                <span>{attended} attended</span>
                <span>{event.waitlistCount} waitlisted</span>
              </div>
            </div>
          </section>

          <div className="flex flex-col gap-4">
            <section className="flex flex-col gap-3">
              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">Check-in roster</h3>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search by student name or email"
                    className="pl-9"
                  />
                </div>
              </div>

              {filteredRoster.length === 0 ? (
                <Empty className="rounded-xl border bg-card/60 py-6">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Users />
                    </EmptyMedia>
                    <EmptyTitle>{roster.length === 0 ? "No registrations ready for check-in" : "No search matches"}</EmptyTitle>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="rounded-xl border bg-card/60">
                  <div className="hidden max-h-[22rem] overflow-x-auto overflow-y-auto app-scrollbar md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-10">#</TableHead>
                          <TableHead>Name</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Registered</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredRoster.map((registration, index) => {
                          const canCheckIn = registration.status === "CONFIRMED"
                          return (
                            <TableRow key={registration.id}>
                              <TableCell className="font-mono text-muted-foreground">{String(index + 1).padStart(2, "0")}.</TableCell>
                              <TableCell className="max-w-44 truncate font-medium" title={registration.userName ?? "Unknown"}>
                                {registration.userName ?? "Unknown"}
                              </TableCell>
                              <TableCell className="max-w-52 truncate font-mono text-xs text-muted-foreground" title={registration.userEmail}>
                                {registration.userEmail}
                              </TableCell>
                              <TableCell>
                                <RegistrationStatusBadge status={registration.status} />
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs text-muted-foreground">
                                {new Date(registration.registeredAt).toLocaleString()}
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  size="sm"
                                  variant={canCheckIn ? "default" : "outline"}
                                  onClick={() => onCheckInRegistration?.(registration.id)}
                                  disabled={!event.isCheckInOpen || !canCheckIn || activeCheckInRegistrationId === registration.id}
                                >
                                  {registration.status === "ATTENDED"
                                    ? "Checked in"
                                    : activeCheckInRegistrationId === registration.id
                                      ? "Checking..."
                                      : "Check In"}
                                </Button>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  </div>
                  <div className="flex max-h-[22rem] flex-col gap-2 overflow-y-auto p-3 app-scrollbar md:hidden">
                    {filteredRoster.map((registration, index) => {
                      const canCheckIn = registration.status === "CONFIRMED"
                      return (
                        <div key={registration.id} className="rounded-lg border bg-background/70 p-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="break-words font-medium">{registration.userName ?? "Unknown"}</p>
                              <p className="break-all font-mono text-xs text-muted-foreground">{registration.userEmail}</p>
                            </div>
                            <span className="font-mono text-xs text-muted-foreground">{String(index + 1).padStart(2, "0")}.</span>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <RegistrationStatusBadge status={registration.status} />
                            <Button
                              size="sm"
                              variant={canCheckIn ? "default" : "outline"}
                              onClick={() => onCheckInRegistration?.(registration.id)}
                              disabled={!event.isCheckInOpen || !canCheckIn || activeCheckInRegistrationId === registration.id}
                            >
                              {registration.status === "ATTENDED"
                                ? "Checked in"
                                : activeCheckInRegistrationId === registration.id
                                  ? "Checking..."
                                  : "Check In"}
                            </Button>
                          </div>
                          <p className="mt-2 font-mono text-[0.7rem] text-muted-foreground">
                            {new Date(registration.registeredAt).toLocaleString()}
                          </p>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </section>

            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Waitlist FIFO queue</h3>
              {waitlist.length === 0 ? (
                <p className="rounded-xl border bg-card/60 p-4 text-sm text-muted-foreground">No one is waitlisted.</p>
              ) : (
                <div className="flex max-h-[22rem] flex-col gap-2 overflow-y-auto app-scrollbar">
                  {waitlist.map((registration, index) => {
                    const position = registration.waitlistPosition ?? index + 1
                    return (
                      <div className="flex items-start gap-3 rounded-xl border bg-card/60 p-3" key={registration.id}>
                        <span className="font-mono text-sm text-muted-foreground">{String(position).padStart(2, "0")}.</span>
                        <div className="min-w-0">
                          <p className="break-words font-medium" title={registration.userName ?? "Unknown"}>{registration.userName ?? "Unknown"}</p>
                          <p className="break-all font-mono text-xs text-muted-foreground" title={registration.userEmail}>{registration.userEmail}</p>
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
