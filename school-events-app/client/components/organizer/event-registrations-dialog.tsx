"use client"

import { useEffect } from "react"
import { confirmedFor, useStore, waitlistFor } from "@/lib/store"
import type { SchoolEvent } from "@/lib/types"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Users } from "lucide-react"
import { formatDateTime } from "@/lib/format"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  event: SchoolEvent
}

export function EventRegistrationsDialog({ open, onOpenChange, event }: Props) {
  const { state, loadOrganizerCollections } = useStore()
  const confirmed = confirmedFor(state, event.id)
  const waitlist = waitlistFor(state, event.id)

  const userOf = (id: string) => state.users.find((u) => u.id === id)

  useEffect(() => {
    if (!open) return

    void loadOrganizerCollections(event.id).catch(() => undefined)
    const intervalId = window.setInterval(() => {
      void loadOrganizerCollections(event.id).catch(() => undefined)
    }, 5000)

    return () => window.clearInterval(intervalId)
  }, [event.id, loadOrganizerCollections, open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-pretty">{event.title}</DialogTitle>
          <DialogDescription>
            {confirmed.length} / {event.capacity} confirmed · {waitlist.length} waitlisted
          </DialogDescription>
        </DialogHeader>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Confirmed</h3>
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
                {confirmed.map((r, i) => {
                  const u = userOf(r.userId)
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-muted-foreground">{String(i + 1).padStart(2, "0")}.</TableCell>
                      <TableCell className="font-medium">{r.userName ?? u?.name ?? "Unknown"}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {r.userEmail ?? u?.email}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground">
                        {formatDateTime(r.registeredAt)}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Waitlist (FIFO order)</h3>
          {waitlist.length === 0 ? (
            <p className="text-sm text-muted-foreground">No one is waitlisted.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Position</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead className="text-right">Joined</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {waitlist.map((r, i) => {
                  const u = userOf(r.userId)
                  const position = r.waitlistPosition ?? i + 1
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono">{String(position).padStart(2, "0")}.</TableCell>
                      <TableCell className="font-medium">{r.userName ?? u?.name ?? "Unknown"}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {r.userEmail ?? u?.email}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground">
                        {formatDateTime(r.registeredAt)}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </section>
      </DialogContent>
    </Dialog>
  )
}
