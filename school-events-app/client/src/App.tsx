import { startTransition, useEffect, useState } from "react";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";

import { AppHeader } from "./components/AppHeader";
import { AuthForm } from "./components/AuthForm";
import { CreateEventPage } from "./components/CreateEventPage";
import { Dashboard } from "./components/Dashboard";
import { LandingPage } from "./components/LandingPage";
import { PasswordOnboarding } from "./components/PasswordOnboarding";
import { authStorageKey } from "./lib/runtime";
import {
  canManageEvents,
  decodeJwtUser,
  hasLocalPassword,
  normalizeAuthResponse,
  persistAuth,
  readStoredAuth,
} from "./lib/auth";
import type { AuthResponse, AuthState, AuthUser } from "./types/auth";
import type { DashboardSection } from "./types/dashboard";

function App() {
  const [route, setRoute] = useState(() => window.location.pathname);
  const [auth, setAuth] = useState<AuthState>(() => readStoredAuth());

  useEffect(() => {
    const onPopState = () => setRoute(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (route !== "/callback") {
      return;
    }

    const token = new URLSearchParams(window.location.search).get("token");
    if (token) {
      const nextAuth = { token, user: decodeJwtUser(token) };
      persistAuth(nextAuth);
      setAuth(nextAuth);
      navigate(resolvePostAuthRoute(nextAuth.user));
    }
  }, [route]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    const handleTokenExtraction = (url: string) => {
      if (!url.startsWith("hades-app://auth")) {
        return;
      }

      const token = new URL(url).searchParams.get("token");
      if (!token) {
        return;
      }

      const nextAuth = { token, user: decodeJwtUser(token) };
      persistAuth(nextAuth);
      setAuth(nextAuth);
      navigate(resolvePostAuthRoute(nextAuth.user));
    };

    const initDeepLinks = async () => {
      const initialUrls = await getCurrent();
      if (initialUrls && initialUrls.length > 0) {
        handleTokenExtraction(initialUrls[0]);
      }

      const detach = await onOpenUrl((urls) => {
        if (urls && urls.length > 0) {
          handleTokenExtraction(urls[0]);
        }
      });

      return detach;
    };

    initDeepLinks()
      .then((handler) => {
        unlisten = handler;
      })
      .catch(() => {
        unlisten = undefined;
      });

    return () => unlisten?.();
  }, []);

  function navigate(nextRoute: string) {
    const [pathname] = nextRoute.split("?");
    if (`${window.location.pathname}${window.location.search}` !== nextRoute) {
      window.history.pushState({}, "", nextRoute);
    }

    startTransition(() => {
      setRoute(pathname);
    });
  }

  function handleAuthenticated(response: AuthResponse) {
    const normalizedResponse = normalizeAuthResponse(response);
    const nextAuth = { token: normalizedResponse.accessToken, user: normalizedResponse.user };
    persistAuth(nextAuth);
    setAuth(nextAuth);
    navigate(resolvePostAuthRoute(nextAuth.user));
  }

  function handleLogout() {
    localStorage.removeItem(authStorageKey);
    setAuth({ token: "", user: null });
    navigate("/");
  }

  const shouldShowPasswordOnboarding = Boolean(auth.token && auth.user && !hasLocalPassword(auth.user));
  const dashboardSection = resolveDashboardSection(route, auth.user);
  const createEventId = new URLSearchParams(window.location.search).get("event") ?? "";
  const shouldRenderHeader = !route.startsWith("/dashboard");

  return (
    <div className="min-h-screen bg-black text-zinc-100">
      {shouldRenderHeader ? <AppHeader auth={auth} currentRoute={route} onLogout={handleLogout} onNavigate={navigate} /> : null}
      <main>
        {route === "/login" && !auth.token ? (
          <AuthForm mode="login" onAuthenticated={handleAuthenticated} onNavigate={navigate} />
        ) : route === "/signup" && !auth.token ? (
          <AuthForm mode="signup" onAuthenticated={handleAuthenticated} onNavigate={navigate} />
        ) : route === "/events/new" && auth.token && auth.user && canManageEvents(auth.user) ? (
          <CreateEventPage auth={auth} eventId={createEventId} onNavigate={navigate} />
        ) : shouldShowPasswordOnboarding ? (
          <PasswordOnboarding auth={auth} onAuthenticated={handleAuthenticated} onLogout={handleLogout} />
        ) : route.startsWith("/dashboard") ? (
          <Dashboard
            auth={auth}
            initialEventId={createEventId}
            onLogout={handleLogout}
            onNavigate={navigate}
            section={dashboardSection}
          />
        ) : (
          <LandingPage auth={auth} onNavigate={navigate} />
        )}
      </main>
    </div>
  );
}

function resolvePostAuthRoute(user: AuthUser | null) {
  if (user?.role === "Student") {
    return "/dashboard/browse";
  }

  return "/dashboard/manage";
}

function resolveDashboardSection(route: string, user: AuthUser | null): DashboardSection {
  if (route.startsWith("/dashboard/manage")) {
    return "manage";
  }

  if (route.startsWith("/dashboard/registrations")) {
    return "registrations";
  }

  if (route.startsWith("/dashboard/browse")) {
    return "browse";
  }

  if (user?.role === "Organizer" || user?.role === "SuperAdmin") {
    return "manage";
  }

  return "browse";
}

export default App;
