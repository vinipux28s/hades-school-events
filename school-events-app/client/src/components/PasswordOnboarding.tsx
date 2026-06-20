import { FormEvent, useState } from "react";

import { apiBaseUrl } from "../lib/runtime";
import type { AuthResponse, AuthState } from "../types/auth";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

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
    <section className="bg-black text-zinc-100">
      <div className="mx-auto max-w-7xl border-x border-zinc-800">
        <div className="grid min-h-[calc(100vh-73px)] lg:grid-cols-[1.1fr_0.9fr]">
          <div className="border-b border-zinc-800 px-5 py-10 lg:border-r lg:border-b-0 lg:px-8 lg:py-16">
            <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Password onboarding</p>
            <h1 className="mt-6 text-5xl font-medium tracking-tight text-zinc-50 sm:text-6xl">Add local sign-in</h1>
            <p className="mt-6 max-w-2xl text-sm leading-7 text-zinc-400">
              Your account already exists through {auth.user?.linkedProviders.join(" and ") || "OAuth"}. Set a password now to unlock email-password sign-in without changing your role model.
            </p>
          </div>

          <div className="px-5 py-10 lg:px-8 lg:py-16">
            <form className="border border-zinc-800 px-4 py-5" onSubmit={submit}>
              <label className="block">
                <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Email</span>
                <Input className="mt-3 rounded-none border-zinc-800 bg-black px-0 text-zinc-100" disabled readOnly type="email" value={auth.user?.email ?? ""} />
              </label>

              <label className="mt-5 block">
                <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">New password</span>
                <Input
                  className="mt-3 rounded-none border-zinc-800 bg-black px-0 text-zinc-100 focus-visible:border-zinc-500"
                  maxLength={200}
                  minLength={8}
                  onChange={(eventTarget) => setPassword(eventTarget.currentTarget.value)}
                  required
                  type="password"
                  value={password}
                />
              </label>

              <label className="mt-5 block">
                <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Confirm password</span>
                <Input
                  className="mt-3 rounded-none border-zinc-800 bg-black px-0 text-zinc-100 focus-visible:border-zinc-500"
                  maxLength={200}
                  minLength={8}
                  onChange={(eventTarget) => setConfirmPassword(eventTarget.currentTarget.value)}
                  required
                  type="password"
                  value={confirmPassword}
                />
              </label>

              {error ? <p className="mt-5 text-sm text-red-400">{error}</p> : null}

              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <Button className="rounded-none border border-zinc-100 bg-zinc-100 text-black hover:bg-zinc-200" disabled={isSubmitting} type="submit">
                  {isSubmitting ? "Saving..." : "Save password"}
                </Button>
                <Button className="rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950" onClick={onLogout} type="button" variant="outline">
                  Sign out instead
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
