"use client"

import { useEffect, useMemo, useState } from "react"
import type React from "react"
import { Bell, Check, CheckCheck, Mail, Radio, Save, ShieldAlert } from "lucide-react"
import { useStore } from "@/lib/store"
import type { NotificationMessage, NotificationPreferences } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { formatTimeAgo } from "@/lib/format"
import { cn } from "@/lib/utils"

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

const REMINDER_CHOICES = [24, 2, 1]

export function ActivityCenter() {
  const {
    currentUser,
    state,
    notificationStatus,
    notificationLatencyMs,
    notificationPreferences,
    updateNotificationPreferences,
    markAllNotificationsRead,
    navigate,
  } = useStore()
  const [draft, setDraft] = useState<NotificationPreferences | null>(notificationPreferences)
  const [saving, setSaving] = useState(false)
  const [markingAll, setMarkingAll] = useState(false)
  const isOrganizer = currentUser?.role === "organizer" || currentUser?.role === "superadmin"

  useEffect(() => setDraft(notificationPreferences), [notificationPreferences])

  const notifications = useMemo(() => state.notifications.slice(0, 50), [state.notifications])
  const unreadCount = useMemo(() => state.notifications.filter((n) => !n.readAt).length, [state.notifications])

  const savePreferences = async () => {
    if (!draft) return
    setSaving(true)
    try {
      await updateNotificationPreferences(draft)
    } finally {
      setSaving(false)
    }
  }

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return
    setMarkingAll(true)
    try {
      await markAllNotificationsRead()
    } finally {
      setMarkingAll(false)
    }
  }

  if (!currentUser) return null

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-xl font-semibold tracking-tight">Notifications</h2>
        {unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={() => void handleMarkAllRead()} disabled={markingAll}>
            <CheckCheck data-icon="inline-start" />
            {markingAll ? "Marking..." : "Mark all as read"}
          </Button>
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_1.4fr]">
        <ConnectionPanel status={notificationStatus} latencyMs={notificationLatencyMs} count={unreadCount} />
        {draft && (
          <PreferencesPanel
            draft={draft}
            isOrganizer={isOrganizer}
            saving={saving}
            onChange={setDraft}
            onSave={savePreferences}
          />
        )}
      </div>

      {notifications.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Bell />
            </EmptyMedia>
            <EmptyTitle>No notifications yet</EmptyTitle>
            <EmptyDescription>Delivered messages will appear here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-col gap-2">
          {notifications.map((notification) => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              onOpen={() => navigate(`/dashboard/activity/notification?id=${notification.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function NotificationItem({
  notification,
  onOpen,
}: {
  notification: NotificationMessage
  onOpen: () => void
}) {
  const unread = !notification.readAt

  return (
    <button type="button" onClick={onOpen} className="w-full text-left">
      <Card className={cn("transition-colors hover:bg-muted/40", unread && "border-info/40 bg-info/5")}>
        <CardContent className="flex flex-col gap-2 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                {unread && <span className="size-2 shrink-0 rounded-full bg-info" aria-hidden="true" />}
                <span className={cn("font-medium text-pretty", unread && "text-foreground")}>{notification.subject}</span>
                <Badge variant="outline">{TYPE_LABEL[notification.type] ?? notification.type}</Badge>
              </div>
              <p className="text-sm text-muted-foreground text-pretty">{notification.body}</p>
            </div>
            <span className="shrink-0 font-mono text-xs text-muted-foreground">{formatTimeAgo(notification.createdAt)}</span>
          </div>
        </CardContent>
      </Card>
    </button>
  )
}

function ConnectionPanel({
  status,
  latencyMs,
  count,
}: {
  status: string
  latencyMs: number | null
  count: number
}) {
  const connected = status === "connected"
  return (
    <Card>
      <CardContent className="flex items-center justify-between gap-4 py-4">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-md bg-muted">
            <Radio className={connected ? "size-4 text-success" : "size-4 text-warning"} />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-medium">Live stream</p>
            <p className="font-mono text-xs text-muted-foreground">
              {status}
              {latencyMs !== null ? ` / ${latencyMs}ms` : ""}
            </p>
          </div>
        </div>
        <Badge variant="secondary" className="font-mono">
          {count} unread
        </Badge>
      </CardContent>
    </Card>
  )
}

function PreferencesPanel({
  draft,
  isOrganizer,
  saving,
  onChange,
  onSave,
}: {
  draft: NotificationPreferences
  isOrganizer: boolean
  saving: boolean
  onChange: (preferences: NotificationPreferences) => void
  onSave: () => Promise<void>
}) {
  const toggleReminder = (hour: number) => {
    const nextHours = draft.reminderHoursBefore.includes(hour)
      ? draft.reminderHoursBefore.filter((entry) => entry !== hour)
      : [...draft.reminderHoursBefore, hour]

    onChange({ ...draft, reminderHoursBefore: nextHours.length > 0 ? nextHours : [hour] })
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 py-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <ToggleRow
            icon={<Mail className="size-4" />}
            label="Email"
            checked={draft.emailEnabled}
            onChange={(emailEnabled) => onChange({ ...draft, emailEnabled })}
          />
          <ToggleRow
            icon={<Bell className="size-4" />}
            label="Push"
            checked={draft.pushEnabled}
            onChange={(pushEnabled) => onChange({ ...draft, pushEnabled })}
          />
          <ToggleRow
            icon={<ShieldAlert className="size-4" />}
            label="Security"
            checked={draft.roleChangeNotifications}
            onChange={(roleChangeNotifications) => onChange({ ...draft, roleChangeNotifications })}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {REMINDER_CHOICES.map((hour) => (
            <Button
              key={hour}
              type="button"
              size="sm"
              variant={draft.reminderHoursBefore.includes(hour) ? "default" : "outline"}
              onClick={() => toggleReminder(hour)}
            >
              {draft.reminderHoursBefore.includes(hour) && <Check data-icon="inline-start" />}
              {hour}h
            </Button>
          ))}
          {isOrganizer && (
            <select
              className="h-9 rounded-md border bg-background px-3 text-sm"
              value={draft.organizerStatsFrequency}
              onChange={(event) =>
                onChange({
                  ...draft,
                  organizerStatsFrequency: event.target.value as NotificationPreferences["organizerStatsFrequency"],
                })
              }
            >
              <option value="Instant">Instant</option>
              <option value="Batch10">Batch 10</option>
              <option value="Batch100">Batch 100</option>
              <option value="Hourly2">2-hour digest</option>
              <option value="Disabled">Disabled</option>
            </select>
          )}
          <Button type="button" size="sm" onClick={() => void onSave()} disabled={saving}>
            <Save data-icon="inline-start" />
            Save
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function ToggleRow({
  icon,
  label,
  checked,
  onChange,
}: {
  icon: React.ReactNode
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex h-9 items-center justify-between gap-3 rounded-md border px-3 text-sm">
      <span className="flex items-center gap-2">
        {icon}
        {label}
      </span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  )
}
