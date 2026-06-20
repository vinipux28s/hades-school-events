import { FormEvent, MouseEvent, useMemo, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { apiBaseUrl, buildOAuthLoginUrl, isTauriRuntime, platform } from "../lib/runtime";
import type { AuthResponse } from "../types/auth";

export function AuthForm({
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
