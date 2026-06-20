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

type PromoteState = {
  email: string;
  error: string;
  success: string;
  isSubmitting: boolean;
};

type EventSummary = {
  id: string;
  organizerId: string;
  title: string;
  description: string;
  category: string;
  startsAtUtc: string;
  endsAtUtc: string;
  location: string | null;
  capacity: number;
  status: string;
  createdAtUtc: string;
  updatedAtUtc: string;
};

type EventApiResponse = {
  id: unknown;
  organizerId: unknown;
  title: unknown;
  description: unknown;
  category: unknown;
  startsAtUtc: unknown;
  endsAtUtc: unknown;
  location: unknown;
  capacity: unknown;
  status: unknown;
  createdAtUtc: unknown;
  updatedAtUtc: unknown;
};

type EventFilters = {
  name: string;
  category: string;
  startDate: string;
  endDate: string;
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
  return (
    <section className="dashboard discovery-dashboard">
      <div className="dashboard-hero">
        <div>
          <p className="eyebrow">{auth.token ? "Signed in" : "School events"}</p>
          <h1>Find the right event fast.</h1>
          <p className="muted-copy">
            Search by event name, narrow the date range, and filter by category from one place.
          </p>
        </div>

        {auth.token ? (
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
        ) : (
          <div className="hero-actions">
            <button className="primary-button" type="button" onClick={() => onNavigate("/login")}>
              Sign in
            </button>
            <button className="secondary-button" type="button" onClick={() => onNavigate("/signup")}>
              Sign up
            </button>
          </div>
        )}
      </div>

      {auth.token && auth.user && isSuperAdmin(auth.user) ? <SuperAdminPanel auth={auth} /> : null}

      <EventExplorer />
    </section>
  );
}

function SuperAdminPanel({ auth }: { auth: AuthState }) {
  const [state, setState] = useState<PromoteState>({
    email: "",
    error: "",
    success: "",
    isSubmitting: false,
  });

  async function handlePromote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const email = state.email.trim().toLowerCase();
    if (!email) {
      setState((current) => ({
        ...current,
        error: "Email is required.",
        success: "",
      }));
      return;
    }

    setState((current) => ({
      ...current,
      error: "",
      success: "",
      isSubmitting: true,
    }));

    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/users/promote`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${auth.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      });

      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        throw new Error(problem?.detail ?? "Unable to promote this user.");
      }

      setState({
        email: "",
        error: "",
        success: `${email} is now an Organizer.`,
        isSubmitting: false,
      });
    } catch (caught) {
      setState((current) => ({
        ...current,
        error: caught instanceof Error ? caught.message : "Unable to promote this user.",
        success: "",
        isSubmitting: false,
      }));
    }
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel-copy">
        <p className="eyebrow">Super Admin</p>
        <h2>Promote a student to organizer</h2>
        <p className="muted-copy">
          Public registration stays locked to <strong>Student</strong>. Use this control to grant organizer access by
          email after a user has already registered.
        </p>
      </div>

      <form className="admin-form" onSubmit={handlePromote}>
        <label>
          Student email
          <input
            value={state.email}
            onChange={(event) =>
              setState((current) => ({
                ...current,
                email: event.currentTarget.value,
              }))
            }
            type="email"
            maxLength={320}
            placeholder="student@school.edu"
            required
          />
        </label>

        {state.error ? <p className="form-error">{state.error}</p> : null}
        {state.success ? <p className="form-success">{state.success}</p> : null}

        <button className="primary-button" type="submit" disabled={state.isSubmitting}>
          {state.isSubmitting ? "Promoting..." : "Promote to Organizer"}
        </button>
      </form>
    </section>
  );
}

function EventExplorer() {
  const [draftFilters, setDraftFilters] = useState<EventFilters>({
    name: "",
    category: "",
    startDate: "",
    endDate: "",
  });
  const [appliedFilters, setAppliedFilters] = useState<EventFilters>({
    name: "",
    category: "",
    startDate: "",
    endDate: "",
  });
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadEvents() {
      setIsLoading(true);
      setError("");

      try {
        const response = await fetch(`${apiBaseUrl}/api/events${buildEventQuery(appliedFilters)}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          const problem = await response.json().catch(() => null);
          throw new Error(problem?.detail ?? "Unable to load events.");
        }

        const payload = (await response.json()) as EventApiResponse[];
        setEvents(payload.map(normalizeEventSummary));
      } catch (caught) {
        if (controller.signal.aborted) {
          return;
        }

        setEvents([]);
        setError(caught instanceof Error ? caught.message : "Unable to load events.");
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadEvents();
    return () => controller.abort();
  }, [appliedFilters]);

  const categories = useMemo(() => {
    return Array.from(new Set(events.map((event) => event.category).filter(Boolean))).sort((left, right) =>
      left.localeCompare(right),
    );
  }, [events]);

  const activeFilterCount = countActiveFilters(appliedFilters);

  function updateFilter<K extends keyof EventFilters>(key: K, value: EventFilters[K]) {
    setDraftFilters((current) => ({ ...current, [key]: value }));
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draftFilters.startDate && draftFilters.endDate && draftFilters.startDate > draftFilters.endDate) {
      setError("Start date must be earlier than or equal to end date.");
      return;
    }

    setError("");
    setAppliedFilters({
      name: draftFilters.name.trim(),
      category: draftFilters.category.trim(),
      startDate: draftFilters.startDate,
      endDate: draftFilters.endDate,
    });
  }

  function resetFilters() {
    const emptyFilters = { name: "", category: "", startDate: "", endDate: "" };
    setDraftFilters(emptyFilters);
    setAppliedFilters(emptyFilters);
  }

  return (
    <section className="event-explorer">
      <form className="filters-panel" onSubmit={applyFilters}>
        <div className="filters-header">
          <div>
            <p className="eyebrow">Discover</p>
            <h2>Search and filter events</h2>
          </div>
          <div className="filter-count">{activeFilterCount} active</div>
        </div>

        <div className="filters-grid">
          <label>
            Event name
            <input
              value={draftFilters.name}
              onChange={(event) => updateFilter("name", event.currentTarget.value)}
              placeholder="Hackathon, workshop, robotics..."
            />
          </label>
          <label>
            Category
            <input
              value={draftFilters.category}
              onChange={(event) => updateFilter("category", event.currentTarget.value)}
              list="event-category-options"
              placeholder="Technology"
            />
            <datalist id="event-category-options">
              {categories.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </label>
          <label>
            Start date
            <input
              value={draftFilters.startDate}
              onChange={(event) => updateFilter("startDate", event.currentTarget.value)}
              type="date"
            />
          </label>
          <label>
            End date
            <input
              value={draftFilters.endDate}
              onChange={(event) => updateFilter("endDate", event.currentTarget.value)}
              type="date"
            />
          </label>
        </div>

        <div className="filters-actions">
          <button className="primary-button" type="submit">
            Apply filters
          </button>
          <button className="secondary-button" type="button" onClick={resetFilters}>
            Clear
          </button>
        </div>
      </form>

      {error ? <p className="form-error">{error}</p> : null}

      <div className="results-header">
        <div>
          <p className="eyebrow">Results</p>
          <h2>{isLoading ? "Loading events..." : `${events.length} events found`}</h2>
        </div>
      </div>

      {isLoading ? (
        <div className="event-grid">
          {Array.from({ length: 3 }).map((_, index) => (
            <article className="event-card event-card-skeleton" key={index}>
              <div className="skeleton-line skeleton-title" />
              <div className="skeleton-line" />
              <div className="skeleton-line short" />
            </article>
          ))}
        </div>
      ) : events.length > 0 ? (
        <div className="event-grid">
          {events.map((event) => (
            <article className="event-card" key={event.id}>
              <div className="event-card-topline">
                <span className="event-category">{event.category}</span>
                <span className={`event-status event-status-${event.status.toLowerCase()}`}>{event.status}</span>
              </div>
              <h3>{event.title}</h3>
              <p className="event-meta">{formatEventDateRange(event.startsAtUtc, event.endsAtUtc)}</p>
              <p className="event-description">{event.description}</p>
              <dl className="event-details">
                <div>
                  <dt>Location</dt>
                  <dd>{event.location || "TBA"}</dd>
                </div>
                <div>
                  <dt>Capacity</dt>
                  <dd>{event.capacity}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      ) : (
        <section className="empty-results">
          <p className="eyebrow">No matches</p>
          <h2>No events matched these filters.</h2>
          <p className="muted-copy">Try broadening the date range, clearing the category, or using a shorter name.</p>
        </section>
      )}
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
          {mode === "signup"
            ? "Create a public account as a Student. Organizer access is granted later by the seeded Super Admin."
            : "Use local credentials or continue with a linked Google or GitHub identity."}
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

function buildEventQuery(filters: EventFilters) {
  const params = new URLSearchParams();

  if (filters.name) {
    params.set("name", filters.name);
  }

  if (filters.category) {
    params.set("category", filters.category);
  }

  if (filters.startDate) {
    params.set("startDate", `${filters.startDate}T00:00:00Z`);
  }

  if (filters.endDate) {
    params.set("endDate", `${filters.endDate}T23:59:59Z`);
  }

  const query = params.toString();
  return query ? `?${query}` : "";
}

function countActiveFilters(filters: EventFilters) {
  return [filters.name, filters.category, filters.startDate, filters.endDate].filter(Boolean).length;
}

function formatEventDateRange(startsAtUtc: string, endsAtUtc: string) {
  const startsAt = new Date(startsAtUtc);
  const endsAt = new Date(endsAtUtc);
  const formatter = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return `${formatter.format(startsAt)} - ${formatter.format(endsAt)}`;
}

function normalizeEventSummary(event: EventApiResponse): EventSummary {
  return {
    id: normalizeScalarValue(event.id),
    organizerId: normalizeScalarValue(event.organizerId),
    title: normalizeScalarValue(event.title),
    description: normalizeScalarValue(event.description),
    category: normalizeScalarValue(event.category),
    startsAtUtc: normalizeScalarValue(event.startsAtUtc),
    endsAtUtc: normalizeScalarValue(event.endsAtUtc),
    location: typeof event.location === "string" ? event.location : null,
    capacity: typeof event.capacity === "number" ? event.capacity : 0,
    status: normalizeEventStatus(event.status),
    createdAtUtc: normalizeScalarValue(event.createdAtUtc),
    updatedAtUtc: normalizeScalarValue(event.updatedAtUtc),
  };
}

function normalizeEventStatus(status: unknown) {
  if (status === 1 || status === "1") {
    return "Draft";
  }

  if (status === 2 || status === "2") {
    return "Published";
  }

  if (status === 3 || status === "3") {
    return "Cancelled";
  }

  return normalizeScalarValue(status);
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

function isSuperAdmin(user: AuthUser) {
  return user.role === "SuperAdmin";
}

function normalizeScalarValue(value: unknown) {
  if (Array.isArray(value)) {
    const firstString = value.find((item): item is string => typeof item === "string" && item.length > 0);
    return firstString ?? "";
  }

  return typeof value === "string" ? value : "";
}

export default App;
