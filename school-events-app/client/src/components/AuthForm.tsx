import { FormEvent, MouseEvent, useMemo, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";

import { Particles } from "@/components/ui/particles";
import { Spotlight } from "@/components/ui/spotlight";
import { TextGenerateEffect } from "@/components/ui/text-generate-effect";
import { apiBaseUrl, buildOAuthLoginUrl, isTauriRuntime, platform } from "../lib/runtime";
import type { AuthResponse } from "../types/auth";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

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
  const featureNotes =
    mode === "signup"
      ? [
          "Student self-registration stays open while organizer roles remain gated.",
          "The same account can later link OAuth providers without losing its role.",
        ]
      : [
          "Use local credentials now, or continue through Google or GitHub.",
          "Post-auth routing remains role aware, with student and organizer separation preserved.",
        ];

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
    <section className="relative overflow-hidden pb-16 text-zinc-100">
      <Spotlight className="-top-40 left-0" fill="#ffffff" />
      <Particles className="absolute inset-0 z-0" color="#52525b" ease={140} quantity={80} staticity={55} />

      <div className="relative z-10 mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8 lg:pt-10">
        <div className="app-frame overflow-hidden p-6 sm:p-8 lg:p-10">
          <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
            <div>
              <p className="section-label">Authentication surface</p>
              <TextGenerateEffect className="mt-6 max-w-3xl text-4xl font-medium sm:text-6xl" words={title} />
              <p className="mt-6 max-w-2xl text-sm leading-7 text-zinc-400">
                {mode === "signup"
                  ? "Public sign-up remains student-only. Organizer authority is elevated later by a super admin, which stays aligned with the project documentation."
                  : "Use local credentials or continue through OAuth. The existing provider flow remains available for both web and native runtimes."}
              </p>
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                <div className="panel-muted p-4">
                  <p className="font-mono text-[11px] tracking-[0.18em] text-zinc-500 uppercase">Roles</p>
                  <p className="mt-3 text-sm text-zinc-300">Students and organizers land in separate navigation paths immediately after auth.</p>
                </div>
                <div className="panel-muted p-4">
                  <p className="font-mono text-[11px] tracking-[0.18em] text-zinc-500 uppercase">Runtime</p>
                  <p className="mt-3 text-sm text-zinc-300">OAuth deep links continue to work across the browser and the Tauri shell.</p>
                </div>
              </div>

              <div className="mt-6 space-y-3">
                {featureNotes.map((note) => (
                  <div className="panel-muted px-4 py-3 text-sm leading-6 text-zinc-300" key={note}>
                    {note}
                  </div>
                ))}
              </div>
            </div>

            <div className="hero-sheen panel-card p-5 sm:p-6">
              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-800/70 bg-zinc-950/70 p-1">
                <button
                  className={`rounded-xl px-4 py-3 font-mono text-[11px] tracking-[0.18em] uppercase transition-all ${
                    mode === "login" ? "bg-zinc-100 text-black" : "text-zinc-500 hover:text-zinc-300"
                  }`}
                  onClick={() => onNavigate("/login")}
                  type="button"
                >
                  Sign In
                </button>
                <button
                  className={`rounded-xl px-4 py-3 font-mono text-[11px] tracking-[0.18em] uppercase transition-all ${
                    mode === "signup" ? "bg-zinc-100 text-black" : "text-zinc-500 hover:text-zinc-300"
                  }`}
                  onClick={() => onNavigate("/signup")}
                  type="button"
                >
                  Sign Up
                </button>
              </div>

              <form className="mt-6 space-y-5" onSubmit={submit}>
                {mode === "signup" ? (
                  <label className="block space-y-2">
                    <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Display name</span>
                    <Input
                      autoComplete="name"
                      maxLength={200}
                      minLength={2}
                      onChange={(eventTarget) => setDisplayName(eventTarget.currentTarget.value)}
                      required
                      value={displayName}
                    />
                  </label>
                ) : null}

                <label className="block space-y-2">
                  <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Email</span>
                  <Input
                    autoComplete="email"
                    maxLength={320}
                    onChange={(eventTarget) => setEmail(eventTarget.currentTarget.value)}
                    required
                    type="email"
                    value={email}
                  />
                </label>

                <label className="block space-y-2">
                  <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Password</span>
                  <Input
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    maxLength={200}
                    minLength={8}
                    onChange={(eventTarget) => setPassword(eventTarget.currentTarget.value)}
                    required
                    type="password"
                    value={password}
                  />
                </label>

                {error ? <p className="rounded-xl border border-red-500/20 bg-red-500/8 px-3 py-2 text-sm text-red-200">{error}</p> : null}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="metric-tile">
                    <p className="section-label">Session routing</p>
                    <p className="mt-3 text-sm leading-6 text-zinc-300">
                      {mode === "login"
                        ? "Restore access and return to the correct workspace immediately."
                        : "Create a student account and drop into the browse-first workspace."}
                    </p>
                  </div>
                  <div className="metric-tile">
                    <p className="section-label">Provider support</p>
                    <p className="mt-3 text-sm leading-6 text-zinc-300">Google and GitHub remain available for the same auth flow across web and Tauri.</p>
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <Button className="w-full" disabled={isSubmitting} size="lg" type="submit">
                    {isSubmitting ? "Working..." : title}
                  </Button>
                  <OAuthButtons />
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function OAuthButtons() {
  const providers = useMemo(
    () => [
      { key: "google", label: "Google" },
      { key: "github", label: "GitHub" },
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
    <div className="grid gap-3 sm:grid-cols-2">
      {providers.map((provider) => (
        <Button asChild className="w-full" key={provider.key} variant="outline">
          <a href={buildOAuthLoginUrl(provider.key, platform)} onClick={(event) => void handleOAuthClick(event, provider.key)}>
            Continue with {provider.label}
          </a>
        </Button>
      ))}
    </div>
  );
}
