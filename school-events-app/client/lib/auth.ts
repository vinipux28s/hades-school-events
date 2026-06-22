import type { AuthResponse, AuthState, AuthUser, IdentityProvider } from "@/lib/types"

export const authStorageKey = "hades.auth"

export function readStoredAuth(): AuthState {
  if (typeof window === "undefined") {
    return { token: "", user: null }
  }

  const stored = window.localStorage.getItem(authStorageKey)
  if (!stored) {
    return { token: "", user: null }
  }

  try {
    const parsed = JSON.parse(stored) as AuthState & { accessToken?: unknown }
    const token =
      (typeof parsed.token === "string" && parsed.token) ||
      (typeof parsed.accessToken === "string" && parsed.accessToken) ||
      ""
    const decodedUser = token ? decodeJwtUser(token) : null
    const normalizedAuth = {
      token,
      user: decodedUser ?? (parsed.user ? normalizeAuthUser(parsed.user) : null),
    }

    if (parsed.token !== normalizedAuth.token) {
      persistAuth(normalizedAuth)
    }

    return normalizedAuth
  } catch {
    window.localStorage.removeItem(authStorageKey)
    return { token: "", user: null }
  }
}

export function persistAuth(auth: AuthState) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(authStorageKey, JSON.stringify(auth))
  }
}

export function clearAuth() {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(authStorageKey)
  }
}

export function decodeJwtUser(token: string): AuthUser | null {
  const [, payload] = token.split(".")
  if (!payload) {
    return null
  }

  try {
    const normalizedPayload = payload.replace(/-/g, "+").replace(/_/g, "/")
    const paddedPayload = normalizedPayload.padEnd(
      normalizedPayload.length + ((4 - (normalizedPayload.length % 4)) % 4),
      "=",
    )
    const json = JSON.parse(window.atob(paddedPayload)) as Record<string, unknown>
    const providers = json.idp ? (Array.isArray(json.idp) ? json.idp : [json.idp]) : []

    return normalizeAuthUser({
      id: json.sub,
      email: json.email,
      displayName: json.name,
      role:
        json["http://schemas.microsoft.com/ws/2008/06/identity/claims/role"] ??
        json.role ??
        "Student",
      linkedProviders: providers,
    })
  } catch {
    return null
  }
}

export function normalizeAuthResponse(response: AuthResponse): AuthResponse {
  return {
    ...response,
    user: normalizeAuthUser(response.user),
  }
}

export function normalizeAuthUser(user: {
  id: unknown
  email: unknown
  displayName: unknown
  role: unknown
  linkedProviders: unknown[]
}): AuthUser {
  return {
    id: normalizeScalarValue(user.id),
    email: normalizeScalarValue(user.email),
    displayName: normalizeScalarValue(user.displayName),
    role: normalizeRoleValue(user.role),
    linkedProviders: normalizeLinkedProviders(user.linkedProviders),
  }
}

export function canManageEvents(user: AuthUser | null) {
  return user?.role === "Organizer" || user?.role === "SuperAdmin"
}

export function hasLocalPassword(user: AuthUser) {
  return user.linkedProviders.includes("Local")
}

function normalizeLinkedProviders(providers: unknown[]): IdentityProvider[] {
  return providers
    .map((provider) => {
      if (provider === 1 || provider === "1" || provider === "Local") return "Local"
      if (provider === 2 || provider === "2" || provider === "Google") return "Google"
      if (provider === 3 || provider === "3" || provider === "GitHub") return "GitHub"
      return null
    })
    .filter((provider): provider is IdentityProvider => provider !== null)
}

function normalizeRoleValue(role: unknown) {
  if (role === 1 || role === "1" || role === "Student") return "Student"
  if (role === 2 || role === "2" || role === "Organizer" || role === "Admin") return "Organizer"
  if (role === 3 || role === "3" || role === "SuperAdmin") return "SuperAdmin"
  return normalizeScalarValue(role)
}

function normalizeScalarValue(value: unknown) {
  if (Array.isArray(value)) {
    const firstString = value.find((item): item is string => typeof item === "string" && item.length > 0)
    return firstString ?? ""
  }

  return typeof value === "string" ? value : ""
}
