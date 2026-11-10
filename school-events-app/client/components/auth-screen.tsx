"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { ArrowLeft } from "lucide-react"
import { ApiError, useStore } from "@/lib/store"
import { launchOAuthLogin } from "@/lib/runtime"
import { BrandLogo } from "@/components/brand-logo"
import { Button } from "@/components/ui/button"
import { GitHubIcon } from "@/components/icons/github-icon"
import { GoogleIcon } from "@/components/icons/google-icon"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Field, FieldGroup, FieldLabel, FieldDescription } from "@/components/ui/field"
import { Separator } from "@/components/ui/separator"

export function AuthScreen() {
  const { navigate, route } = useStore()
  const defaultTab = route.startsWith("/signup") ? "signup" : "login"
  const authReason = new URLSearchParams(route.split("?")[1] ?? "").get("reason")
  const sessionExpired = authReason === "session-expired"
  const roleUpdated = authReason === "role-updated"
  const signedOut = authReason === "signed-out"

  useEffect(() => {
    if (route.startsWith("/login") || route.startsWith("/signup")) {
      return
    }

    if (typeof window !== "undefined") {
      window.location.assign(route)
    }
  }, [route])

  const handleError = (err: unknown) => {
    if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
    else toast.error("Something went wrong.")
  }

  const handleBackToHome = () => {
    if (typeof window === "undefined") {
      navigate("/")
      return
    }

    if (document.referrer) {
      try {
        const referrer = new URL(document.referrer)
        if (referrer.origin === window.location.origin) {
          window.history.back()
          return
        }
      } catch {
      }
    }

    navigate("/")
  }

  const handleOAuthLogin = async (provider: "google" | "github") => {
    try {
      await launchOAuthLogin(provider)
    } catch {
      toast.error("Unable to open OAuth login.")
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 p-6">
      <div className="w-full max-w-md">
        <Button variant="ghost" className="mb-4 px-0 text-muted-foreground hover:text-foreground" onClick={handleBackToHome}>
          <ArrowLeft data-icon="inline-start" />
          Back to home
        </Button>
      </div>

      <div className="flex flex-col items-center gap-3 text-center">
        <Link href="/" className="flex items-center">
          <BrandLogo
            showWordmark
            subtitle="Notification Center"
            markClassName="size-12 rounded-2xl"
            imageClassName="h-7 w-7"
            priority
          />
        </Link>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Welcome</CardTitle>
          <CardDescription>Sign in or create a student account to continue.</CardDescription>
        </CardHeader>
        <CardContent>
          {roleUpdated && (
            <div className="mb-4 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-foreground">
              Your account role was updated. Sign in again to continue with your new permissions.
            </div>
          )}
          {sessionExpired && (
            <div className="mb-4 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-foreground">
              Your session expired. Sign in again to continue.
            </div>
          )}
          {signedOut && (
            <div className="mb-4 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-foreground">
              You have been signed out.
            </div>
          )}
          <Tabs defaultValue={defaultTab}>
            <TabsList className="w-full">
              <TabsTrigger value="login" className="flex-1">
                Sign in
              </TabsTrigger>
              <TabsTrigger value="signup" className="flex-1">
                Create account
              </TabsTrigger>
            </TabsList>

            <TabsContent value="login" className="pt-4">
              <LoginForm onError={handleError} />
            </TabsContent>
            <TabsContent value="signup" className="pt-4">
              <SignupForm onError={handleError} />
            </TabsContent>
          </Tabs>

          <div className="flex items-center gap-3 py-5">
            <Separator className="flex-1" />
            <span className="text-xs font-mono uppercase tracking-wide text-muted-foreground">
              OAuth providers
            </span>
            <Separator className="flex-1" />
          </div>

          <div className="flex flex-col gap-2">
            <Button type="button" variant="outline" className="justify-start" onClick={() => void handleOAuthLogin("google")}>
              <GoogleIcon className="size-4" />
              <span className="flex flex-col items-start">
                <span className="text-sm">Continue with Google</span>
              </span>
            </Button>
            <Button type="button" variant="outline" className="justify-start" onClick={() => void handleOAuthLogin("github")}>
              <GitHubIcon className="size-4" />
              <span className="flex flex-col items-start">
                <span className="text-sm">Continue with GitHub</span>
              </span>
            </Button>
            <p className="pt-1 text-center text-xs text-muted-foreground">
              Local accounts use the same API-backed JWT session as OAuth.
            </p>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}

function LoginForm({ onError }: { onError: (err: unknown) => void }) {
  const { login } = useStore()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const user = await login(email, password)
      toast.success(`Welcome back, ${user.name}`)
    } catch (err) {
      onError(err)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="login-email">Email</FieldLabel>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@school.edu"
            required
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="login-password">Password</FieldLabel>
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="********"
            required
          />
        </Field>
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Signing in..." : "Sign in"}
        </Button>
      </FieldGroup>
    </form>
  )
}

function SignupForm({ onError }: { onError: (err: unknown) => void }) {
  const { signup } = useStore()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const user = await signup({ name, email, password })
      toast.success(`Account created - welcome, ${user.name}`)
    } catch (err) {
      onError(err)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="signup-name">Full name</FieldLabel>
          <Input
            id="signup-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Jordan Lee"
            required
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="signup-email">Email</FieldLabel>
          <Input
            id="signup-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@school.edu"
            required
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="signup-password">Password</FieldLabel>
          <Input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            minLength={8}
            required
          />
          <FieldDescription>
            Self-service sign up creates a student account. Organizer accounts are assigned by admins.
          </FieldDescription>
        </Field>
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Creating..." : "Create student account"}
        </Button>
      </FieldGroup>
    </form>
  )
}
