import { startTransition, useEffect, useState } from "react";
import { LogOut } from "lucide-react";

import { BrowseView } from "./dashboard/BrowseView";
import { ManagementView } from "./dashboard/ManagementView";
import { RegistrationsView } from "./dashboard/RegistrationsView";
import { Sidebar } from "./dashboard/Sidebar";
import { EmptyPanel } from "./dashboard/EmptyPanel";
import { Button } from "./ui/button";
import {
  cancelEvent,
  cancelRegistration,
  fetchEvents,
  fetchMyRegistrations,
  fetchOrganizerRegistrations,
  fetchOrganizerWaitlist,
  publishEvent,
  registerForEvent,
} from "../lib/events";
import type { AuthState } from "../types/auth";
import type { DashboardSection } from "../types/dashboard";
import type { EventFilters, EventSummary, MyRegistration, OrganizerRegistration } from "../types/events";

const emptyFilters: EventFilters = {
  name: "",
  category: "",
  startDate: "",
  endDate: "",
};

export function Dashboard({
  auth,
  initialEventId,
  section,
  onNavigate,
  onLogout,
}: {
  auth: AuthState;
  initialEventId: string;
  section: DashboardSection;
  onNavigate: (route: string) => void;
  onLogout: () => void;
}) {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [eventsError, setEventsError] = useState("");
  const [eventsLoading, setEventsLoading] = useState(true);

  const [browseSelection, setBrowseSelection] = useState("");
  const [manageSelection, setManageSelection] = useState("");

  const [confirmed, setConfirmed] = useState<OrganizerRegistration[]>([]);
  const [waitlist, setWaitlist] = useState<OrganizerRegistration[]>([]);
  const [confirmedSupported, setConfirmedSupported] = useState(true);
  const [waitlistSupported, setWaitlistSupported] = useState(true);

  const [myRegistrations, setMyRegistrations] = useState<MyRegistration[]>([]);
  const [registrationsSupported, setRegistrationsSupported] = useState(true);
  const [registrationsLoading, setRegistrationsLoading] = useState(false);
  const [registrationsError, setRegistrationsError] = useState("");
  const [registrationActionId, setRegistrationActionId] = useState("");

  const [actionPending, setActionPending] = useState(false);
  const [actionMessage, setActionMessage] = useState("");

  const isOrganizer = auth.user?.role === "Organizer" || auth.user?.role === "SuperAdmin";
  const browseEvents = events.filter((event) => event.status === "Published");
  const manageEvents = isOrganizer && auth.user ? events.filter((event) => event.organizerId === auth.user?.id) : [];

  useEffect(() => {
    if (!initialEventId) {
      return;
    }

    if (section === "browse") {
      setBrowseSelection(initialEventId);
    }

    if (section === "manage") {
      setManageSelection(initialEventId);
    }
  }, [initialEventId, section]);

  useEffect(() => {
    void refreshEvents();
  }, [auth.token]);

  useEffect(() => {
    if (browseEvents.length > 0 && !browseEvents.some((event) => event.id === browseSelection)) {
      setBrowseSelection(browseEvents[0].id);
    }

    if (browseEvents.length === 0) {
      setBrowseSelection("");
    }
  }, [browseEvents, browseSelection]);

  useEffect(() => {
    if (manageEvents.length > 0 && !manageEvents.some((event) => event.id === manageSelection)) {
      setManageSelection(manageEvents[0].id);
    }

    if (manageEvents.length === 0) {
      setManageSelection("");
    }
  }, [manageEvents, manageSelection]);

  useEffect(() => {
    if (section !== "manage" || !isOrganizer || !manageSelection) {
      setConfirmed([]);
      setWaitlist([]);
      return;
    }

    void refreshOrganizerCollections(manageSelection);
  }, [section, isOrganizer, manageSelection, auth.token]);

  useEffect(() => {
    if (section !== "registrations" || !auth.token || auth.user?.role !== "Student") {
      return;
    }

    void refreshMyRegistrations();
  }, [section, auth.token, auth.user?.role]);

  async function refreshEvents() {
    setEventsLoading(true);
    setEventsError("");

    try {
      const nextEvents = await fetchEvents(emptyFilters, auth);
      startTransition(() => {
        setEvents(nextEvents);
      });
    } catch (caught) {
      setEvents([]);
      setEventsError(caught instanceof Error ? caught.message : "Unable to load events.");
    } finally {
      setEventsLoading(false);
    }
  }

  async function refreshOrganizerCollections(eventId: string) {
    try {
      const [confirmedResult, waitlistResult] = await Promise.all([
        fetchOrganizerRegistrations(auth, eventId),
        fetchOrganizerWaitlist(auth, eventId),
      ]);

      setConfirmedSupported(confirmedResult.supported);
      setWaitlistSupported(waitlistResult.supported);
      setConfirmed(confirmedResult.data);
      setWaitlist(waitlistResult.data);
    } catch (caught) {
      setActionMessage(caught instanceof Error ? caught.message : "Unable to load organizer event detail.");
    }
  }

  async function refreshMyRegistrations() {
    setRegistrationsLoading(true);
    setRegistrationsError("");

    try {
      const result = await fetchMyRegistrations(auth);
      setRegistrationsSupported(result.supported);
      setMyRegistrations(result.data);
    } catch (caught) {
      setRegistrationsError(caught instanceof Error ? caught.message : "Unable to load your registrations.");
      setMyRegistrations([]);
    } finally {
      setRegistrationsLoading(false);
    }
  }

  async function handleRegister(event: EventSummary) {
    if (!auth.token || auth.user?.role !== "Student") {
      setActionMessage("Only signed-in students can register.");
      return;
    }

    setActionPending(true);
    setActionMessage("");

    try {
      const result = await registerForEvent(auth, event.id);
      if (!result.supported) {
        setActionMessage("Registration endpoint is not available in the current backend yet.");
        return;
      }

      setActionMessage(
        result.registration.status === "Confirmed"
          ? "Seat confirmed."
          : `Event is full. You were added to the waitlist at position ${result.registration.waitlistPosition ?? "?"}.`,
      );
      await refreshEvents();
      await refreshMyRegistrations();
    } catch (caught) {
      setActionMessage(caught instanceof Error ? caught.message : "Unable to register.");
    } finally {
      setActionPending(false);
    }
  }

  async function handleCancelStudentRegistration(registration: MyRegistration) {
    setRegistrationActionId(registration.id);
    setRegistrationsError("");

    try {
      const result = await cancelRegistration(auth, registration.id);
      if (!result.supported) {
        setRegistrationsError("Cancellation endpoint is not available in the current backend yet.");
        return;
      }

      setActionMessage(
        registration.status === "Confirmed"
          ? "Registration cancelled. The next waitlisted student was promoted if one was waiting."
          : "Waitlist entry cancelled.",
      );
      await refreshEvents();
      await refreshMyRegistrations();
      if (section === "manage" && manageSelection) {
        await refreshOrganizerCollections(manageSelection);
      }
    } catch (caught) {
      setRegistrationsError(caught instanceof Error ? caught.message : "Unable to cancel this registration.");
    } finally {
      setRegistrationActionId("");
    }
  }

  async function handlePublish(event: EventSummary) {
    setActionPending(true);
    setActionMessage("");

    try {
      const updated = await publishEvent(auth, event);
      setEvents((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
      setActionMessage("Event published.");
    } catch (caught) {
      setActionMessage(caught instanceof Error ? caught.message : "Unable to publish the event.");
    } finally {
      setActionPending(false);
    }
  }

  async function handleCancelEvent(event: EventSummary) {
    setActionPending(true);
    setActionMessage("");

    try {
      const updated = await cancelEvent(auth, event);
      setEvents((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
      setActionMessage("Event cancelled.");
    } catch (caught) {
      setActionMessage(caught instanceof Error ? caught.message : "Unable to cancel the event.");
    } finally {
      setActionPending(false);
    }
  }

  return (
    <div className="px-3 py-3 text-zinc-100 sm:px-4 sm:py-4">
      <div className="mx-auto grid min-h-[calc(100vh-1.5rem)] max-w-[1600px] gap-4 lg:grid-cols-[292px_minmax(0,1fr)]">
        <Sidebar auth={auth} currentSection={section} onNavigate={onNavigate} />

        <div className="app-frame min-w-0 overflow-hidden">
          <header className="flex flex-col gap-4 border-b border-zinc-800/70 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">School events center</p>
              <h1 className="mt-2 text-xl font-medium tracking-tight text-zinc-100 sm:text-2xl">
                {section === "browse" ? "Browse Events" : section === "registrations" ? "My Registrations" : "Event Management"}
              </h1>
            </div>
            <div className="flex items-center gap-3">
              {auth.user ? <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">{auth.user.role}</span> : null}
              {auth.token ? (
                <Button onClick={onLogout} type="button" variant="outline">
                  <LogOut className="size-4" />
                  Log out
                </Button>
              ) : null}
            </div>
          </header>

          {section === "browse" ? (
            <BrowseView
              actionMessage={actionMessage}
              actionPending={actionPending}
              auth={auth}
              error={eventsError}
              events={browseEvents}
              isLoading={eventsLoading}
              onOpenManagement={(eventId) => onNavigate(`/dashboard/manage?event=${eventId}`)}
              onRefresh={refreshEvents}
              onRegister={handleRegister}
              onSelectEvent={setBrowseSelection}
              selectedEventId={browseSelection}
            />
          ) : section === "registrations" ? (
            auth.user?.role === "Student" ? (
              <RegistrationsView
                actionPendingId={registrationActionId}
                actionMessage={actionMessage}
                error={registrationsError}
                isLoading={registrationsLoading}
                onCancel={handleCancelStudentRegistration}
                onRefresh={refreshMyRegistrations}
                registrations={myRegistrations}
                supported={registrationsSupported}
              />
            ) : (
              <div className="p-4 sm:p-5">
                <EmptyPanel
                  description="Transactional student registration history is intentionally hidden from organizer-facing navigation."
                  eyebrow="Role restricted"
                  title="This section is student-only."
                />
              </div>
            )
          ) : isOrganizer ? (
            <ManagementView
              actionMessage={actionMessage}
              actionPending={actionPending}
              confirmed={confirmed}
              confirmedSupported={confirmedSupported}
              error={eventsError}
              events={manageEvents}
              isLoading={eventsLoading}
              onCancelEvent={handleCancelEvent}
              onCreate={() => onNavigate("/events/new")}
              onEdit={(eventId) => onNavigate(`/events/new?event=${eventId}`)}
              onPublish={handlePublish}
              onRefresh={refreshEvents}
              onSelectEvent={setManageSelection}
              selectedEventId={manageSelection}
              waitlist={waitlist}
              waitlistSupported={waitlistSupported}
            />
          ) : (
            <div className="p-4 sm:p-5">
              <EmptyPanel
                description="Only organizers and super admins can access the event management dashboard."
                eyebrow="Role restricted"
                title="Organizer tools unavailable."
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
