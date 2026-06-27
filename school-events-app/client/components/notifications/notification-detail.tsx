"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowLeft, Bell } from "lucide-react"
import { fetchNotificationById } from "@/lib/api"
import { formatTimeAgo } from "@/lib/format"
import { useStore } from "@/lib/store"
import type { NotificationMessage } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"

const TYPE_LABEL: Record<string, string> = {
  RegistrationConfirmed: "Registration confirmed",
  RegistrationWaitlisted: "Waitlisted",
  RegistrationCancelled: "Registration cancelled",
  WaitlistPromoted: "Waitlist promoted",
  EventPublished: "Event published",
  EventCancelled: "Event cancelled",
  EventReminder: "Event reminder",
  OrganizerMilestone: "Milestone",
  OrganizerStatsDigest: "Stats digest",
  UserRoleDemoted: "Security update",
  WaitlistPositionChanged: "Waitlist position",
}

export function NotificationDetailPage() {
  const { auth, route, navigate, state, markNotificationRead } = useStore()
  const [notification, setNotification] = useState<NotificationMessage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const notificationId = useMemo(() => {
    const [, search = ""] = route.split("?")
    return new URLSearchParams(search).get("id") ?? ""
  }, [route])

  useEffect(() => {
    if (!notificationId) {
      setLoading(false)
      setError("Notification not found.")
      return
    }

    const cached = state.notifications.find((entry) => entry.id === notificationId)
    if (cached) {
      setNotification(cached)
      setLoading(false)
      if (!cached.readAt) {
        void markNotificationRead(notificationId)
      }
      return
    }

    let cancelled = false
    setLoading(true)
    setError("")

    void fetchNotificationById(auth, notificationId)
      .then((entry) => {
        if (cancelled) return
        setNotification(entry)
        if (!entry.readAt) {
          void markNotificationRead(notificationId)
        }
      })
      .catch(() => {
        if (cancelled) return
        setError("Notification not found.")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [auth, markNotificationRead, notificationId, state.notifications])

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading notification...</p>
  }

  if (error || !notification) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Bell />
          </EmptyMedia>
          <EmptyTitle>Notification not found</EmptyTitle>
          <EmptyDescription>{error || "This notification may have been removed."}</EmptyDescription>
        </EmptyHeader>
        <Button variant="outline" onClick={() => navigate("/dashboard/activity")}>
          <ArrowLeft data-icon="inline-start" />
          Back to notifications
        </Button>
      </Empty>
    )
  }

  const eventId = useMemo(() => {
    const payload = notification.payload
    const direct = payload.eventId
    const nested = payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)
      ? (payload.data as Record<string, unknown>).eventId
      : undefined
    return typeof direct === "string" ? direct : typeof nested === "string" ? nested : null
  }, [notification.payload])

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate("/dashboard/activity")}>
          <ArrowLeft data-icon="inline-start" />
          Back
        </Button>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold tracking-tight text-pretty">{notification.subject}</h2>
                <Badge variant="outline">{TYPE_LABEL[notification.type] ?? notification.type}</Badge>
              </div>
              <p className="font-mono text-xs text-muted-foreground">{formatTimeAgo(notification.createdAt)}</p>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-pretty">{notification.body}</p>
          {eventId && (
            <Button variant="outline" size="sm" onClick={() => navigate(`/dashboard/browse/event?id=${eventId}`)}>
              View event
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
