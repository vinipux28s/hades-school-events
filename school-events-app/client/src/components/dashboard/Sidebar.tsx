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

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-zinc-800 lg:w-72 lg:border-r lg:border-b-0">
      <div className="border-b border-zinc-800 px-5 py-5">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center border border-zinc-800 text-zinc-100">
            <SquareTerminal className="size-4" />
          </span>
          <div>
            <p className="text-sm font-medium tracking-tight text-zinc-100">School Events Center</p>
            <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Role-aware workspace</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-3">
        <div className="space-y-1">
          {items.map((item) => {
            const meta = sectionMeta[item];
            const Icon = meta.icon;

            return (
              <button
                className={cn(
                  "flex w-full items-start gap-3 border border-transparent px-3 py-3 text-left transition hover:border-zinc-800 hover:bg-zinc-950",
                  currentSection === item && "border-zinc-800 bg-zinc-950",
                )}
                key={item}
                onClick={() => onNavigate(`/dashboard/${item}`)}
                type="button"
              >
                <Icon className="mt-0.5 size-4 text-zinc-400" />
                <div>
                  <p className="text-sm font-medium tracking-tight text-zinc-100">{meta.label}</p>
                  <p className="font-mono text-[11px] tracking-[0.14em] text-zinc-500 uppercase">{meta.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </nav>

      <div className="border-t border-zinc-800 px-5 py-4">
        <p className="text-sm font-medium tracking-tight text-zinc-200">{auth.user?.displayName || auth.user?.email || "Public visitor"}</p>
        <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">{auth.user?.role || "Student view"}</p>
      </div>
    </aside>
  );
}
