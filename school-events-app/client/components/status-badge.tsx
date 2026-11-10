import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { EventStatus, JobStatus, RegistrationStatus } from "@/lib/types"

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const map: Record<EventStatus, { label: string; className: string }> = {
    DRAFT: { label: "Draft", className: "bg-muted text-muted-foreground border-transparent" },
    PUBLISHED: { label: "Published", className: "bg-info text-info-foreground border-transparent" },
    CANCELLED: {
      label: "Cancelled",
      className: "bg-destructive/10 text-destructive border-transparent",
    },
  }
  const { label, className } = map[status]
  return (
    <Badge variant="outline" className={cn("font-mono text-[0.7rem] uppercase tracking-wide", className)}>
      {label}
    </Badge>
  )
}

export function RegistrationStatusBadge({ status }: { status: RegistrationStatus }) {
  const map: Record<RegistrationStatus, { label: string; className: string }> = {
    CONFIRMED: { label: "CONFIRMED", className: "border-green-500/20 bg-green-500/20 text-green-400" },
    WAITLISTED: { label: "WAITLISTED", className: "border-orange-500/20 bg-orange-500/20 text-orange-400" },
    ATTENDED: { label: "ATTENDED", className: "border-cyan-500/20 bg-cyan-500/20 text-cyan-300" },
    CANCELLED: {
      label: "CANCELLED",
      className: "bg-muted text-muted-foreground border-transparent",
    },
  }
  const { label, className } = map[status]
  return (
    <Badge variant="outline" className={cn("font-mono text-[0.7rem] uppercase tracking-wide", className)}>
      {label}
    </Badge>
  )
}

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const map: Record<JobStatus, { label: string; className: string }> = {
    pending: { label: "Pending", className: "bg-muted text-muted-foreground border-transparent" },
    processing: {
      label: "Processing",
      className: "bg-info/15 text-info border-transparent animate-pulse",
    },
    sent: { label: "Sent", className: "bg-success/15 text-success border-transparent" },
    failed: { label: "Failed", className: "bg-destructive/10 text-destructive border-transparent" },
  }
  const { label, className } = map[status]
  return (
    <Badge variant="outline" className={cn("font-mono text-[0.7rem] uppercase tracking-wide", className)}>
      {label}
    </Badge>
  )
}
