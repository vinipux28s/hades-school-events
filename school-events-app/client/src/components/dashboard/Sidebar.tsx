import { CalendarRange, ListChecks, RadioTower, SquareTerminal } from "lucide-react";

import { cn } from "@/lib/utils";
import type { AuthState } from "@/types/auth";
import type { DashboardSection } from "@/types/dashboard";

const sectionMeta = {
  browse: {
    label: "Browse Events",
    description: "Published catalog",
    icon: CalendarRange,
  },
  registrations: {
    label: "My Registrations",
    description: "Student activity",
    icon: ListChecks,
  },
  manage: {
    label: "Event Management",
    description: "Organizer control",
    icon: RadioTower,
  },
} satisfies Record<DashboardSection, { label: string; description: string; icon: typeof CalendarRange }>;

export function Sidebar({
  auth,
  currentSection,
  onNavigate,
}: {
  auth: AuthState;
  currentSection: DashboardSection;
  onNavigate: (route: string) => void;
}) {
  const isOrganizer = auth.user?.role === "Organizer" || auth.user?.role === "SuperAdmin";
  const items: DashboardSection[] = isOrganizer ? ["browse", "manage"] : ["browse", "registrations"];
  const workspaceSummary = isOrganizer
    ? "Run drafts, publish live events, and monitor waitlists from a single organizer rail."
    : "Track published events and registration outcomes without crossing role boundaries.";

  return (
    <aside className="app-frame flex w-full shrink-0 flex-col p-4 lg:w-[292px]">
      <div className="hero-sheen panel-muted px-4 py-4">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-2xl border border-zinc-800/80 bg-zinc-950/80 text-zinc-100">
            <SquareTerminal className="size-4" />
          </span>
          <div>
            <p className="text-sm font-medium tracking-tight text-zinc-100">School Events Center</p>
            <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Role-aware workspace</p>
          </div>
        </div>
        <p className="mt-4 text-sm leading-6 text-zinc-400">{workspaceSummary}</p>
      </div>

      <nav className="flex-1 py-4">
        <div className="space-y-3">
          {items.map((item) => {
            const meta = sectionMeta[item];
            const Icon = meta.icon;

            return (
              <button
                className={cn(
                  "w-full rounded-2xl border border-zinc-800/60 bg-gradient-to-b from-zinc-900/55 to-zinc-950/80 px-4 py-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-700/80 hover:bg-zinc-900/80",
                  currentSection === item && "border-zinc-700/90 bg-zinc-900/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]",
                )}
                key={item}
                onClick={() => onNavigate(`/dashboard/${item}`)}
                type="button"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-9 items-center justify-center rounded-xl border border-zinc-800/80 bg-zinc-950/90 text-zinc-300">
                    <Icon className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium tracking-tight text-zinc-100">{meta.label}</p>
                    <p className="font-mono text-[11px] tracking-[0.14em] text-zinc-500 uppercase">{meta.description}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </nav>

      <div className="space-y-3">
        <div className="metric-tile">
          <p className="section-label">Current role</p>
          <p className="mt-3 text-lg font-medium tracking-tight text-zinc-100">{auth.user?.role || "Student view"}</p>
        </div>
        <div className="panel-muted px-4 py-4">
          <p className="text-sm font-medium tracking-tight text-zinc-200">{auth.user?.displayName || auth.user?.email || "Public visitor"}</p>
          <p className="mt-1 font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">{auth.user?.role || "Student view"}</p>
        </div>
      </div>
    </aside>
  );
}
