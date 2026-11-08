"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowLeft, ArrowUpRight, Bell } from "lucide-react"
import { fetchNotificationById } from "@/lib/api"
import { formatTimeAgo } from "@/lib/format"
import { useStore } from "@/lib/store"
import type { NotificationMessage } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { getNotificationPresentation } from "@/components/notifications/notification-presentation"
import { cn } from "@/lib/utils"

export function NotificationDetailPage() {
  const { auth, route, navigate, state, markNotificationRead } = useStore()
  const [notification, setNotification] = useState<NotificationMessage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const notificationId = useMemo(() => {
    const [, search = ""] = route.split("?")
    return new URLSearchParams(search).get("id") ?? ""
  }, [route])

  const eventId = useMemo(() => {
    const payload = notification?.payload
    if (!payload) {
      return null
    }

    const direct = payload.eventId
    const nested =
      payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>).eventId
        : undefined

    return typeof direct === "string" ? direct : typeof nested === "string" ? nested : null
  }, [notification])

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

  const presentation = getNotificationPresentation(notification.type)
  const Icon = presentation.icon

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate("/dashboard/activity")}>
          <ArrowLeft data-icon="inline-start" />
          Back
        </Button>
      </div>

      <Card className="relative overflow-hidden border-border/70 bg-card/95">
        <span className={cn("absolute inset-y-0 left-0 w-1.5", presentation.accentClassName)} aria-hidden="true" />
        <CardContent className="flex flex-col gap-6 px-6 py-6 pl-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-4">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-background/70 shadow-sm">
                <Icon className={cn("size-5", presentation.iconClassName)} />
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-semibold tracking-tight text-pretty">{notification.subject}</h2>
                  <Badge
                    variant="outline"
                    className={cn("font-mono text-[0.68rem] uppercase tracking-[0.18em]", presentation.badgeClassName)}
                  >
                    {presentation.label}
                  </Badge>
                </div>
                <p className="font-mono text-[0.72rem] uppercase tracking-[0.18em] text-muted-foreground">
                  {formatTimeAgo(notification.createdAt)}
                </p>
              </div>
            </div>
          </div>
          <p className="max-w-4xl text-[0.98rem] leading-7 text-muted-foreground text-pretty">{notification.body}</p>
          <div className="flex justify-end">
            {eventId && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 rounded-full px-4 transition hover:-translate-y-0.5"
                onClick={() => navigate(`/dashboard/browse/event?id=${eventId}`)}
              >
                View event
                <ArrowUpRight className="size-3.5" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
