import { FormEvent, useState } from "react";
import { apiBaseUrl } from "../lib/runtime";
import type { AuthState } from "../types/auth";

type PromoteState = {
  email: string;
  error: string;
  success: string;
  isSubmitting: boolean;
};

export function SuperAdminPanel({ auth }: { auth: AuthState }) {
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
            onChange={(event) => {
              const { value } = event.currentTarget;
              setState((current) => ({
                ...current,
                email: value,
              }));
            }}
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
