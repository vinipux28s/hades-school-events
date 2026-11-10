"use client"

import { Loader2 } from "lucide-react"
import { isSignedOut } from "@/lib/auth"
import { StoreProvider, useStore } from "@/lib/store"
import { AuthScreen } from "@/components/auth-screen"
import { AppShell } from "@/components/app-shell"
import { PasswordOnboarding } from "@/components/password-onboarding"

function Gate() {
  const { ready, currentUser, auth, route } = useStore()
  const isAuthenticated = Boolean(auth.token && currentUser)
  const signedOut =
    !isAuthenticated && (isSignedOut() || route.includes("reason=signed-out"))

  if (!ready) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="size-6 animate-spin" />
        <p className="text-sm">Loading Hades...</p>
      </main>
    )
  }

  if (!isAuthenticated) {
    if (signedOut || route.startsWith("/login") || route.startsWith("/signup")) {
      return <AuthScreen />
    }

    if (route.startsWith("/dashboard/browse")) {
      return <AppShell />
    }

    return <AuthScreen />
  }

  if (!auth.user?.linkedProviders.includes("Local")) {
    return <PasswordOnboarding />
  }

  return <AppShell />
}

export function AppEntry() {
  return (
    <StoreProvider>
      <Gate />
    </StoreProvider>
  )
}
