export type IdentityProvider = "Local" | "Google" | "GitHub";

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  role: string;
  linkedProviders: IdentityProvider[];
};

export type AuthResponse = {
  accessToken: string;
  expiresAtUtc: string;
  user: AuthUser;
};

export type AuthState = {
  token: string;
  user: AuthUser | null;
};

export type OAuthPlatform = "web" | "desktop" | "android" | "ios";

export type AuthRuntimeConfig = {
  apiBaseUrl: string;
  platform: OAuthPlatform;
};
