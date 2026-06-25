"use client"

import { toast } from "sonner"
import {
  Bell,
  CalendarDays,
  GraduationCap,
  LayoutGrid,
  LogOut,
  RefreshCw,
  Radio,
  Shield,
  Ticket,
  User as UserIcon,
} from "lucide-react"
import { useStore } from "@/lib/store"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { StudentCatalog } from "@/components/student/student-catalog"
import { StudentEventPage } from "@/components/student/student-event-page"
import { MyRegistrations } from "@/components/student/my-registrations"
import { OrganizerEvents } from "@/components/organizer/organizer-events"
import { OrganizerEventPage } from "@/components/organizer/organizer-event-page"
import { ActivityCenter } from "@/components/notifications/activity-center"
import { NotificationDetailPage } from "@/components/notifications/notification-detail"
import { ProfilePanel } from "@/components/profile-panel"

type View = "events" | "registrations" | "manage" | "activity" | "profile"

export function AppShell() {
  const { currentUser, logout, state, refreshEvents, route, navigate, notificationStatus } = useStore()
  const isOrganizer = currentUser?.role === "organizer" || currentUser?.role === "superadmin"
  const view = resolveView(route, isOrganizer)

  const unreadNotificationCount = currentUser
    ? state.notifications.filter((notification) => !notification.readAt).length
    : 0

  const studentNav: { id: View; label: string; icon: typeof LayoutGrid }[] = [
    { id: "events", label: "Browse Events", icon: LayoutGrid },
    { id: "registrations", label: "My Registrations", icon: Ticket },
    { id: "activity", label: "Notifications", icon: Bell },
    { id: "profile", label: "Profile", icon: UserIcon },
  ]
  const organizerNav: { id: View; label: string; icon: typeof LayoutGrid }[] = [
    { id: "events", label: "Browse Events", icon: LayoutGrid },
    { id: "registrations", label: "My Registrations", icon: Ticket },
    { id: "manage", label: "My Events", icon: LayoutGrid },
    { id: "activity", label: "Activity", icon: Bell },
    { id: "profile", label: "Profile", icon: UserIcon },
  ]
  const nav = currentUser ? (isOrganizer ? organizerNav : studentNav) : studentNav.filter((item) => item.id === "events")

  const handleRefresh = async () => {
    await refreshEvents()
    toast.success("Live event data refreshed.")
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b bg-card/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <CalendarDays className="size-4" />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-semibold tracking-tight">Hades</p>
              <p className="text-xs text-muted-foreground">Notification Center</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {currentUser && (
              <Badge
                variant="outline"
                className="hidden gap-1.5 font-mono text-[0.7rem] uppercase tracking-wide sm:inline-flex"
              >
                {isOrganizer ? <Shield className="size-3" /> : <GraduationCap className="size-3" />}
                {currentUser.role}
              </Badge>
            )}
            {currentUser && (
              <Badge
                variant="outline"
                className="hidden gap-1.5 font-mono text-[0.7rem] uppercase tracking-wide md:inline-flex"
              >
                <Radio className={notificationStatus === "connected" ? "size-3 text-success" : "size-3 text-warning"} />
                {notificationStatus}
              </Badge>
            )}
            {currentUser && (
              <div className="hidden max-w-48 text-right leading-tight sm:block">
                <p className="truncate text-sm font-medium">{currentUser.name}</p>
                <p className="truncate text-xs font-mono text-muted-foreground">{currentUser.email}</p>
              </div>
            )}
            <Button variant="ghost" size="icon" onClick={() => void handleRefresh()} title="Refresh live data">
              <RefreshCw />
              <span className="sr-only">Refresh live data</span>
            </Button>
            {currentUser ? (
              <Button variant="outline" size="sm" onClick={logout}>
                <LogOut data-icon="inline-start" />
                Sign out
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => navigate("/login")}>
                Sign in
              </Button>
            )}
          </div>
        </div>

        <nav className="mx-auto w-full max-w-6xl overflow-x-auto px-2">
          <div className="flex items-center gap-1">
            {nav.map((item) => {
              const Icon = item.icon
              const active = view === item.id
              const showCount = item.id === "activity" && unreadNotificationCount > 0
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(viewToRoute(item.id))}
                  className={cn(
                    "relative flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition-colors",
                    active
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="size-4" />
                  {item.label}
                  {showCount && (
                    <span className="flex size-5 items-center justify-center rounded-full bg-info text-[0.65rem] font-mono text-info-foreground">
                      {unreadNotificationCount}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {view === "events" && (route.startsWith("/dashboard/browse/event") ? <StudentEventPage /> : <StudentCatalog />)}
        {view === "registrations" && <MyRegistrations />}
        {view === "manage" &&
          (route.startsWith("/dashboard/manage/event") ? <OrganizerEventPage /> : <OrganizerEvents />)}
        {view === "activity" &&
          (route.startsWith("/dashboard/activity/notification") ? (
            <NotificationDetailPage />
          ) : (
            <ActivityCenter />
          ))}
        {view === "profile" && <ProfilePanel />}
      </main>
    </div>
  )
}

function resolveView(route: string, isOrganizer: boolean): View {
  if (route.startsWith("/dashboard/registrations")) return "registrations"
  if (route.startsWith("/dashboard/manage")) return "manage"
  if (route.startsWith("/dashboard/activity")) return "activity"
  if (route.startsWith("/dashboard/profile")) return "profile"
  if (route.startsWith("/dashboard/browse")) return "events"
  return isOrganizer ? "manage" : "events"
}

function viewToRoute(view: View) {
  if (view === "events") return "/dashboard/browse"
  if (view === "registrations") return "/dashboard/registrations"
  if (view === "manage") return "/dashboard/manage"
  if (view === "activity") return "/dashboard/activity"
  return "/dashboard/profile"
}
