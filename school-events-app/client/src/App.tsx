import { FormEvent, MouseEvent, useEffect, useMemo, useState } from "react";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import { openUrl } from "@tauri-apps/plugin-opener";
import "./App.css";

type IdentityProvider = "Local" | "Google" | "GitHub";

type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  role: string;
  linkedProviders: IdentityProvider[];
};

type AuthResponse = {
  accessToken: string;
  expiresAtUtc: string;
  user: AuthUser;
};

type AuthState = {
  token: string;
  user: AuthUser | null;
};

type OAuthPlatform = "web" | "desktop" | "android" | "ios";
type AuthRuntimeConfig = {
  apiBaseUrl: string;
  platform: OAuthPlatform;
};

const authStorageKey = "hades.auth";
const authRuntimeConfig = resolveAuthRuntimeConfig();
const apiBaseUrl = authRuntimeConfig.apiBaseUrl;
const platform = authRuntimeConfig.platform;

function App() {
  const [route, setRoute] = useState(() => window.location.pathname);
  const [auth, setAuth] = useState<AuthState>(() => readStoredAuth());

  useEffect(() => {
    const onPopState = () => setRoute(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (route !== "/callback") {
      return;
    }

    const token = new URLSearchParams(window.location.search).get("token");
    if (token) {
      const nextAuth = { token, user: decodeJwtUser(token) };
      persistAuth(nextAuth);
      setAuth(nextAuth);
      navigate("/");
    }
  }, [route]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    const handleTokenExtraction = (url: string) => {
      if (!url.startsWith("hades-app://auth")) {
        return;
      }

      const token = new URL(url).searchParams.get("token");
      if (!token) {
        return;
      }

      const nextAuth = { token, user: decodeJwtUser(token) };
      persistAuth(nextAuth);
      setAuth(nextAuth);
      navigate("/");
    };

    const initDeepLinks = async () => {
      const initialUrls = await getCurrent();
      if (initialUrls && initialUrls.length > 0) {
        handleTokenExtraction(initialUrls[0]);
      }

      const detach = await onOpenUrl((urls) => {
        if (urls && urls.length > 0) {
          handleTokenExtraction(urls[0]);
        }
      });

      return detach;
    };

    initDeepLinks()
      .then((handler) => {
        unlisten = handler;
      })
      .catch(() => {
        unlisten = undefined;
      });

    return () => unlisten?.();
  }, []);

  function navigate(nextRoute: string) {
    window.history.pushState({}, "", nextRoute);
    setRoute(nextRoute);
  }

  function handleAuthenticated(response: AuthResponse) {
    const normalizedResponse = normalizeAuthResponse(response);
    const nextAuth = { token: normalizedResponse.accessToken, user: normalizedResponse.user };
    persistAuth(nextAuth);
    setAuth(nextAuth);
    navigate("/");
  }

  function handleLogout() {
    localStorage.removeItem(authStorageKey);
    setAuth({ token: "", user: null });
    navigate("/");
  }

  return (
    <main className="app-shell">
      <nav className="topbar" aria-label="Primary">
        <button className="brand-button" type="button" onClick={() => navigate("/")}>
          Hades Events
        </button>
        <div className="nav-actions">
          {auth.token ? (
            <button className="secondary-button" type="button" onClick={handleLogout}>
              Log out
            </button>
          ) : (
            <>
              <button className="secondary-button" type="button" onClick={() => navigate("/login")}>
                Sign in
              </button>
              <button className="primary-button" type="button" onClick={() => navigate("/signup")}>
                Sign up
              </button>
            </>
          )}
        </div>
      </nav>

      {route === "/login" && !auth.token ? (
        <AuthForm mode="login" onAuthenticated={handleAuthenticated} onNavigate={navigate} />
      ) : route === "/signup" && !auth.token ? (
        <AuthForm mode="signup" onAuthenticated={handleAuthenticated} onNavigate={navigate} />
      ) : auth.token && auth.user && !hasLocalPassword(auth.user) ? (
        <PasswordOnboarding auth={auth} onAuthenticated={handleAuthenticated} onLogout={handleLogout} />
      ) : (
        <Dashboard auth={auth} onNavigate={navigate} onLogout={handleLogout} />
      )}
    </main>
  );
}

function PasswordOnboarding({
  auth,
  onAuthenticated,
  onLogout,
}: {
  auth: AuthState;
  onAuthenticated: (response: AuthResponse) => void;
  onLogout: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch(`${apiBaseUrl}/api/auth/password`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${auth.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password }),
      });

      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        throw new Error(problem?.detail ?? "Unable to save your password.");
      }

      onAuthenticated((await response.json()) as AuthResponse);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save your password.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="auth-panel">
      <div className="auth-copy">
        <p className="eyebrow">Finish setup</p>
        <h1>Create your password</h1>
        <p className="muted-copy">
          Your account is linked to {auth.user?.linkedProviders.join(" and ") ?? "OAuth"}.
          Add a password now so you can also sign in with email and password.
        </p>
      </div>

      <form className="auth-form" onSubmit={submit}>
        <label>
          Email
          <input value={auth.user?.email ?? ""} type="email" disabled readOnly />
        </label>
        <label>
          New password
          <input
            value={password}
            onChange={(event) => setPassword(event.currentTarget.value)}
            type="password"
            minLength={8}
            maxLength={200}
            required
            autoComplete="new-password"
          />
        </label>
        <label>
          Confirm password
          <input
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.currentTarget.value)}
            type="password"
            minLength={8}
            maxLength={200}
            required
            autoComplete="new-password"
          />
        </label>

        {error ? <p className="form-error">{error}</p> : null}

        <button className="primary-button" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving..." : "Save password"}
        </button>
        <button className="text-button" type="button" onClick={onLogout}>
          Sign out instead
        </button>
      </form>
    </section>
  );
}

function Dashboard({
  auth,
  onNavigate,
  onLogout,
}: {
  auth: AuthState;
  onNavigate: (route: string) => void;
  onLogout: () => void;
}) {
  if (!auth.token) {
    return (
      <section className="dashboard empty-dashboard">
        <div>
          <p className="eyebrow">School events</p>
          <h1>Blank dashboard</h1>
          <p className="muted-copy">
            Sign in to manage your events, bookings, and profile from one account.
          </p>
        </div>
        <div className="hero-actions">
          <button className="primary-button" type="button" onClick={() => onNavigate("/login")}>
            Sign in
          </button>
          <button className="secondary-button" type="button" onClick={() => onNavigate("/signup")}>
            Sign up
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="dashboard">
      <div>
        <p className="eyebrow">Signed in</p>
        <h1>Blank dashboard</h1>
        <p className="muted-copy">
          You are authenticated as {auth.user?.displayName ?? auth.user?.email ?? "this user"}.
        </p>
      </div>
      <div className="profile-strip">
        <div>
          <span>Email</span>
          <strong>{auth.user?.email ?? "Unknown"}</strong>
        </div>
        <div>
          <span>Role</span>
          <strong>{auth.user?.role ?? "Unknown"}</strong>
        </div>
        <button className="secondary-button" type="button" onClick={onLogout}>
          Log out
        </button>
      </div>
    </section>
  );
}

function AuthForm({
  mode,
  onAuthenticated,
  onNavigate,
}: {
  mode: "login" | "signup";
  onAuthenticated: (response: AuthResponse) => void;
  onNavigate: (route: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const title = mode === "login" ? "Sign in" : "Create account";
  const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const response = await fetch(`${apiBaseUrl}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          ...(mode === "signup" ? { displayName } : {}),
        }),
      });

      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        throw new Error(problem?.detail ?? "Authentication failed.");
      }

      onAuthenticated((await response.json()) as AuthResponse);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication failed.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="auth-panel">
      <div className="auth-copy">
        <p className="eyebrow">Account</p>
        <h1>{title}</h1>
        <p className="muted-copy">
          Use local credentials or continue with a linked Google or GitHub identity.
        </p>
      </div>

      <form className="auth-form" onSubmit={submit}>
        {mode === "signup" ? (
          <label>
            Display name
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.currentTarget.value)}
              minLength={2}
              maxLength={200}
              required
              autoComplete="name"
            />
          </label>
        ) : null}
        <label>
          Email
          <input
            value={email}
            onChange={(event) => setEmail(event.currentTarget.value)}
            type="email"
            maxLength={320}
            required
            autoComplete="email"
          />
        </label>
        <label>
          Password
          <input
            value={password}
            onChange={(event) => setPassword(event.currentTarget.value)}
            type="password"
            minLength={8}
            maxLength={200}
            required
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        </label>

        {error ? <p className="form-error">{error}</p> : null}

        <button className="primary-button" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Working..." : title}
        </button>
        <OAuthButtons />
        <button
          className="text-button"
          type="button"
          onClick={() => onNavigate(mode === "login" ? "/signup" : "/login")}
        >
          {mode === "login" ? "Need an account? Sign up" : "Already have an account? Sign in"}
        </button>
      </form>
    </section>
  );
}

function OAuthButtons() {
  const providers = useMemo(
    () => [
      { key: "google", label: "Continue with Google" },
      { key: "github", label: "Continue with GitHub" },
    ],
    [],
  );

  async function handleOAuthClick(event: MouseEvent<HTMLAnchorElement>, provider: string) {
    const loginUrl = buildOAuthLoginUrl(provider, platform);

    if (!isTauriRuntime()) {
      return;
    }

    event.preventDefault();
    await openUrl(loginUrl);
  }

  return (
    <div className="oauth-grid">
      {providers.map((provider) => (
        <a
          className="oauth-button"
          href={buildOAuthLoginUrl(provider.key, platform)}
          key={provider.key}
          onClick={(event) => void handleOAuthClick(event, provider.key)}
        >
          {provider.label}
        </a>
      ))}
    </div>
  );
}

function readStoredAuth(): AuthState {
  const stored = localStorage.getItem(authStorageKey);
  if (!stored) {
    return { token: "", user: null };
  }

  try {
    const parsed = JSON.parse(stored) as AuthState;
    return {
      token: parsed.token ?? "",
      user: parsed.user ? normalizeAuthUser(parsed.user) : null,
    };
  } catch {
    localStorage.removeItem(authStorageKey);
    return { token: "", user: null };
  }
}

function persistAuth(auth: AuthState) {
  localStorage.setItem(authStorageKey, JSON.stringify(auth));
}

function isTauriRuntime() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function resolveAuthRuntimeConfig(): AuthRuntimeConfig {
  const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
  if (!configuredBaseUrl) {
    throw new Error("VITE_API_BASE_URL is required.");
  }

  const configuredPlatform = import.meta.env.VITE_AUTH_PLATFORM?.trim().toLowerCase();
  if (configuredPlatform === "web" ||
      configuredPlatform === "desktop" ||
      configuredPlatform === "android" ||
      configuredPlatform === "ios") {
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

  const platform = resolveNativePlatform();
  return {
    apiBaseUrl: normalizeApiBaseUrl(configuredBaseUrl, platform),
    platform,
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

function normalizeApiBaseUrl(baseUrl: string, platform: OAuthPlatform) {
  if (platform !== "android") {
    return baseUrl;
  }

  return baseUrl
    .replace("://localhost", "://10.0.2.2")
    .replace("://127.0.0.1", "://10.0.2.2");
}

function buildOAuthLoginUrl(provider: string, targetPlatform: OAuthPlatform) {
  return `${apiBaseUrl}/api/auth/login/${provider}/${targetPlatform}`;
}

function decodeJwtUser(token: string): AuthUser | null {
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
    const json = JSON.parse(atob(paddedPayload));
    const providers = json.idp ? (Array.isArray(json.idp) ? json.idp : [json.idp]) : [];

    return normalizeAuthUser({
      id: json.sub,
      email: json.email,
      displayName: json.name,
      role: json["http://schemas.microsoft.com/ws/2008/06/identity/claims/role"] ?? "Student",
      linkedProviders: providers,
    });
  } catch {
    return null;
  }
}

function normalizeAuthResponse(response: AuthResponse): AuthResponse {
  return {
    ...response,
    user: normalizeAuthUser(response.user),
  };
}

function normalizeAuthUser(user: {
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
    role: normalizeScalarValue(user.role),
    linkedProviders: normalizeLinkedProviders(user.linkedProviders),
  };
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

function hasLocalPassword(user: AuthUser) {
  return user.linkedProviders.includes("Local");
}

function normalizeScalarValue(value: unknown) {
  if (Array.isArray(value)) {
    const firstString = value.find((item): item is string => typeof item === "string" && item.length > 0);
    return firstString ?? "";
  }

  return typeof value === "string" ? value : "";
}

export default App;
