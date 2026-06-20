import { FormEvent, useState } from "react";

import { Particles } from "@/components/ui/particles";
import { Spotlight } from "@/components/ui/spotlight";
import { TextGenerateEffect } from "@/components/ui/text-generate-effect";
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
    <section className="relative overflow-hidden pb-16 text-zinc-100">
      <Spotlight className="-top-40 left-0" fill="#ffffff" />
      <Particles className="absolute inset-0 z-0" color="#52525b" ease={140} quantity={70} staticity={60} />

      <div className="relative z-10 mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8 lg:pt-10">
        <div className="app-frame overflow-hidden p-6 sm:p-8 lg:p-10">
          <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
            <div>
              <p className="font-mono text-[11px] tracking-[0.28em] text-zinc-500 uppercase">Password onboarding</p>
              <TextGenerateEffect className="mt-6 max-w-3xl text-5xl font-medium sm:text-6xl" words="Add local sign-in." />
              <p className="mt-6 max-w-2xl text-sm leading-7 text-zinc-400">
                Your account already exists through {auth.user?.linkedProviders?.join(" and ") || "OAuth"}. Set a password now to unlock local sign-in
                without changing the role model or navigation boundaries.
              </p>
            </div>

            <form className="panel-card space-y-5 p-5 sm:p-6" onSubmit={submit}>
              <label className="block space-y-2">
                <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Email</span>
                <Input disabled readOnly type="email" value={auth.user?.email ?? ""} />
              </label>

              <label className="block space-y-2">
                <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">New password</span>
                <Input
                  maxLength={200}
                  minLength={8}
                  onChange={(eventTarget) => setPassword(eventTarget.currentTarget.value)}
                  required
                  type="password"
                  value={password}
                />
              </label>

              <label className="block space-y-2">
                <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Confirm password</span>
                <Input
                  maxLength={200}
                  minLength={8}
                  onChange={(eventTarget) => setConfirmPassword(eventTarget.currentTarget.value)}
                  required
                  type="password"
                  value={confirmPassword}
                />
              </label>

              {error ? <p className="rounded-xl border border-red-500/20 bg-red-500/8 px-3 py-2 text-sm text-red-200">{error}</p> : null}

              <div className="flex flex-col gap-3 sm:flex-row">
                <Button className="sm:flex-1" disabled={isSubmitting} size="lg" type="submit">
                  {isSubmitting ? "Saving..." : "Save password"}
                </Button>
                <Button className="sm:flex-1" onClick={onLogout} type="button" variant="outline">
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
