export type OAuthPlatform = "web" | "desktop" | "android" | "ios"

type AuthRuntimeConfig = {
  apiBaseUrl: string
  platform: OAuthPlatform
}

export const authRuntimeConfig = resolveAuthRuntimeConfig()
export const apiBaseUrl = authRuntimeConfig.apiBaseUrl
export const platform = authRuntimeConfig.platform

export function buildOAuthLoginUrl(provider: string, targetPlatform: OAuthPlatform = platform) {
  return `${apiBaseUrl}/api/auth/login/${provider}/${targetPlatform}`
}

export async function launchOAuthLogin(provider: string) {
  const loginUrl = buildOAuthLoginUrl(provider)

  // Google blocks OAuth inside embedded WebViews (disallowed_useragent).
  // On every Tauri target (desktop, Android, iOS), hand off to the system browser.
  if (isTauriRuntime()) {
    const { openUrl } = await import("@tauri-apps/plugin-opener")
    await openUrl(loginUrl)
    return
  }

  window.location.assign(loginUrl)
}

export function isTauriRuntime() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window
}

function resolveAuthRuntimeConfig(): AuthRuntimeConfig {
  const configuredBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim()
  if (!configuredBaseUrl) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL is required.")
  }

  const configuredPlatform = process.env.NEXT_PUBLIC_AUTH_PLATFORM?.trim().toLowerCase()
  if (isOAuthPlatform(configuredPlatform)) {
    return {
      apiBaseUrl: normalizeApiBaseUrl(configuredBaseUrl, configuredPlatform),
      platform: configuredPlatform,
    }
  }

  if (!isTauriRuntime()) {
    return {
      apiBaseUrl: configuredBaseUrl,
      platform: "web",
    }
  }

  const nativePlatform = resolveNativePlatform()
  return {
    apiBaseUrl: normalizeApiBaseUrl(configuredBaseUrl, nativePlatform),
    platform: nativePlatform,
  }
}

function isOAuthPlatform(value: string | undefined): value is OAuthPlatform {
  return value === "web" || value === "desktop" || value === "android" || value === "ios"
}

function resolveNativePlatform(): OAuthPlatform {
  if (typeof navigator === "undefined") return "desktop"
  if (/Android/i.test(navigator.userAgent)) return "android"
  if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) return "ios"
  return "desktop"
}

function normalizeApiBaseUrl(baseUrl: string, targetPlatform: OAuthPlatform) {
  if (targetPlatform !== "android") return baseUrl
  return baseUrl.replace("://localhost", "://10.0.2.2").replace("://127.0.0.1", "://10.0.2.2")
}
