"use client"

import { Loader2 } from "lucide-react"
import { StoreProvider, useStore } from "@/lib/store"
import { AuthScreen } from "@/components/auth-screen"
import { AppShell } from "@/components/app-shell"
import { PasswordOnboarding } from "@/components/password-onboarding"

function Gate() {
  const { ready, currentUser, auth, route } = useStore()

  if (!ready) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="size-6 animate-spin" />
        <p className="text-sm">Loading campus events...</p>
      </main>
    )
  }

  if (currentUser && auth.user && !auth.user.linkedProviders.includes("Local")) {
    return <PasswordOnboarding />
  }

  if (currentUser || route.startsWith("/dashboard/browse")) {
    return <AppShell />
  }

  return <AuthScreen />
}

export function AppEntry() {
  return (
    <StoreProvider>
      <Gate />
    </StoreProvider>
  )
}
