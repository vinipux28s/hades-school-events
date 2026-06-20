import { useEffect, useState } from "react";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import { AuthForm } from "./components/AuthForm";
import { CreateEventPage } from "./components/CreateEventPage";
import { Dashboard } from "./components/Dashboard";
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
import type { AuthResponse, AuthState } from "./types/auth";
import "./App.css";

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
      navigate("/");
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
      navigate("/");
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
    window.history.pushState({}, "", nextRoute);
    setRoute(nextRoute);
  }

  function handleAuthenticated(response: AuthResponse) {
    const normalizedResponse = normalizeAuthResponse(response);
    const nextAuth = { token: normalizedResponse.accessToken, user: normalizedResponse.user };
    persistAuth(nextAuth);
    setAuth(nextAuth);
    navigate("/");
  }

  function handleLogout() {
    localStorage.removeItem(authStorageKey);
    setAuth({ token: "", user: null });
    navigate("/");
  }

  return (
    <main className="app-shell">
      <nav className="topbar" aria-label="Primary">
        <button className="brand-button" type="button" onClick={() => navigate("/")}>
          Hades Events
        </button>
        <div className="nav-actions">
          {auth.token ? (
            <button className="secondary-button" type="button" onClick={handleLogout}>
              Log out
            </button>
          ) : (
            <>
              <button className="secondary-button" type="button" onClick={() => navigate("/login")}>
                Sign in
              </button>
              <button className="primary-button" type="button" onClick={() => navigate("/signup")}>
                Sign up
              </button>
            </>
          )}
        </div>
      </nav>

      {route === "/login" && !auth.token ? (
        <AuthForm mode="login" onAuthenticated={handleAuthenticated} onNavigate={navigate} />
      ) : route === "/signup" && !auth.token ? (
        <AuthForm mode="signup" onAuthenticated={handleAuthenticated} onNavigate={navigate} />
      ) : route === "/events/new" && auth.token && auth.user && canManageEvents(auth.user) ? (
        <CreateEventPage auth={auth} onNavigate={navigate} />
      ) : auth.token && auth.user && !hasLocalPassword(auth.user) ? (
        <PasswordOnboarding auth={auth} onAuthenticated={handleAuthenticated} onLogout={handleLogout} />
      ) : (
        <Dashboard auth={auth} onNavigate={navigate} onLogout={handleLogout} />
      )}
    </main>
  );
}

export default App;
