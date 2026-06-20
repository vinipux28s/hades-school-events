import { FormEvent, MouseEvent, useMemo, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";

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
    <section className="bg-black text-zinc-100">
      <div className="mx-auto max-w-7xl border-x border-zinc-800">
        <div className="grid min-h-[calc(100vh-73px)] lg:grid-cols-[1.1fr_0.9fr]">
          <div className="border-b border-zinc-800 px-5 py-10 lg:border-r lg:border-b-0 lg:px-8 lg:py-16">
            <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Authentication</p>
            <h1 className="mt-6 text-5xl font-medium tracking-tight text-zinc-50 sm:text-6xl">{title}</h1>
            <p className="mt-6 max-w-2xl text-sm leading-7 text-zinc-400">
              {mode === "signup"
                ? "Public API signup stays student-only. Organizer access is elevated later by a super admin, which matches the project documentation."
                : "Use local credentials or continue with a linked provider. The existing OAuth flow remains available for web and native runtimes."}
            </p>
          </div>

          <div className="px-5 py-10 lg:px-8 lg:py-16">
            <div className="border border-zinc-800">
              <div className="flex border-b border-zinc-800">
                <button
                  className={`flex-1 px-4 py-3 font-mono text-[11px] tracking-[0.18em] uppercase ${mode === "login" ? "text-zinc-100" : "text-zinc-500"}`}
                  onClick={() => onNavigate("/login")}
                  type="button"
                >
                  [ Sign In ]
                </button>
                <button
                  className={`flex-1 border-l border-zinc-800 px-4 py-3 font-mono text-[11px] tracking-[0.18em] uppercase ${mode === "signup" ? "text-zinc-100" : "text-zinc-500"}`}
                  onClick={() => onNavigate("/signup")}
                  type="button"
                >
                  [ Sign Up ]
                </button>
              </div>

              <form className="space-y-5 px-4 py-5" onSubmit={submit}>
                {mode === "signup" ? (
                  <label className="block">
                    <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Display name</span>
                    <Input
                      autoComplete="name"
                      className="mt-3 rounded-none border-zinc-800 bg-black px-0 text-zinc-100 focus-visible:border-zinc-500"
                      maxLength={200}
                      minLength={2}
                      onChange={(eventTarget) => setDisplayName(eventTarget.currentTarget.value)}
                      required
                      value={displayName}
                    />
                  </label>
                ) : null}

                <label className="block">
                  <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Email</span>
                  <Input
                    autoComplete="email"
                    className="mt-3 rounded-none border-zinc-800 bg-black px-0 text-zinc-100 focus-visible:border-zinc-500"
                    maxLength={320}
                    onChange={(eventTarget) => setEmail(eventTarget.currentTarget.value)}
                    required
                    type="email"
                    value={email}
                  />
                </label>

                <label className="block">
                  <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Password</span>
                  <Input
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    className="mt-3 rounded-none border-zinc-800 bg-black px-0 text-zinc-100 focus-visible:border-zinc-500"
                    maxLength={200}
                    minLength={8}
                    onChange={(eventTarget) => setPassword(eventTarget.currentTarget.value)}
                    required
                    type="password"
                    value={password}
                  />
                </label>

                {error ? <p className="text-sm text-red-400">{error}</p> : null}

                <div className="flex flex-col gap-3 sm:flex-row">
                  <Button className="rounded-none border border-zinc-100 bg-zinc-100 text-black hover:bg-zinc-200" disabled={isSubmitting} type="submit">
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
    <div className="flex flex-col gap-3 sm:flex-row">
      {providers.map((provider) => (
        <Button asChild className="rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950" key={provider.key} variant="outline">
          <a href={buildOAuthLoginUrl(provider.key, platform)} onClick={(event) => void handleOAuthClick(event, provider.key)}>
            Continue with {provider.label}
          </a>
        </Button>
      ))}
    </div>
  );
}
