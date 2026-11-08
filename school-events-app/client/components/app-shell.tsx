"use client"

import { useState } from "react"
import { toast } from "sonner"
import {
  Bell,
  Database,
  GraduationCap,
  LayoutGrid,
  LogOut,
  Menu,
  RefreshCw,
  Radio,
  Shield,
  Ticket,
  User as UserIcon,
  X,
} from "lucide-react"
import { useStore } from "@/lib/store"
import { BrandLogo } from "@/components/brand-logo"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { StudentCatalog } from "@/components/student/student-catalog"
import { StudentEventPage } from "@/components/student/student-event-page"
import { MyRegistrations } from "@/components/student/my-registrations"
import { StudentTicketPage } from "@/components/student/student-ticket-page"
import { OrganizerEvents } from "@/components/organizer/organizer-events"
import { OrganizerEventPage } from "@/components/organizer/organizer-event-page"
import { ActivityCenter } from "@/components/notifications/activity-center"
import { NotificationDetailPage } from "@/components/notifications/notification-detail"
import { ProfilePanel } from "@/components/profile-panel"
import { AdminMaintenancePage } from "@/components/admin/maintenance-page"
import { Dialog, DialogContent } from "@/components/ui/dialog"

type View = "events" | "registrations" | "manage" | "activity" | "profile" | "admin"

import type { NotificationConnectionState } from "@/lib/types"

function describeNotificationStatus(status: NotificationConnectionState) {
  switch (status) {
    case "connected":
      return "Live"
    case "reconnecting":
      return "Syncing"
    case "offline":
      return "Polling"
    default:
      return "Idle"
  }
}

export function AppShell() {
  const { currentUser, logout, state, refreshEvents, route, navigate, notificationStatus } = useStore()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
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
  const nav = currentUser
    ? [...(isOrganizer ? organizerNav : studentNav),
      ...(currentUser.role === "superadmin" ? [{ id: "admin" as const, label: "Database maintenance", icon: Database }] : [])]
    : studentNav.filter((item) => item.id === "events")

  const handleRefresh = async () => {
    await refreshEvents()
    toast.success("Live event data refreshed.")
  }

  const handleNavigate = (nextRoute: string) => {
    setMobileNavOpen(false)
    navigate(nextRoute)
  }

  const handleLogout = () => {
    setMobileNavOpen(false)
    logout()
  }

  return (
    <div className="min-h-screen bg-background pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex min-h-screen w-full max-w-[1680px] flex-col lg:flex-row">
        <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-72 lg:flex-col lg:border-r lg:bg-card/70 lg:backdrop-blur">
          <div className="px-6 py-6">
            <BrandLogo subtitle="Notification Center" priority />
          </div>

          <div className="px-4">
            <nav className="flex flex-col gap-1">
              {nav.map((item) => {
                const Icon = item.icon
                const active = view === item.id
                const showCount = item.id === "activity" && unreadNotificationCount > 0
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(viewToRoute(item.id))}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium transition-colors",
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {showCount && (
                      <span className={cn(
                        "flex size-5 items-center justify-center rounded-full text-[0.65rem] font-mono",
                        active ? "bg-primary-foreground/15 text-primary-foreground" : "bg-info text-info-foreground",
                      )}>
                        {unreadNotificationCount}
                      </span>
                    )}
                  </button>
                )
              })}
            </nav>
          </div>

          <div className="mt-auto flex flex-col gap-3 border-t px-6 py-5">
            {currentUser && (
              <>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{currentUser.name}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">{currentUser.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className="gap-1.5 font-mono text-[0.7rem] uppercase tracking-wide"
                  >
                    {isOrganizer ? <Shield className="size-3" /> : <GraduationCap className="size-3" />}
                    {currentUser.role}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="gap-1.5 font-mono text-[0.7rem] uppercase tracking-wide"
                  >
                    <Radio className={notificationStatus === "connected" ? "size-3 text-success" : "size-3 text-warning"} />
                    {describeNotificationStatus(notificationStatus)}
                  </Badge>
                </div>
              </>
            )}
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="flex-1" onClick={() => void handleRefresh()}>
                <RefreshCw data-icon="inline-start" />
                Refresh
              </Button>
              {currentUser ? (
                <Button variant="outline" size="sm" className="flex-1" onClick={handleLogout}>
                  <LogOut data-icon="inline-start" />
                  Sign out
                </Button>
              ) : (
                <Button variant="outline" size="sm" className="flex-1" onClick={() => handleNavigate("/login")}>
                  Sign in
                </Button>
              )}
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b bg-card/85 backdrop-blur lg:hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <Button variant="ghost" size="icon" onClick={() => setMobileNavOpen(true)}>
                  <Menu className="size-5" />
                  <span className="sr-only">Open navigation</span>
                </Button>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold tracking-tight">Hades</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {nav.find((item) => item.id === view)?.label ?? "Dashboard"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" onClick={() => void handleRefresh()} title="Refresh live data">
                  <RefreshCw className="size-4" />
                  <span className="sr-only">Refresh live data</span>
                </Button>
                {currentUser ? (
                  <Badge variant="outline" className="gap-1.5 font-mono text-[0.65rem] uppercase tracking-wide">
                    <Radio className={notificationStatus === "connected" ? "size-3 text-success" : "size-3 text-warning"} />
                    {unreadNotificationCount}
                  </Badge>
                ) : null}
              </div>
            </div>

            <nav className="hidden px-4 pb-3 sm:block sm:px-6 lg:hidden">
              <div className="flex items-center gap-2">
                {nav.map((item) => {
                  const Icon = item.icon
                  const active = view === item.id
                  const showCount = item.id === "activity" && unreadNotificationCount > 0
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(viewToRoute(item.id))}
                      className={cn(
                        "flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Icon className="size-3.5" />
                      {item.label}
                      {showCount && (
                        <span className={cn(
                          "flex size-4 items-center justify-center rounded-full text-[0.6rem] font-mono",
                          active ? "bg-primary-foreground/15 text-primary-foreground" : "bg-info text-info-foreground",
                        )}>
                          {unreadNotificationCount}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </nav>
          </header>

          <main className="flex-1 px-4 py-5 sm:px-6 md:px-8 lg:px-10 lg:py-8">
            <div className="mx-auto w-full max-w-[1320px]">
              {view === "events" && (route.startsWith("/dashboard/browse/event") ? <StudentEventPage /> : <StudentCatalog />)}
              {view === "registrations" &&
                (route.startsWith("/dashboard/registrations/ticket") ? <StudentTicketPage /> : <MyRegistrations />)}
              {view === "manage" &&
                (route.startsWith("/dashboard/manage/event") ? <OrganizerEventPage /> : <OrganizerEvents />)}
              {view === "activity" &&
                (route.startsWith("/dashboard/activity/notification") ? (
                  <NotificationDetailPage />
                ) : (
                  <ActivityCenter />
                ))}
              {view === "profile" && <ProfilePanel />}
              {view === "admin" && <AdminMaintenancePage />}
            </div>
          </main>
        </div>
      </div>

      <Dialog open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <DialogContent
          showCloseButton={false}
          className="left-0 top-0 h-[100dvh] w-[min(22rem,88vw)] max-w-none translate-x-0 translate-y-0 rounded-none border-r border-border bg-card p-0 pt-[env(safe-area-inset-top)] data-open:slide-in-from-left-2 data-closed:slide-out-to-left-2 lg:hidden"
        >
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <BrandLogo subtitle="Dashboard" markClassName="size-9 rounded-xl" imageClassName="h-6 w-6" />
              <Button variant="ghost" size="icon" onClick={() => setMobileNavOpen(false)}>
                <X className="size-4" />
                <span className="sr-only">Close navigation</span>
              </Button>
            </div>

            <div className="flex flex-col gap-2 px-4 py-4">
              {nav.map((item) => {
                const Icon = item.icon
                const active = view === item.id
                const showCount = item.id === "activity" && unreadNotificationCount > 0
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(viewToRoute(item.id))}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium transition-colors",
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {showCount && (
                      <span className={cn(
                        "flex size-5 items-center justify-center rounded-full text-[0.65rem] font-mono",
                        active ? "bg-primary-foreground/15 text-primary-foreground" : "bg-info text-info-foreground",
                      )}>
                        {unreadNotificationCount}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            <div className="mt-auto border-t px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {currentUser ? (
                <div className="space-y-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{currentUser.name}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">{currentUser.email}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="gap-1.5 font-mono text-[0.65rem] uppercase tracking-wide">
                      {isOrganizer ? <Shield className="size-3" /> : <GraduationCap className="size-3" />}
                      {currentUser.role}
                    </Badge>
                  </div>
                  <Button variant="outline" className="w-full" onClick={handleLogout}>
                    <LogOut data-icon="inline-start" />
                    Sign out
                  </Button>
                </div>
              ) : (
                <Button variant="outline" className="w-full" onClick={() => handleNavigate("/login")}>
                  Sign in
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function resolveView(route: string, isOrganizer: boolean): View {
  if (route.startsWith("/dashboard/admin")) return "admin"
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
  if (view === "admin") return "/dashboard/admin/maintenance"
  return "/dashboard/profile"
}
