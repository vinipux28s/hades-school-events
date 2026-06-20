import { FormEvent, useState } from "react";
import { apiBaseUrl } from "../lib/runtime";
import type { AuthResponse, AuthState } from "../types/auth";

export function PasswordOnboarding({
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
          Your account is linked to {auth.user?.linkedProviders.join(" and ") ?? "OAuth"}. Add a password now so you
          can also sign in with email and password.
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
