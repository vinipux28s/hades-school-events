"use client"

import {
  createContext,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import {
  ApiError,
  buildNotificationStreamUrl,
  cancelEvent as cancelEventRequest,
  cancelRegistration as cancelRegistrationRequest,
  checkInEventRegistration as checkInEventRegistrationRequest,
  fetchEvent,
  fetchEvents,
  fetchMyRegistrations,
  fetchNotificationInbox,
  fetchNotificationPreferences,
  fetchOrganizerRegistrations,
  fetchOrganizerWaitlist,
  fetchRegistrationTicket as fetchRegistrationTicketRequest,
  normalizeEvent,
  publishEvent as publishEventRequest,
  registerForEvent as registerForEventRequest,
  markAllNotificationsRead as markAllNotificationsReadRequest,
  saveNotificationPreferences,
  startEventCheckIn as startEventCheckInRequest,
  updateProfile as updateProfileRequest,
  updateAdminUserRole,
  upsertEvent,
  userFromAuth,
  verifyEventTicket as verifyEventTicketRequest,
} from "@/lib/api"
import { toast } from "sonner"
import {
  authStorageKey,
  canManageEvents,
  canAccessRoute,
  resolveSafeRouteForRole,
  clearAuth,
  decodeJwtExpiresAt,
  decodeJwtUser,
  emptyAuthState,
  markSignedOut,
  normalizeAuthResponse,
  persistAuth,
  readStoredAuth,
} from "@/lib/auth"
import { apiBaseUrl, isTauriRuntime } from "@/lib/runtime"
import type {
  AuthResponse,
  AuthState,
  CheckInResult,
  EventApiResponse,
  DBState,
  EventFilters,
  EventInput,
  NotificationConnectionState,
  NotificationMessage,
  NotificationPreferences,
  Registration,
  RegistrationTicket,
  SchoolEvent,
  User,
} from "@/lib/types"

export { ApiError }
export const DEMO_LOGIN_PASSWORD = ""

type SessionEndReason = "session-expired" | "role-updated"

function isUnauthorizedError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 401
}

const emptyFilters: EventFilters = {
  name: "",
  category: "",
  startDate: "",
  endDate: "",
}

function emptyState(): DBState {
  return { users: [], events: [], registrations: [], jobs: [], log: [], notifications: [], seeded: true }
}

interface StoreContextValue {
  ready: boolean
  state: DBState
  auth: AuthState
  pendingPublishedEvents: SchoolEvent[]
  notificationStatus: NotificationConnectionState
  notificationLatencyMs: number | null
  notificationPreferences: NotificationPreferences | null
  currentUser: User | null
  route: string
  filters: EventFilters
  setFilters: (filters: EventFilters) => void
  navigate: (route: string) => void
  handleAuthenticated: (response: AuthResponse) => void
  setLocalPassword: (password: string) => Promise<void>
  refreshEvents: () => Promise<void>
  revealPendingPublishedEvents: () => void
  loadOrganizerCollections: (eventId: string) => Promise<void>
  signup: (input: { name: string; email: string; password: string }) => Promise<User>
  login: (email: string, password: string) => Promise<User>
  logout: () => void
  updateProfile: (input: { name: string }) => Promise<User>
  updateNotificationPreferences: (preferences: NotificationPreferences) => Promise<NotificationPreferences>
  setUserRole: (userId: string, role: User["role"]) => Promise<User>
  createEvent: (input: EventInput) => Promise<SchoolEvent>
  updateEvent: (id: string, input: EventInput) => Promise<SchoolEvent>
  publishEvent: (id: string) => Promise<void>
  cancelEvent: (id: string) => Promise<void>
  startCheckIn: (eventId: string) => Promise<SchoolEvent>
  checkInRegistration: (eventId: string, registrationId: string) => Promise<Registration>
  verifyTicket: (eventId: string, payload: string) => Promise<Registration>
  registerForEvent: (eventId: string) => Promise<Registration>
  cancelRegistration: (registrationId: string) => Promise<void>
  fetchRegistrationTicket: (registrationId: string) => Promise<RegistrationTicket>
  resetData: () => Promise<void>
  markNotificationRead: (id: string) => Promise<void>
  markAllNotificationsRead: () => Promise<void>
}

const StoreContext = createContext<StoreContextValue | null>(null)

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  const [auth, setAuth] = useState<AuthState>(emptyAuthState)
  const [route, setRoute] = useState("/")
  const [filters, setFilters] = useState<EventFilters>(emptyFilters)
  const [state, setState] = useState<DBState>(emptyState)
  const [pendingPublishedEvents, setPendingPublishedEvents] = useState<SchoolEvent[]>([])
  const [notificationStatus, setNotificationStatus] = useState<NotificationConnectionState>("idle")
  const [notificationLatencyMs, setNotificationLatencyMs] = useState<number | null>(null)
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences | null>(null)

  const currentUser = useMemo(() => userFromAuth(auth), [auth])

  const recentLocalBookingIdsRef = useRef<Set<string>>(new Set())

  const navigate = useCallback((nextRoute: string) => {
    const normalizedRoute = normalizeAppRoute(nextRoute)
    if (typeof window !== "undefined" && getCurrentRoute() !== normalizedRoute) {
      window.history.pushState({}, "", normalizedRoute)
    }
    setRoute(normalizedRoute || "/")
  }, [])

  const applyAuthenticatedState = useCallback((nextAuth: AuthState) => {
    persistAuth(nextAuth)
    setAuth(nextAuth)
    const nextUser = userFromAuth(nextAuth)
    setState((current) => ({
      ...current,
      users: nextUser ? upsertUser(current.users, nextUser) : current.users,
    }))
  }, [])

  const expireSession = useCallback((reason: SessionEndReason = "session-expired") => {
    clearAuth()
    setAuth(emptyAuthState)
    setPendingPublishedEvents([])
    setState((current) => ({ ...current, registrations: [], users: [], notifications: [] }))
    navigate(`/login?reason=${reason}`)
  }, [navigate])

  const rethrowIfUnauthorized = useCallback(
    (error: unknown): never => {
      if (isUnauthorizedError(error)) {
        expireSession()
        throw new ApiError(error.status, "Session expired. Please sign in again.")
      }

      throw error
    },
    [expireSession],
  )

  const withSessionHandling = useCallback(
    async <T,>(work: () => Promise<T>) => {
      try {
        return await work()
      } catch (error) {
        return rethrowIfUnauthorized(error)
      }
    },
    [rethrowIfUnauthorized],
  )

  const mergeRegistrations = useCallback((incoming: Registration[]) => {
    setState((current) => {
      const byId = new Map(current.registrations.map((registration) => [registration.id, registration]))
      incoming.forEach((registration) => byId.set(registration.id, registration))
      return {
        ...current,
        users: mergeUsersFromRegistrations(current.users, incoming),
        registrations: Array.from(byId.values()),
      }
    })
  }, [])

  const replaceEventRegistrations = useCallback((eventId: string, incoming: Registration[]) => {
    setState((current) => ({
      ...current,
      users: mergeUsersFromRegistrations(current.users, incoming),
      registrations: [
        ...current.registrations.filter((registration) => registration.eventId !== eventId),
        ...incoming,
      ],
    }))
  }, [])

  const applyCheckInResult = useCallback((result: CheckInResult) => {
    setState((current) => {
      const hasRegistration = current.registrations.some((registration) => registration.id === result.registration.id)
      return {
        ...current,
        users: mergeUsersFromRegistrations(current.users, [result.registration]),
        registrations: hasRegistration
          ? current.registrations.map((registration) =>
              registration.id === result.registration.id ? { ...registration, ...result.registration } : registration,
            )
          : [...current.registrations, result.registration],
        events: current.events.map((event) =>
          event.id === result.eventId
            ? {
                ...event,
                confirmedCount: result.confirmedCount,
                attendedCount: result.attendedCount,
                waitlistCount: result.waitlistCount,
              }
            : event,
        ),
      }
    })
  }, [])

  const applyRegistrationTicket = useCallback((ticket: RegistrationTicket) => {
    setState((current) => ({
      ...current,
      registrations: current.registrations.map((registration) =>
        registration.id === ticket.registrationId ? { ...registration, status: ticket.status } : registration,
      ),
      events: current.events.map((event) =>
        event.id === ticket.eventId
          ? {
              ...event,
              confirmedCount: ticket.confirmedCount,
              attendedCount: ticket.attendedCount,
              waitlistCount: ticket.waitlistCount,
              isCheckInOpen: ticket.isCheckInOpen,
            }
          : event,
      ),
    }))
  }, [])

  const refreshEvents = useCallback(async () => {
    const events = await fetchEvents(filters, auth)
    setPendingPublishedEvents((current) =>
      current.filter((pendingEvent) => !events.some((event) => event.id === pendingEvent.id)),
    )
    setState((current) => ({
      ...current,
      users: currentUser ? upsertUser(current.users, currentUser) : current.users,
      events,
    }))
  }, [auth, currentUser, filters])

  const revealPendingPublishedEvents = useCallback(() => {
    setPendingPublishedEvents((currentPending) => {
      if (currentPending.length === 0) {
        return currentPending
      }

      setState((current) => {
        const mergedEvents = currentPending.reduce(
          (events, pendingEvent) => upsertEventEntry(events, pendingEvent),
          current.events,
        )
        console.debug("SSE local state mutation complete", {
          mutation: "reveal_pending_published_events",
          appliedEventIds: currentPending.map((event) => event.id),
          totalEvents: mergedEvents.length,
        })
        return {
          ...current,
          events: mergedEvents,
        }
      })

      return []
    })
  }, [])

  const loadOrganizerCollections = useCallback(
    async (eventId: string) => {
      if (!auth.token || !canManageEvents(auth.user)) return
      await withSessionHandling(async () => {
        const [confirmed, waitlist] = await Promise.all([
          fetchOrganizerRegistrations(auth, eventId),
          fetchOrganizerWaitlist(auth, eventId),
        ])
        replaceEventRegistrations(eventId, [...confirmed, ...waitlist])
      })
    },
    [auth, replaceEventRegistrations, withSessionHandling],
  )

  const refreshSession = useCallback(async () => {
    if (!auth.refreshToken) {
      expireSession()
      return null
    }

    const response = await fetch(`${apiBaseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: auth.refreshToken }),
    })

    if (!response.ok) {
      if (response.status === 401) {
        expireSession()
      }
      return null
    }

    const normalizedResponse = normalizeAuthResponse((await response.json()) as AuthResponse)
    const nextAuth = {
      token: normalizedResponse.accessToken,
      refreshToken: normalizedResponse.refreshToken,
      expiresAtUtc: normalizedResponse.expiresAtUtc,
      user: normalizedResponse.user,
    }
    applyAuthenticatedState(nextAuth)
    return nextAuth
  }, [applyAuthenticatedState, auth.refreshToken, expireSession])

  const handleAuthenticated = useCallback(
    (response: AuthResponse) => {
      const normalizedResponse = normalizeAuthResponse(response)
      const nextAuth = {
        token: normalizedResponse.accessToken,
        refreshToken: normalizedResponse.refreshToken,
        expiresAtUtc: normalizedResponse.expiresAtUtc,
        user: normalizedResponse.user,
      }
      applyAuthenticatedState(nextAuth)
      navigate(resolvePostAuthRoute(nextAuth.user?.role))
    },
    [applyAuthenticatedState, navigate],
  )

  const consumeAuthCallbackUrl = useCallback(
    (callbackUrl: string) => {
      const nextAuth = authStateFromCallbackUrl(callbackUrl)
      if (!nextAuth) {
        return false
      }

      applyAuthenticatedState(nextAuth)
      navigate(resolvePostAuthRoute(nextAuth.user?.role))
      return true
    },
    [applyAuthenticatedState, navigate],
  )

  useEffect(() => {
    setRoute(getCurrentRoute())
    const stored = readStoredAuth()
    setAuth(stored)
    const storedUser = userFromAuth(stored)
    setState((current) => ({
      ...current,
      users: storedUser ? upsertUser(current.users, storedUser) : current.users,
    }))

    const onPopState = () => setRoute(getCurrentRoute())
    window.addEventListener("popstate", onPopState)
    setReady(true)
    return () => window.removeEventListener("popstate", onPopState)
  }, [])

  useEffect(() => {
    if (!ready) return
    if (!route.startsWith("/callback")) return
    consumeAuthCallbackUrl(window.location.href)
  }, [consumeAuthCallbackUrl, ready, route])

  useEffect(() => {
    if (!ready || !isTauriRuntime()) return

    let disposed = false
    let unlisten: (() => void) | null = null

    const bindDeepLinks = async () => {
      try {
        const { getCurrent, onOpenUrl } = await import("@tauri-apps/plugin-deep-link")

        const currentUrls = await getCurrent()
        if (!disposed) {
          currentUrls?.some((url) => consumeAuthCallbackUrl(url))
        }

        unlisten = await onOpenUrl((urls) => {
          urls.some((url) => consumeAuthCallbackUrl(url))
        })
      } catch (error) {
        console.error("Failed to bind desktop deep links.", error)
      }
    }

    void bindDeepLinks()

    return () => {
      disposed = true
      unlisten?.()
    }
  }, [consumeAuthCallbackUrl, ready])

  useEffect(() => {
    if (!ready || !auth.token || !auth.refreshToken || !auth.expiresAtUtc) return

    const expiresAt = new Date(auth.expiresAtUtc).getTime()
    if (!Number.isFinite(expiresAt)) return

    const refreshInMs = Math.max(expiresAt - Date.now() - 60_000, 0)
    const timeout = window.setTimeout(() => {
      void refreshSession()
    }, refreshInMs)

    return () => window.clearTimeout(timeout)
  }, [auth.expiresAtUtc, auth.refreshToken, auth.token, ready, refreshSession])

  useEffect(() => {
    if (!ready) return
    void refreshEvents().catch((error) => {
      if (isUnauthorizedError(error)) {
        expireSession()
        return
      }
      setState((current) => ({ ...current, events: [] }))
    })
  }, [expireSession, ready, refreshEvents])

  useEffect(() => {
    if (!ready || !auth.token) return
    fetchMyRegistrations(auth)
      .then(mergeRegistrations)
      .catch((error) => {
        if (isUnauthorizedError(error)) {
          expireSession()
        }
      })
  }, [auth, expireSession, mergeRegistrations, ready])

  useEffect(() => {
    if (!ready || !auth.token) {
      setNotificationStatus("idle")
      setNotificationPreferences(null)
      setState((current) => (current.notifications.length === 0 ? current : { ...current, notifications: [] }))
      return
    }

    fetchNotificationPreferences(auth)
      .then(setNotificationPreferences)
      .catch((error) => {
        if (isUnauthorizedError(error)) {
          expireSession()
        }
      })

    fetchNotificationInbox(auth, true)
      .then((notifications) => {
        setState((current) => ({ ...current, notifications: mergeNotifications(current.notifications, notifications) }))
      })
      .catch((error) => {
        if (isUnauthorizedError(error)) {
          expireSession()
        }
      })
  }, [auth, expireSession, ready])

  useEffect(() => {
    if (!ready || !auth.user || !auth.token) return
    if (route.startsWith("/login") || route.startsWith("/signup") || route.includes("reason=signed-out")) {
      navigate(resolvePostAuthRoute(auth.user.role))
      return
    }
    if (!canAccessRoute(route, auth.user)) {
      navigate(resolveSafeRouteForRole(auth.user.role))
    }
  }, [auth.token, auth.user, navigate, ready, route])

  useNotificationStream({
    auth,
    ready,
    navigate,
    expireSession,
    refreshSession,
    mergeRegistrations,
    recentLocalBookingIdsRef,
    setPendingPublishedEvents,
    setNotificationLatencyMs,
    setNotificationStatus,
    setState,
  })

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await fetch(`${apiBaseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })
      if (!response.ok) {
        throw await toAuthError(response, "Authentication failed.")
      }
      const authResponse = (await response.json()) as AuthResponse
      handleAuthenticated(authResponse)
      const normalized = normalizeAuthResponse(authResponse)
      return userFromAuth({
        token: normalized.accessToken,
        refreshToken: normalized.refreshToken,
        expiresAtUtc: normalized.expiresAtUtc,
        user: normalized.user,
      }) as User
    },
    [handleAuthenticated],
  )

  const signup = useCallback(
    async (input: { name: string; email: string; password: string }) => {
      const response = await fetch(`${apiBaseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: input.email,
          password: input.password,
          displayName: input.name,
        }),
      })
      if (!response.ok) {
        throw await toAuthError(response, "Authentication failed.")
      }
      const authResponse = (await response.json()) as AuthResponse
      handleAuthenticated(authResponse)
      const normalized = normalizeAuthResponse(authResponse)
      return userFromAuth({
        token: normalized.accessToken,
        refreshToken: normalized.refreshToken,
        expiresAtUtc: normalized.expiresAtUtc,
        user: normalized.user,
      }) as User
    },
    [handleAuthenticated],
  )

  const logout = useCallback(() => {
    const refreshToken = auth.refreshToken

    markSignedOut()
    clearAuth()
    setAuth(emptyAuthState)
    setPendingPublishedEvents([])
    setNotificationPreferences(null)
    setNotificationStatus("idle")
    setState((current) => ({
      ...current,
      registrations: [],
      users: [],
      notifications: [],
      events: [],
    }))

    if (refreshToken) {
      void fetch(`${apiBaseUrl}/api/auth/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      }).catch(() => {
        // Best-effort server-side refresh token revocation.
      })
    }

    navigate(`/login/?reason=signed-out&ts=${Date.now()}`)
  }, [auth.refreshToken, navigate])

  const setLocalPassword = useCallback(
    async (password: string) => {
      await withSessionHandling(async () => {
        const response = await fetch(`${apiBaseUrl}/api/auth/password`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${auth.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ password }),
        })

        if (!response.ok) {
          throw await toAuthError(response, "Unable to save your password.")
        }

        handleAuthenticated((await response.json()) as AuthResponse)
      })
    },
    [auth.token, handleAuthenticated, withSessionHandling],
  )

  const updateProfile = useCallback(
    async (input: { name: string }) => {
      if (!auth.user) throw new ApiError(401, "You must be signed in.")

      return withSessionHandling(async () => {
        const authResponse = await updateProfileRequest(auth, input)
        const normalizedResponse = normalizeAuthResponse(authResponse)
        const nextAuth = {
          token: normalizedResponse.accessToken,
          refreshToken: normalizedResponse.refreshToken,
          expiresAtUtc: normalizedResponse.expiresAtUtc,
          user: normalizedResponse.user,
        }

        applyAuthenticatedState(nextAuth)
        return userFromAuth(nextAuth) as User
      })
    },
    [applyAuthenticatedState, auth, withSessionHandling],
  )

  const updateNotificationPreferences = useCallback(
    async (preferences: NotificationPreferences) => {
      return withSessionHandling(async () => {
        const saved = await saveNotificationPreferences(auth, preferences)
        setNotificationPreferences(saved)
        return saved
      })
    },
    [auth, withSessionHandling],
  )

  const markNotificationRead = useCallback(
    async (id: string) => {
      return withSessionHandling(async () => {
        if (!auth.token) throw new ApiError(401, "You must be signed in.")

        const response = await fetch(`${apiBaseUrl}/api/notifications/inbox/${id}/read`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${auth.token}`,
          },
        })

        if (response.ok) {
          console.debug("markNotificationRead: success", { id, user: auth.user?.id })
          const now = new Date().toISOString()
          setState((current) => ({
            ...current,
            notifications: current.notifications.map((n) => (n.id === id ? { ...n, readAt: now } : n)),
          }))
          return
        }

        if (response.status === 404) {
          console.debug("markNotificationRead: not found", { id, user: auth.user?.id })
          setState((current) => ({ ...current, notifications: current.notifications.filter((n) => n.id !== id) }))
          return
        }

        console.debug("markNotificationRead: failed", { id, status: response.status, user: auth.user?.id })
        throw new ApiError(response.status, "Unable to mark notification as read.")
      })
    },
    [auth, withSessionHandling],
  )

  const markAllNotificationsRead = useCallback(
    async () => {
      return withSessionHandling(async () => {
        await markAllNotificationsReadRequest(auth)
        const now = new Date().toISOString()
        setState((current) => ({
          ...current,
          notifications: current.notifications.map((n) => (n.readAt ? n : { ...n, readAt: now })),
        }))
      })
    },
    [auth, withSessionHandling],
  )

  const setUserRole = useCallback(
    async (userId: string, role: User["role"]) => {
      return withSessionHandling(async () => {
        const existingUser = state.users.find((entry) => entry.id === userId)
        if (!existingUser) {
          throw new ApiError(404, "User not found in the current admin view.")
        }

        const updatedUser = await updateAdminUserRole(auth, existingUser, role)
        setState((current) => ({
          ...current,
          users: upsertUser(current.users, updatedUser),
        }))
        return updatedUser
      })
    },
    [auth, state.users, withSessionHandling],
  )

  const createEvent = useCallback(
    async (input: EventInput) => {
      return withSessionHandling(async () => {
        const created = await upsertEvent(auth, { ...input, status: "DRAFT" })
        setState((current) => ({ ...current, events: [created, ...current.events] }))
        navigate(`/dashboard/manage?event=${created.id}`)
        return created
      })
    },
    [auth, navigate, withSessionHandling],
  )

  const updateEvent = useCallback(
    async (id: string, input: EventInput) => {
      return withSessionHandling(async () => {
        const updated = await upsertEvent(auth, input, id)
        setState((current) => ({
          ...current,
          events: current.events.map((event) => (event.id === updated.id ? updated : event)),
        }))
        return updated
      })
    },
    [auth, withSessionHandling],
  )

  const publishEvent = useCallback(
    async (id: string) => {
      await withSessionHandling(async () => {
        const event = state.events.find((entry) => entry.id === id) ?? (await fetchEvent(id, auth))
        const updated = await publishEventRequest(auth, event)
        setState((current) => ({
          ...current,
          events: current.events.map((entry) => (entry.id === updated.id ? updated : entry)),
        }))
      })
    },
    [auth, state.events, withSessionHandling],
  )

  const cancelEvent = useCallback(
    async (id: string) => {
      await withSessionHandling(async () => {
        const event = state.events.find((entry) => entry.id === id) ?? (await fetchEvent(id, auth))
        const updated = await cancelEventRequest(auth, event)
        setState((current) => ({
          ...current,
          events: current.events.map((entry) => (entry.id === updated.id ? updated : entry)),
        }))
      })
    },
    [auth, state.events, withSessionHandling],
  )

  const startCheckIn = useCallback(
    async (eventId: string) => {
      return withSessionHandling(async () => {
        const updated = await startEventCheckInRequest(auth, eventId)
        setState((current) => ({
          ...current,
          events: current.events.map((event) => (event.id === updated.id ? updated : event)),
        }))
        return updated
      })
    },
    [auth, withSessionHandling],
  )

  const checkInRegistration = useCallback(
    async (eventId: string, registrationId: string) => {
      return withSessionHandling(async () => {
        const result = await checkInEventRegistrationRequest(auth, eventId, registrationId)
        applyCheckInResult(result)
        return result.registration
      })
    },
    [applyCheckInResult, auth, withSessionHandling],
  )

  const verifyTicket = useCallback(
    async (eventId: string, payload: string) => {
      return withSessionHandling(async () => {
        const result = await verifyEventTicketRequest(auth, eventId, payload)
        applyCheckInResult(result)
        return result.registration
      })
    },
    [applyCheckInResult, auth, withSessionHandling],
  )

  const registerForEvent = useCallback(
    async (eventId: string) => {
      return withSessionHandling(async () => {
        const registration = await registerForEventRequest(auth, eventId)
        mergeRegistrations([registration])
        // Track recent local bookings to suppress duplicate SSE toasts
        if (registration?.id) {
          recentLocalBookingIdsRef.current.add(registration.id)
          setTimeout(() => recentLocalBookingIdsRef.current.delete(registration.id), 10000)
        }
        await refreshEvents()
        return registration
      })
    },
    [auth, mergeRegistrations, refreshEvents, withSessionHandling],
  )

  const cancelRegistration = useCallback(
    async (registrationId: string) => {
      await withSessionHandling(async () => {
        await cancelRegistrationRequest(auth, registrationId)
        setState((current) => ({
          ...current,
          registrations: current.registrations.map((registration) =>
            registration.id === registrationId ? { ...registration, status: "CANCELLED" } : registration,
          ),
        }))
        await refreshEvents()
        if (auth.token) {
          const registrations = await fetchMyRegistrations(auth)
          mergeRegistrations(registrations)
        }
      })
    },
    [auth, mergeRegistrations, refreshEvents, withSessionHandling],
  )

  const fetchRegistrationTicket = useCallback(
    async (registrationId: string) => {
      return withSessionHandling(async () => {
        const ticket = await fetchRegistrationTicketRequest(auth, registrationId)
        applyRegistrationTicket(ticket)
        return ticket
      })
    },
    [applyRegistrationTicket, auth, withSessionHandling],
  )

  const resetData = useCallback(async () => {
    localStorage.removeItem(authStorageKey)
    setAuth(emptyAuthState)
    setPendingPublishedEvents([])
    setState(emptyState())
    navigate("/")
  }, [navigate])

  const value: StoreContextValue = {
    ready,
    state,
    auth,
    pendingPublishedEvents,
    notificationStatus,
    notificationLatencyMs,
    notificationPreferences,
    currentUser,
    route,
    filters,
    setFilters,
    navigate,
    handleAuthenticated,
    setLocalPassword,
    refreshEvents,
    revealPendingPublishedEvents,
    loadOrganizerCollections,
    signup,
    login,
    logout,
    updateProfile,
    updateNotificationPreferences,
    markNotificationRead,
    markAllNotificationsRead,
    setUserRole,
    createEvent,
    updateEvent,
    publishEvent,
    cancelEvent,
    startCheckIn,
    checkInRegistration,
    verifyTicket,
    registerForEvent,
    cancelRegistration,
    fetchRegistrationTicket,
    resetData,
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

function useNotificationStream({
  auth,
  ready,
  navigate,
  expireSession,
  refreshSession,
  mergeRegistrations,
  recentLocalBookingIdsRef,
  setPendingPublishedEvents,
  setNotificationLatencyMs,
  setNotificationStatus,
  setState,
}: {
  auth: AuthState
  ready: boolean
  navigate: (route: string) => void
  expireSession: (reason?: SessionEndReason) => void
  refreshSession: () => Promise<AuthState | null>
  mergeRegistrations: (incoming: Registration[]) => void
  recentLocalBookingIdsRef: MutableRefObject<Set<string>>
  setPendingPublishedEvents: Dispatch<SetStateAction<SchoolEvent[]>>
  setNotificationLatencyMs: Dispatch<SetStateAction<number | null>>
  setNotificationStatus: Dispatch<SetStateAction<NotificationConnectionState>>
  setState: Dispatch<SetStateAction<DBState>>
}) {
  const streamRef = useRef<EventSource | null>(null)
  const recentNotificationKeysRef = useRef<Map<string, number>>(new Map())

  useEffect(() => {
    if (streamRef.current) {
      console.debug("SSE replacing existing stream", { user: auth.user?.id })
      streamRef.current.close()
      streamRef.current = null
    }

    if (!ready || !auth.token) {
      setNotificationStatus("idle")
      return
    }

    let pollInterval: number | null = null
    let consecutiveErrors = 0
    const sseFailureThreshold = isTauriRuntime() ? 1 : 3

    const pollInbox = async () => {
      try {
        const notifications = await fetchNotificationInbox(auth, true)
        setState((current) => ({
          ...current,
          notifications: mergeNotifications(current.notifications, notifications),
        }))
      } catch (error) {
        if (isUnauthorizedError(error)) {
          expireSession()
        }
      }
    }

    const startPolling = () => {
      if (pollInterval !== null) {
        return
      }

      pollInterval = window.setInterval(() => {
        void pollInbox()
      }, 45_000)
      void pollInbox()
    }

    const stopPolling = () => {
      if (pollInterval !== null) {
        window.clearInterval(pollInterval)
        pollInterval = null
      }
    }

    const connectedAt = Date.now()
    const streamUrl = buildNotificationStreamUrl(auth.token)
    console.debug("SSE EventSource instantiation", {
      url: streamUrl,
      status: "RECONNECTING",
      user: auth.user?.id,
    })
    const stream = new EventSource(streamUrl)
    streamRef.current = stream
    recentNotificationKeysRef.current.clear()
    setNotificationStatus("reconnecting")
    console.debug("SSE connection state", {
      status: "RECONNECTING",
      latencyMs: null,
      user: auth.user?.id,
    })

    const markConnected = (event?: Event) => {
      if (streamRef.current !== stream) return
      if (event) {
        debugStreamEvent(event)
      }
      consecutiveErrors = 0
      stopPolling()
      const latencyMs = Date.now() - connectedAt
      console.debug("SSE connection state", {
        status: "CONNECTED",
        latencyMs,
        user: auth.user?.id,
      })
      setNotificationStatus("connected")
      setNotificationLatencyMs(latencyMs)
    }

    const handlePing = (event: Event) => {
      if (streamRef.current !== stream) return
      debugStreamEvent(event)
      markConnected()
      const sentAt = Date.parse((JSON.parse((event as MessageEvent<string>).data) as { sentAtUtc?: string }).sentAtUtc || "")
      if (Number.isFinite(sentAt)) {
        const latencyMs = Math.max(Date.now() - sentAt, 0)
        setNotificationLatencyMs(latencyMs)
        console.debug("SSE connection state", {
          status: "CONNECTED",
          latencyMs,
          user: auth.user?.id,
        })
      }
    }

    const handleNotification = (event: Event) => {
      if (streamRef.current !== stream) return
      debugStreamEvent(event)

      const notification = normalizeStreamNotification(
        JSON.parse((event as MessageEvent<string>).data) as Record<string, unknown>,
      )

      if (!shouldProcessNotification(recentNotificationKeysRef.current, notification)) {
        console.debug("SSE duplicate suppressed", {
          id: notification.id,
          jobId: notification.jobId,
          type: notification.type,
        })
        return
      }

      setState((current) => {
        const nextState = applyNotificationBatchToState(current, [notification])
        console.debug("SSE local state mutation complete", {
          mutation: "notification_merge",
          notificationId: notification.id,
          notificationCount: nextState.notifications.length,
          eventCount: nextState.events.length,
        })
        return nextState
      })

      try {
        const payload = notification.payload as any
        const incomingBookingId = (payload && (payload.bookingId || (payload.data && payload.data.bookingId))) as string | undefined
        const incomingEventId = payload && (payload.eventId || (payload.data && payload.data.eventId))
        const shouldMergeRegistration =
          notification.type === "RegistrationConfirmed" ||
          notification.type === "RegistrationWaitlisted" ||
          notification.type === "RegistrationAttended" ||
          notification.type === "RegistrationDemotedToWaitlist" ||
          notification.type === "WaitlistPromoted" ||
          notification.type === "WaitlistPositionChanged"

        if (shouldMergeRegistration && incomingBookingId && incomingEventId && auth.user) {
          const statusRaw = payload.status ?? (payload.data && payload.data.status)
          const mappedStatus = mapRegistrationStatusFromNotification(statusRaw, notification.type)

          const registration: Registration = {
            id: incomingBookingId,
            eventId: incomingEventId,
            userId: auth.user.id,
            eventTitle: payload.eventTitle || payload.title || "",
            userName: auth.user.displayName || auth.user.email,
            userEmail: auth.user.email || "",
            status: mappedStatus as Registration["status"],
            registeredAt: payload.registeredAtUtc || payload.confirmedAtUtc || new Date().toISOString(),
            waitlistPosition: payload.waitlistPosition ?? payload.position ?? null,
            startsAt: payload.startsAtUtc || "",
            endsAt: payload.endsAtUtc || "",
            location: payload.location || "",
          }

          mergeRegistrations([registration])
        }
      } catch (err) {
        console.debug("Failed to merge registration from notification", err)
      }

      const bookingId = extractNotificationBookingId(notification)

      if (notification.type === "UserRoleDemoted" || notification.type === "UserRoleUpdated") {
        toast.info(notification.subject, { description: notification.body })
        return
      }

      if (bookingId && recentLocalBookingIdsRef.current.has(bookingId)) {
        setTimeout(() => recentLocalBookingIdsRef.current.delete(bookingId), 10000)
        return
      }

      toast(notification.subject, { description: notification.body })
    }

    const handleNotificationHistory = (event: Event) => {
      if (streamRef.current !== stream) return
      debugStreamEvent(event)

      try {
        const payload = JSON.parse((event as MessageEvent<string>).data) as unknown
        if (!Array.isArray(payload)) {
          return
        }

        const notifications = payload.flatMap((entry) =>
          entry && typeof entry === "object" && !Array.isArray(entry)
            ? [normalizeStreamNotification(entry as Record<string, unknown>)]
            : [],
        )

        notifications.forEach((notification) => rememberNotification(recentNotificationKeysRef.current, notification))

        setState((current) => {
          const nextState = applyNotificationBatchToState(current, notifications)
          console.debug("SSE local state mutation complete", {
            mutation: "notification_history_merge",
            notificationCount: nextState.notifications.length,
            eventCount: nextState.events.length,
          })
          return nextState
        })
      } catch (err) {
        console.debug("Failed to apply notification history", err)
      }
    }

    const handleEventCountersUpdated = (event: Event) => {
      if (streamRef.current !== stream) return
      debugStreamEvent(event)

      try {
        const payload = JSON.parse((event as MessageEvent<string>).data) as {
          eventId: string
          confirmedCount?: number
          attendedCount?: number
          waitlistCount?: number
        }
        if (!payload || !payload.eventId) return

        setState((current) => {
          let changed = false
          const nextEvents = current.events.map((existingEvent) => {
            if (existingEvent.id !== payload.eventId) {
              return existingEvent
            }

            changed = true
            return {
              ...existingEvent,
              confirmedCount:
                typeof payload.confirmedCount === "number"
                  ? payload.confirmedCount
                  : existingEvent.confirmedCount,
              attendedCount:
                typeof payload.attendedCount === "number"
                  ? payload.attendedCount
                  : existingEvent.attendedCount,
              waitlistCount:
                typeof payload.waitlistCount === "number"
                  ? payload.waitlistCount
                  : existingEvent.waitlistCount,
            }
          })

          if (!changed) {
            return current
          }

          console.debug("SSE local state mutation complete", {
            mutation: "event_stats_changed",
            eventId: payload.eventId,
            confirmedCount: payload.confirmedCount,
            attendedCount: payload.attendedCount,
            waitlistCount: payload.waitlistCount,
          })
          return {
            ...current,
            events: nextEvents,
          }
        })
        setPendingPublishedEvents((currentPending) => {
          let changed = false
          const nextPending = currentPending.map((existingEvent) => {
            if (existingEvent.id !== payload.eventId) {
              return existingEvent
            }

            changed = true
            return {
              ...existingEvent,
              confirmedCount:
                typeof payload.confirmedCount === "number"
                  ? payload.confirmedCount
                  : existingEvent.confirmedCount,
              attendedCount:
                typeof payload.attendedCount === "number"
                  ? payload.attendedCount
                  : existingEvent.attendedCount,
              waitlistCount:
                typeof payload.waitlistCount === "number"
                  ? payload.waitlistCount
                  : existingEvent.waitlistCount,
            }
          })

          if (changed) {
            console.debug("SSE local state mutation complete", {
              mutation: "pending_event_stats_changed",
              eventId: payload.eventId,
              pendingCount: nextPending.length,
            })
          }
          return nextPending
        })
      } catch (err) {
        console.debug("Failed to apply event_counters_updated", err)
      }
    }

    const handleEventLifecycle = (event: Event) => {
      if (streamRef.current !== stream) return
      debugStreamEvent(event)

      try {
        const payload = normalizeEvent(JSON.parse((event as MessageEvent<string>).data) as EventApiResponse)
        if (!payload.id) return

        if (event.type === "EVENT_PUBLISHED" && auth.user?.role === "Student") {
          setPendingPublishedEvents((currentPending) => {
            const nextPending = upsertEventEntry(currentPending, payload)
            console.debug("SSE local state mutation complete", {
              mutation: "queue_published_event",
              eventId: payload.id,
              pendingCount: nextPending.length,
            })
            return nextPending
          })
          return
        }

        if (event.type === "EVENT_CANCELLED") {
          setPendingPublishedEvents((currentPending) => {
            const nextPending = currentPending.filter((pendingEvent) => pendingEvent.id !== payload.id)
            if (nextPending.length !== currentPending.length) {
              console.debug("SSE local state mutation complete", {
                mutation: "drop_cancelled_pending_event",
                eventId: payload.id,
                pendingCount: nextPending.length,
              })
            }
            return nextPending
          })
        }

        setState((current) => {
          const nextEvents = upsertEventEntry(current.events, payload)
          console.debug("SSE local state mutation complete", {
            mutation: "event_lifecycle",
            eventType: event.type,
            eventId: payload.id,
            eventCount: nextEvents.length,
          })
          return {
            ...current,
            events: nextEvents,
          }
        })
      } catch (err) {
        console.debug("Failed to apply realtime event lifecycle payload", err)
      }
    }

    const handleRoleUpdated = (event: Event) => {
      if (streamRef.current !== stream) return
      debugStreamEvent(event)
      void refreshSession()
        .then((nextAuth) => {
          if (!nextAuth?.user) return
          const currentRoute = getCurrentRoute()
          if (!canAccessRoute(currentRoute, nextAuth.user)) {
            navigate(resolveSafeRouteForRole(nextAuth.user.role))
          }
        })
        .catch(() => {
          // refreshSession only clears the session on 401 responses.
        })
    }

    const handleError = (err: Event) => {
      if (streamRef.current !== stream) return
      consecutiveErrors += 1
      console.debug("SSE error", err)
      console.debug("SSE connection state", {
        status: consecutiveErrors >= sseFailureThreshold ? "OFFLINE" : "RECONNECTING",
        latencyMs: Date.now() - connectedAt,
        user: auth.user?.id,
      })

      if (consecutiveErrors >= sseFailureThreshold) {
        setNotificationStatus("offline")
        startPolling()
        return
      }

      setNotificationStatus("reconnecting")
    }

    stream.onopen = () => markConnected()

    stream.addEventListener("connected", markConnected)
    stream.addEventListener("ping", handlePing)
    stream.addEventListener("notification_history", handleNotificationHistory)
    stream.addEventListener("notification", handleNotification)
    stream.addEventListener("ROLE_UPDATED", handleRoleUpdated)
    stream.addEventListener("EVENT_PUBLISHED", handleEventLifecycle)
    stream.addEventListener("EVENT_UPDATED", handleEventLifecycle)
    stream.addEventListener("EVENT_CANCELLED", handleEventLifecycle)
    stream.addEventListener("EVENT_STATS_CHANGED", handleEventCountersUpdated)
    stream.addEventListener("event_counters_updated", handleEventCountersUpdated)
    stream.onerror = handleError

    if (isTauriRuntime()) {
      startPolling()
    }

    return () => {
      stopPolling()
      stream.onopen = null
      stream.removeEventListener("connected", markConnected)
      stream.removeEventListener("ping", handlePing)
      stream.removeEventListener("notification_history", handleNotificationHistory)
      stream.removeEventListener("notification", handleNotification)
      stream.removeEventListener("ROLE_UPDATED", handleRoleUpdated)
      stream.removeEventListener("EVENT_PUBLISHED", handleEventLifecycle)
      stream.removeEventListener("EVENT_UPDATED", handleEventLifecycle)
      stream.removeEventListener("EVENT_CANCELLED", handleEventLifecycle)
      stream.removeEventListener("EVENT_STATS_CHANGED", handleEventCountersUpdated)
      stream.removeEventListener("event_counters_updated", handleEventCountersUpdated)
      stream.onerror = null

      if (streamRef.current === stream) {
        console.debug("SSE closing", { user: auth.user?.id })
        streamRef.current = null
        stream.close()
        setNotificationStatus("offline")
      } else {
        stream.close()
      }
    }
  }, [
    auth,
    expireSession,
    navigate,
    refreshSession,
    mergeRegistrations,
    ready,
    recentLocalBookingIdsRef,
    setPendingPublishedEvents,
    setNotificationLatencyMs,
    setNotificationStatus,
    setState,
  ])
}

function debugStreamEvent(event: Event) {
  const payload = "data" in event ? (event as MessageEvent<string>).data : undefined
  console.debug(`[SSE STREAM EVENT INTERCEPTED] Type: ${event.type} | Payload: ${JSON.stringify(payload)}`)
}

export function useStore() {
  const context = useContext(StoreContext)
  if (!context) {
    throw new Error("useStore must be used within StoreProvider")
  }
  return context
}

export function confirmedCount(state: DBState, eventId: string): number {
  const aggregateCount = state.events.find((event) => event.id === eventId)?.confirmedCount
  if (typeof aggregateCount === "number") {
    return aggregateCount
  }

  return state.registrations.filter(
    (registration) => registration.eventId === eventId && registration.status === "CONFIRMED",
  ).length
}

export function attendedCount(state: DBState, eventId: string): number {
  const aggregateCount = state.events.find((event) => event.id === eventId)?.attendedCount
  if (typeof aggregateCount === "number") {
    return aggregateCount
  }

  return state.registrations.filter(
    (registration) => registration.eventId === eventId && registration.status === "ATTENDED",
  ).length
}

export function occupiedCount(state: DBState, eventId: string): number {
  return confirmedCount(state, eventId) + attendedCount(state, eventId)
}

export function waitlistCount(state: DBState, eventId: string): number {
  const aggregateCount = state.events.find((event) => event.id === eventId)?.waitlistCount
  if (typeof aggregateCount === "number") {
    return aggregateCount
  }

  return state.registrations.filter(
    (registration) => registration.eventId === eventId && registration.status === "WAITLISTED",
  ).length
}

export function waitlistFor(state: DBState, eventId: string): Registration[] {
  const rows = state.registrations
    .filter((registration) => registration.eventId === eventId && registration.status === "WAITLISTED")
    .sort((a, b) => {
      const aPosition = a.waitlistPosition ?? Number.MAX_SAFE_INTEGER
      const bPosition = b.waitlistPosition ?? Number.MAX_SAFE_INTEGER
      return aPosition - bPosition || a.registeredAt.localeCompare(b.registeredAt)
    })

  return rows
}

export function confirmedFor(state: DBState, eventId: string): Registration[] {
  return state.registrations
    .filter((registration) => registration.eventId === eventId && registration.status === "CONFIRMED")
    .sort((a, b) => a.registeredAt.localeCompare(b.registeredAt))
}

export function checkInRosterFor(state: DBState, eventId: string): Registration[] {
  return state.registrations
    .filter(
      (registration) =>
        registration.eventId === eventId &&
        (registration.status === "CONFIRMED" || registration.status === "ATTENDED"),
    )
    .sort((a, b) => a.registeredAt.localeCompare(b.registeredAt))
}

export function activeRegistration(
  state: DBState,
  eventId: string,
  userId: string,
): Registration | undefined {
  return state.registrations.find(
    (registration) =>
      registration.eventId === eventId &&
      registration.userId === userId &&
      registration.status !== "CANCELLED",
  )
}

export function waitlistPosition(state: DBState, registration: Registration): number | null {
  if (registration.status !== "WAITLISTED") return null
  if (registration.waitlistPosition) return registration.waitlistPosition
  const list = waitlistFor(state, registration.eventId)
  const index = list.findIndex((entry) => entry.id === registration.id)
  return index === -1 ? null : index + 1
}

function resolvePostAuthRoute(role?: string | null) {
  return role === "Student" ? "/dashboard/browse" : "/dashboard/manage"
}

function authStateFromCallbackUrl(callbackUrl: string): AuthState | null {
  try {
    const url = new URL(callbackUrl)
    const token = url.searchParams.get("token")
    const refreshToken = url.searchParams.get("refreshToken")
    if (!token || !refreshToken) {
      return null
    }

    return {
      token,
      refreshToken,
      expiresAtUtc: decodeJwtExpiresAt(token),
      user: decodeJwtUser(token),
    }
  } catch {
    return null
  }
}

function normalizeAppRoute(route: string) {
  if (!route) {
    return "/"
  }

  const [pathWithSearch = "/", hash = ""] = route.split("#")
  const [pathname, search = ""] = pathWithSearch.split("?")
  const normalizedHash = hash ? `#${hash}` : ""
  if (!pathname || pathname === "/") {
    return search ? `/?${search}${normalizedHash}` : `/${normalizedHash}`
  }

  if (pathname.endsWith("/") || pathname.includes(".")) {
    return search ? `${pathname}?${search}${normalizedHash}` : `${pathname}${normalizedHash}`
  }

  return search ? `${pathname}/?${search}${normalizedHash}` : `${pathname}/${normalizedHash}`
}

function getCurrentRoute() {
  return normalizeAppRoute(`${window.location.pathname}${window.location.search}${window.location.hash}`)
}

function upsertUser(users: User[], user: User) {
  return [...users.filter((entry) => entry.id !== user.id), user]
}

function upsertEventEntry(events: SchoolEvent[], event: SchoolEvent) {
  const existingIndex = events.findIndex((entry) => entry.id === event.id)
  if (existingIndex === -1) {
    return [event, ...events]
  }

  return events.map((entry) => (entry.id === event.id ? event : entry))
}

function mergeUsersFromRegistrations(users: User[], registrations: Registration[]) {
  const usersById = new Map(users.map((user) => [user.id, user]))
  registrations.forEach((registration) => {
    if (registration.userId && (registration.userName || registration.userEmail)) {
      usersById.set(registration.userId, {
        id: registration.userId,
        name: registration.userName || registration.userEmail || "Unknown",
        email: registration.userEmail || "",
        role: "student",
      })
    }
  })
  return Array.from(usersById.values())
}

function mergeNotifications(existing: NotificationMessage[], incoming: NotificationMessage[]) {
  const byId = new Map(existing.map((notification) => [notification.id, notification]))

  // build secondary indices for deduplication
  const byJobId = new Map<string, NotificationMessage>()
  const byBookingId = new Map<string, NotificationMessage>()
  for (const n of existing) {
    if (n.jobId) byJobId.set(n.jobId, n)
    const bid = (n.payload && ((n.payload as any).bookingId || ((n.payload as any).data && (n.payload as any).data.bookingId))) as string | undefined
    if (bid) byBookingId.set(bid, n)
  }

  for (const incomingItem of incoming) {
    if (byId.has(incomingItem.id)) {
      const existingItem = byId.get(incomingItem.id)!
      byId.set(incomingItem.id, { ...existingItem, ...incomingItem, readAt: existingItem.readAt || incomingItem.readAt })
      continue
    }

    // dedupe by jobId
    if (incomingItem.jobId && byJobId.has(incomingItem.jobId)) {
      const existingItem = byJobId.get(incomingItem.jobId)!
      byId.delete(existingItem.id)
      byId.set(incomingItem.id, { ...existingItem, ...incomingItem, readAt: existingItem.readAt || incomingItem.readAt })
      byJobId.set(incomingItem.jobId, incomingItem)
      const bid = (incomingItem.payload && ((incomingItem.payload as any).bookingId || ((incomingItem.payload as any).data && (incomingItem.payload as any).data.bookingId))) as string | undefined
      if (bid) byBookingId.set(bid, incomingItem)
      continue
    }

    // dedupe by bookingId
    const incomingBookingId = (incomingItem.payload && ((incomingItem.payload as any).bookingId || ((incomingItem.payload as any).data && (incomingItem.payload as any).data.bookingId))) as string | undefined
    if (incomingBookingId && byBookingId.has(incomingBookingId)) {
      const existingItem = byBookingId.get(incomingBookingId)!
      byId.delete(existingItem.id)
      byId.set(incomingItem.id, { ...existingItem, ...incomingItem, readAt: existingItem.readAt || incomingItem.readAt })
      if (incomingItem.jobId) byJobId.set(incomingItem.jobId, incomingItem)
      byBookingId.set(incomingBookingId, incomingItem)
      continue
    }

    byId.set(incomingItem.id, incomingItem)
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

function applyNotificationBatchToState(current: DBState, incoming: NotificationMessage[]) {
  if (incoming.length === 0) {
    return current
  }

  const nextEvents = incoming.reduce((events, notification) => applyEventUpdateFromNotification(events, notification), current.events)
  const nextNotifications = mergeNotifications(current.notifications, incoming)

  return {
    ...current,
    events: nextEvents,
    notifications: nextNotifications,
  }
}

function shouldProcessNotification(cache: Map<string, number>, notification: NotificationMessage) {
  const now = pruneNotificationCache(cache)

  const key = createNotificationDedupKey(notification)
  const lastSeenAt = cache.get(key)
  if (typeof lastSeenAt === "number" && now - lastSeenAt < 3000) {
    return false
  }

  cache.set(key, now)
  return true
}

function rememberNotification(cache: Map<string, number>, notification: NotificationMessage) {
  const now = pruneNotificationCache(cache)
  cache.set(createNotificationDedupKey(notification), now)
}

function pruneNotificationCache(cache: Map<string, number>) {
  const now = Date.now()
  for (const [key, timestamp] of cache.entries()) {
    if (now - timestamp > 3000) {
      cache.delete(key)
    }
  }

  return now
}

function createNotificationDedupKey(notification: NotificationMessage) {
  if (notification.jobId) {
    return `job:${notification.jobId}`
  }

  if (notification.id) {
    return `id:${notification.id}`
  }

  return [
    notification.type,
    notification.subject,
    notification.body,
    extractNotificationEventId(notification) || "",
    extractNotificationBookingId(notification) || "",
    notification.createdAt,
  ].join("|")
}

function applyEventUpdateFromNotification(events: SchoolEvent[], notification: NotificationMessage) {
  const eventId = extractNotificationEventId(notification)
  if (!eventId) {
    return events
  }

  let changed = false
  const nextEvents = events.map((event) => {
    if (event.id !== eventId) {
      return event
    }

    const nextStatus =
      notification.type === "EventCancelled"
        ? "CANCELLED"
        : notification.type === "EventPublished"
          ? "PUBLISHED"
          : event.status
    const nextTitle = extractPayloadString(notification.payload, "eventTitle") || event.title
    const nextStartsAt = extractPayloadString(notification.payload, "startsAtUtc") || event.startsAt
    const nextEndsAt = extractPayloadString(notification.payload, "endsAtUtc") || event.endsAt
    const nextLocation = extractPayloadString(notification.payload, "location") || event.location
    const nextCategory = extractPayloadString(notification.payload, "category") || event.category
    const nextCapacity = extractPayloadNumber(notification.payload, "capacity") ?? event.capacity

    if (
      nextStatus === event.status &&
      nextTitle === event.title &&
      nextStartsAt === event.startsAt &&
      nextEndsAt === event.endsAt &&
      nextLocation === event.location &&
      nextCategory === event.category &&
      nextCapacity === event.capacity
    ) {
      return event
    }

    changed = true
    const nextEvent = {
      ...event,
      title: nextTitle,
      startsAt: nextStartsAt,
      endsAt: nextEndsAt,
      location: nextLocation,
      category: nextCategory,
      capacity: nextCapacity,
      status: nextStatus,
    } satisfies SchoolEvent

    return nextEvent
  })

  return changed ? nextEvents : events
}

function extractNotificationEventId(notification: NotificationMessage) {
  return extractPayloadString(notification.payload, "eventId")
}

function extractNotificationBookingId(notification: NotificationMessage) {
  return extractPayloadString(notification.payload, "bookingId")
}

function extractPayloadString(payload: Record<string, unknown>, key: string) {
  const direct = payload[key]
  if (typeof direct === "string" && direct.length > 0) {
    return direct
  }

  const nested = payload.data
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    const nestedValue = (nested as Record<string, unknown>)[key]
    if (typeof nestedValue === "string" && nestedValue.length > 0) {
      return nestedValue
    }
  }

  return null
}

function extractPayloadNumber(payload: Record<string, unknown>, key: string) {
  const direct = payload[key]
  if (typeof direct === "number" && Number.isFinite(direct)) {
    return direct
  }

  if (typeof direct === "string" && direct.trim().length > 0) {
    const parsed = Number(direct)
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }

  const nested = payload.data
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    const nestedValue = (nested as Record<string, unknown>)[key]
    if (typeof nestedValue === "number" && Number.isFinite(nestedValue)) {
      return nestedValue
    }

    if (typeof nestedValue === "string" && nestedValue.trim().length > 0) {
      const parsed = Number(nestedValue)
      if (Number.isFinite(parsed)) {
        return parsed
      }
    }
  }

  return null
}

function normalizeStreamNotification(entry: Record<string, unknown>): NotificationMessage {
  return {
    id: scalar(entry.id),
    jobId: scalar(entry.jobId) || undefined,
    type: scalar(entry.type) as NotificationMessage["type"],
    subject: scalar(entry.subject),
    body: scalar(entry.body),
    payload: typeof entry.payload === "object" && entry.payload !== null && !Array.isArray(entry.payload) ? entry.payload as Record<string, unknown> : {},
    createdAt: scalar(entry.createdAtUtc),
    readAt: scalar(entry.readAtUtc) || undefined,
  }
}

function scalar(value: unknown) {
  return typeof value === "string" ? value : ""
}

function mapRegistrationStatusFromNotification(
  status: unknown,
  notificationType: NotificationMessage["type"],
): Registration["status"] {
  if (status === 1 || status === "1" || status === "CONFIRMED" || status === "Confirmed") return "CONFIRMED"
  if (status === 2 || status === "2" || status === "WAITLISTED" || status === "Waitlisted") return "WAITLISTED"
  if (status === 3 || status === "3" || status === "CANCELLED" || status === "Cancelled") return "CANCELLED"
  if (status === 4 || status === "4" || status === "ATTENDED" || status === "Attended") return "ATTENDED"

  if (notificationType === "RegistrationWaitlisted" || notificationType === "WaitlistPositionChanged") {
    return "WAITLISTED"
  }

  if (notificationType === "RegistrationDemotedToWaitlist") {
    return "WAITLISTED"
  }

  if (notificationType === "RegistrationAttended") {
    return "ATTENDED"
  }

  if (notificationType === "RegistrationCancelled") {
    return "CANCELLED"
  }

  return "CONFIRMED"
}

async function toAuthError(response: Response, fallback: string) {
  const problem = await response.json().catch(() => null)
  return new ApiError(response.status, typeof problem?.detail === "string" ? problem.detail : fallback)
}
