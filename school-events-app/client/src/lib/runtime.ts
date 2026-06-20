import type { AuthRuntimeConfig, OAuthPlatform } from "../types/auth";

export const authStorageKey = "hades.auth";
export const authRuntimeConfig = resolveAuthRuntimeConfig();
export const apiBaseUrl = authRuntimeConfig.apiBaseUrl;
export const platform = authRuntimeConfig.platform;

export function isTauriRuntime() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function resolveAuthRuntimeConfig(): AuthRuntimeConfig {
  const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
  if (!configuredBaseUrl) {
    throw new Error("VITE_API_BASE_URL is required.");
  }

  const configuredPlatform = import.meta.env.VITE_AUTH_PLATFORM?.trim().toLowerCase();
  if (
    configuredPlatform === "web" ||
    configuredPlatform === "desktop" ||
    configuredPlatform === "android" ||
    configuredPlatform === "ios"
  ) {
    return {
      apiBaseUrl: normalizeApiBaseUrl(configuredBaseUrl, configuredPlatform),
      platform: configuredPlatform,
    };
  }

  if (!isTauriRuntime()) {
    return {
      apiBaseUrl: configuredBaseUrl,
      platform: "web",
    };
  }

  const nativePlatform = resolveNativePlatform();
  return {
    apiBaseUrl: normalizeApiBaseUrl(configuredBaseUrl, nativePlatform),
    platform: nativePlatform,
  };
}

function resolveNativePlatform(): OAuthPlatform {
  const userAgent = navigator.userAgent;
  if (/Android/i.test(userAgent)) {
    return "android";
  }

  if (/iPhone|iPad|iPod/i.test(userAgent)) {
    return "ios";
  }

  return "desktop";
}

function normalizeApiBaseUrl(baseUrl: string, targetPlatform: OAuthPlatform) {
  if (targetPlatform !== "android") {
    return baseUrl;
  }

  return baseUrl.replace("://localhost", "://10.0.2.2").replace("://127.0.0.1", "://10.0.2.2");
}

export function buildOAuthLoginUrl(provider: string, targetPlatform: OAuthPlatform) {
  return `${apiBaseUrl}/api/auth/login/${provider}/${targetPlatform}`;
}
