import { canManageEvents, isSuperAdmin } from "../lib/auth";
import type { AuthState } from "../types/auth";
import { EventExplorer } from "./EventExplorer";
import { SuperAdminPanel } from "./SuperAdminPanel";

export function Dashboard({
  auth,
  onNavigate,
  onLogout,
}: {
  auth: AuthState;
  onNavigate: (route: string) => void;
  onLogout: () => void;
}) {
  return (
    <section className="dashboard discovery-dashboard">
      <div className="dashboard-hero">
        <div>
          <p className="eyebrow">{auth.token ? "Signed in" : "School events"}</p>
          <h1>Find the right event fast.</h1>
          <p className="muted-copy">
            Search by event name, narrow the date range, and filter by category from one place.
          </p>
        </div>

        {auth.token ? (
          <div className="profile-strip">
            <div>
              <span>Email</span>
              <strong>{auth.user?.email ?? "Unknown"}</strong>
            </div>
            <div>
              <span>Role</span>
              <strong>{auth.user?.role ?? "Unknown"}</strong>
            </div>
            {auth.user && canManageEvents(auth.user) ? (
              <button className="primary-button compact-button" type="button" onClick={() => onNavigate("/events/new")}>
                Create event
              </button>
            ) : null}
            <button className="secondary-button" type="button" onClick={onLogout}>
              Log out
            </button>
          </div>
        ) : (
          <div className="hero-actions">
            <button className="primary-button" type="button" onClick={() => onNavigate("/login")}>
              Sign in
            </button>
            <button className="secondary-button" type="button" onClick={() => onNavigate("/signup")}>
              Sign up
            </button>
          </div>
        )}
      </div>

      {auth.token && auth.user && isSuperAdmin(auth.user) ? <SuperAdminPanel auth={auth} /> : null}

      <EventExplorer />
    </section>
  );
}
