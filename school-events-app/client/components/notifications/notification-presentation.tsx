import {
  BellRing,
  BadgeCheck,
  CalendarX2,
  ChartColumnIncreasing,
  CircleAlert,
  Clock3,
  Hourglass,
  ListOrdered,
  PartyPopper,
  Rocket,
  ShieldAlert,
  UserPlus,
  type LucideIcon,
} from "lucide-react"
import type { NotificationType } from "@/lib/types"

type NotificationPresentation = {
  icon: LucideIcon
  label: string
  accentClassName: string
  badgeClassName: string
  iconClassName: string
}

const NOTIFICATION_PRESENTATION: Record<NotificationType, NotificationPresentation> = {
  RegistrationConfirmed: {
    icon: PartyPopper,
    label: "Registration confirmed",
    accentClassName: "bg-emerald-500",
    badgeClassName: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
    iconClassName: "text-emerald-300",
  },
  RegistrationWaitlisted: {
    icon: Hourglass,
    label: "Waitlisted",
    accentClassName: "bg-amber-400",
    badgeClassName: "border-amber-400/30 bg-amber-400/10 text-amber-100",
    iconClassName: "text-amber-200",
  },
  RegistrationCancelled: {
    icon: CircleAlert,
    label: "Registration cancelled",
    accentClassName: "bg-slate-500",
    badgeClassName: "border-slate-400/30 bg-slate-400/10 text-slate-200",
    iconClassName: "text-slate-200",
  },
  WaitlistPromoted: {
    icon: Rocket,
    label: "Waitlist promoted",
    accentClassName: "bg-sky-500",
    badgeClassName: "border-sky-400/30 bg-sky-400/10 text-sky-100",
    iconClassName: "text-sky-200",
  },
  EventPublished: {
    icon: BellRing,
    label: "Event published",
    accentClassName: "bg-cyan-500",
    badgeClassName: "border-cyan-400/30 bg-cyan-400/10 text-cyan-100",
    iconClassName: "text-cyan-200",
  },
  EventUpdated: {
    icon: BellRing,
    label: "Event updated",
    accentClassName: "bg-blue-500",
    badgeClassName: "border-blue-400/30 bg-blue-400/10 text-blue-100",
    iconClassName: "text-blue-200",
  },
  EventCancelled: {
    icon: CalendarX2,
    label: "Event cancelled",
    accentClassName: "bg-rose-500",
    badgeClassName: "border-rose-400/30 bg-rose-400/10 text-rose-100",
    iconClassName: "text-rose-200",
  },
  EventReminder: {
    icon: Clock3,
    label: "Event reminder",
    accentClassName: "bg-violet-500",
    badgeClassName: "border-violet-400/30 bg-violet-400/10 text-violet-100",
    iconClassName: "text-violet-200",
  },
  OrganizerMilestone: {
    icon: ChartColumnIncreasing,
    label: "Milestone",
    accentClassName: "bg-fuchsia-500",
    badgeClassName: "border-fuchsia-400/30 bg-fuchsia-400/10 text-fuchsia-100",
    iconClassName: "text-fuchsia-200",
  },
  OrganizerStatsDigest: {
    icon: ChartColumnIncreasing,
    label: "Stats digest",
    accentClassName: "bg-indigo-500",
    badgeClassName: "border-indigo-400/30 bg-indigo-400/10 text-indigo-100",
    iconClassName: "text-indigo-200",
  },
  OrganizerRegistrationAlert: {
    icon: UserPlus,
    label: "Organizer alert",
    accentClassName: "bg-cyan-500",
    badgeClassName: "border-cyan-400/30 bg-cyan-400/10 text-cyan-100",
    iconClassName: "text-cyan-200",
  },
  UserRoleDemoted: {
    icon: ShieldAlert,
    label: "Security update",
    accentClassName: "bg-orange-500",
    badgeClassName: "border-orange-400/30 bg-orange-400/10 text-orange-100",
    iconClassName: "text-orange-200",
  },
  UserRoleUpdated: {
    icon: ShieldAlert,
    label: "Role updated",
    accentClassName: "bg-orange-500",
    badgeClassName: "border-orange-400/30 bg-orange-400/10 text-orange-100",
    iconClassName: "text-orange-200",
  },
  UserRegistered: {
    icon: UserPlus,
    label: "Welcome",
    accentClassName: "bg-teal-500",
    badgeClassName: "border-teal-400/30 bg-teal-400/10 text-teal-100",
    iconClassName: "text-teal-200",
  },
  RegistrationAttended: {
    icon: BadgeCheck,
    label: "Checked in",
    accentClassName: "bg-cyan-500",
    badgeClassName: "border-cyan-400/30 bg-cyan-400/10 text-cyan-100",
    iconClassName: "text-cyan-200",
  },
  RegistrationDemotedToWaitlist: {
    icon: CircleAlert,
    label: "Moved to waitlist",
    accentClassName: "bg-amber-500",
    badgeClassName: "border-amber-400/30 bg-amber-400/10 text-amber-100",
    iconClassName: "text-amber-200",
  },
  CheckInOpened: {
    icon: BellRing,
    label: "Check-in opened",
    accentClassName: "bg-cyan-500",
    badgeClassName: "border-cyan-400/30 bg-cyan-400/10 text-cyan-100",
    iconClassName: "text-cyan-200",
  },
  WaitlistPositionChanged: {
    icon: ListOrdered,
    label: "Waitlist position",
    accentClassName: "bg-yellow-500",
    badgeClassName: "border-yellow-400/30 bg-yellow-400/10 text-yellow-100",
    iconClassName: "text-yellow-100",
  },
}

const FALLBACK_PRESENTATION: NotificationPresentation = {
  icon: BellRing,
  label: "Notification",
  accentClassName: "bg-slate-500",
  badgeClassName: "border-slate-400/30 bg-slate-400/10 text-slate-100",
  iconClassName: "text-slate-200",
}

export function getNotificationPresentation(type: string) {
  return NOTIFICATION_PRESENTATION[type as NotificationType] ?? FALLBACK_PRESENTATION
}
