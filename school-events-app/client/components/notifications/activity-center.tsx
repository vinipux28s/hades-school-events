"use client"

import { useMemo } from "react"
import { Activity, Inbox, Mail, RefreshCw } from "lucide-react"
import { useStore } from "@/lib/store"
import type { JobType, NotificationJob, NotificationLogEntry } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { JobStatusBadge } from "@/components/status-badge"
import { formatTimeAgo } from "@/lib/format"

const TYPE_LABEL: Record<JobType, string> = {
  RegistrationConfirmed: "Registration confirmed",
  RegistrationWaitlisted: "Added to waitlist",
  RegistrationCancelled: "Registration cancelled",
  WaitlistPromoted: "Promoted from waitlist",
  EventPublished: "Event published",
  EventCancelled: "Event cancelled",
}

export function ActivityCenter() {
  const { state, currentUser } = useStore()
  const isOrganizer = currentUser?.role === "organizer"

  // Scope visibility: organizers see jobs for events they own; students see
  // only jobs addressed to them (their own notifications).
  const { jobs, log } = useMemo(() => {
    if (!currentUser) return { jobs: [] as NotificationJob[], log: [] as NotificationLogEntry[] }
    const ownsEvent = (eventId: string) =>
      state.events.find((e) => e.id === eventId)?.organizerId === currentUser.id

    const visibleJobs = state.jobs
      .filter((j) => (isOrganizer ? ownsEvent(j.eventId) : j.userId === currentUser.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

    const jobIds = new Set(visibleJobs.map((j) => j.id))
    const visibleLog = state.log
      .filter((l) => jobIds.has(l.jobId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

    return { jobs: visibleJobs, log: visibleLog }
  }, [state, currentUser, isOrganizer])

  const stats = useMemo(() => {
    return {
      pending: jobs.filter((j) => j.status === "pending").length,
      processing: jobs.filter((j) => j.status === "processing").length,
      sent: jobs.filter((j) => j.status === "sent").length,
      failed: jobs.filter((j) => j.status === "failed").length,
    }
  }, [jobs])

  if (!currentUser) return null

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold tracking-tight">
          {isOrganizer ? "Notification activity" : "Notifications"}
        </h2>
        <p className="text-sm text-muted-foreground text-pretty">
          {isOrganizer
            ? "Domain events are enqueued when registrations change, then a background worker delivers them (console log in development). Jobs retry on failure and are idempotent."
            : "Updates about your registrations. Each message is delivered by the background worker."}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Pending" value={stats.pending} tone="muted" />
        <StatCard label="Processing" value={stats.processing} tone="info" />
        <StatCard label="Sent" value={stats.sent} tone="success" />
        <StatCard label="Failed" value={stats.failed} tone="destructive" />
      </div>

      <Tabs defaultValue={isOrganizer ? "queue" : "delivered"}>
        <TabsList>
          {isOrganizer && (
            <TabsTrigger value="queue">
              <Activity data-icon="inline-start" />
              Job queue
              {jobs.length > 0 && (
                <Badge variant="secondary" className="ml-1.5 font-mono">
                  {jobs.length}
                </Badge>
              )}
            </TabsTrigger>
          )}
          <TabsTrigger value="delivered">
            <Mail data-icon="inline-start" />
            Delivered
            {log.length > 0 && (
              <Badge variant="secondary" className="ml-1.5 font-mono">
                {log.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {isOrganizer && (
          <TabsContent value="queue" className="pt-4">
            <JobQueue jobs={jobs} />
          </TabsContent>
        )}

        <TabsContent value="delivered" className="pt-4">
          <DeliveredLog log={log} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function StatCard({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone: "muted" | "info" | "success" | "destructive"
}) {
  const toneClass = {
    muted: "text-muted-foreground",
    info: "text-info",
    success: "text-success",
    destructive: "text-destructive",
  }[tone]
  return (
    <Card>
      <CardContent className="flex flex-col gap-0.5 py-4">
        <span className="text-xs font-mono uppercase tracking-wide text-muted-foreground">{label}</span>
        <span className={`text-2xl font-semibold tabular-nums ${toneClass}`}>{value}</span>
      </CardContent>
    </Card>
  )
}

function JobQueue({ jobs }: { jobs: NotificationJob[] }) {
  if (jobs.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Inbox />
          </EmptyMedia>
          <EmptyTitle>Queue is empty</EmptyTitle>
          <EmptyDescription>
            Jobs appear here when registrations change. Try publishing an event and registering.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      {jobs.map((job) => (
        <Card key={job.id}>
          <CardContent className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{TYPE_LABEL[job.type]}</span>
                <JobStatusBadge status={job.status} />
                {job.status === "failed" && job.lastError && (
                  <span className="text-xs text-destructive">{job.lastError}</span>
                )}
              </div>
              <code className="font-mono text-xs text-muted-foreground">key: {job.idempotencyKey}</code>
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1 font-mono">
                <RefreshCw className="size-3" />
                {job.attempts}/{job.maxAttempts}
              </span>
              <span className="font-mono">{formatTimeAgo(job.updatedAt)}</span>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function DeliveredLog({ log }: { log: NotificationLogEntry[] }) {
  if (log.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Mail />
          </EmptyMedia>
          <EmptyTitle>No notifications yet</EmptyTitle>
          <EmptyDescription>Delivered messages will appear here.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      {log.map((entry) => (
        <Card key={entry.id}>
          <CardContent className="flex flex-col gap-1.5 py-3">
            <div className="flex items-start justify-between gap-3">
              <span className="font-medium text-pretty">{entry.subject}</span>
              <span className="shrink-0 font-mono text-xs text-muted-foreground">
                {formatTimeAgo(entry.createdAt)}
              </span>
            </div>
            <p className="text-sm text-muted-foreground text-pretty">{entry.body}</p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <Badge variant="outline" className="font-mono text-[0.65rem] uppercase tracking-wide">
                {entry.channel}
              </Badge>
              <code className="font-mono text-xs text-muted-foreground">{entry.recipientEmail}</code>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
