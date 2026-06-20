import type { AuthResponse, AuthState, AuthUser, IdentityProvider } from "../types/auth";
import { authStorageKey } from "./runtime";

export function readStoredAuth(): AuthState {
  const stored = localStorage.getItem(authStorageKey);
  if (!stored) {
    return { token: "", user: null };
  }

  try {
    const parsed = JSON.parse(stored) as AuthState & { accessToken?: unknown };
    const token =
      (typeof parsed.token === "string" && parsed.token) ||
      (typeof parsed.accessToken === "string" && parsed.accessToken) ||
      "";
    const decodedUser = token ? decodeJwtUser(token) : null;
    const normalizedAuth = {
      token,
      user: decodedUser ?? (parsed.user ? normalizeAuthUser(parsed.user) : null),
    };

    // Migrate older storage payloads that used `accessToken` so protected API
    // requests continue to send the bearer token after a refresh.
    if (parsed.token !== normalizedAuth.token) {
      persistAuth(normalizedAuth);
    }

    return normalizedAuth;
  } catch {
    localStorage.removeItem(authStorageKey);
    return { token: "", user: null };
  }
}

export function persistAuth(auth: AuthState) {
  localStorage.setItem(authStorageKey, JSON.stringify(auth));
}

export function decodeJwtUser(token: string): AuthUser | null {
  const [, payload] = token.split(".");
  if (!payload) {
    return null;
  }

  try {
    const normalizedPayload = payload.replace(/-/g, "+").replace(/_/g, "/");
    const paddedPayload = normalizedPayload.padEnd(
      normalizedPayload.length + ((4 - (normalizedPayload.length % 4)) % 4),
      "=",
    );
    const json = JSON.parse(atob(paddedPayload)) as Record<string, unknown>;
    const providers = json.idp ? (Array.isArray(json.idp) ? json.idp : [json.idp]) : [];

    return normalizeAuthUser({
      id: json.sub,
      email: json.email,
      displayName: json.name,
      role:
        json["http://schemas.microsoft.com/ws/2008/06/identity/claims/role"] ??
        json.role ??
        "Student",
      linkedProviders: providers,
    });
  } catch {
    return null;
  }
}

export function normalizeAuthResponse(response: AuthResponse): AuthResponse {
  return {
    ...response,
    user: normalizeAuthUser(response.user),
  };
}

export function normalizeAuthUser(user: {
  id: unknown;
  email: unknown;
  displayName: unknown;
  role: unknown;
  linkedProviders: unknown[];
}): AuthUser {
  return {
    id: normalizeScalarValue(user.id),
    email: normalizeScalarValue(user.email),
    displayName: normalizeScalarValue(user.displayName),
    role: normalizeRoleValue(user.role),
    linkedProviders: normalizeLinkedProviders(user.linkedProviders),
  };
}

export function hasLocalPassword(user: AuthUser) {
  return user.linkedProviders.includes("Local");
}

export function isSuperAdmin(user: AuthUser) {
  return user.role === "SuperAdmin";
}

export function canManageEvents(user: AuthUser) {
  return user.role === "Organizer" || user.role === "SuperAdmin";
}

function normalizeLinkedProviders(providers: unknown[]): IdentityProvider[] {
  return providers
    .map((provider) => {
      if (provider === 1 || provider === "1" || provider === "Local") {
        return "Local";
      }

      if (provider === 2 || provider === "2" || provider === "Google") {
        return "Google";
      }

      if (provider === 3 || provider === "3" || provider === "GitHub") {
        return "GitHub";
      }

      return null;
    })
    .filter((provider): provider is IdentityProvider => provider !== null);
}

function normalizeRoleValue(role: unknown) {
  if (role === 1 || role === "1" || role === "Student") {
    return "Student";
  }

  if (role === 2 || role === "2" || role === "Organizer" || role === "Admin") {
    return "Organizer";
  }

  if (role === 3 || role === "3" || role === "SuperAdmin") {
    return "SuperAdmin";
  }

  return normalizeScalarValue(role);
}

function normalizeScalarValue(value: unknown) {
  if (Array.isArray(value)) {
    const firstString = value.find((item): item is string => typeof item === "string" && item.length > 0);
    return firstString ?? "";
  }

  return typeof value === "string" ? value : "";
}
