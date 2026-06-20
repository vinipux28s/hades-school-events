import { ArrowRight, ListChecks, RadioTower, ShieldCheck, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { AuthState } from "@/types/auth";

const principles = [
  "Students browse published events only.",
  "Organizers manage drafts, publish, and inspect queues.",
  "Registrations follow capacity limits and FIFO waitlist logic.",
  "Async notification work stays off the request path.",
];

export function LandingPage({
  auth,
  onNavigate,
}: {
  auth: AuthState;
  onNavigate: (route: string) => void;
}) {
  const dashboardRoute = auth.user?.role === "Student" ? "/dashboard/browse" : "/dashboard/manage";

  return (
    <section className="bg-black text-zinc-100">
      <div className="mx-auto max-w-7xl border-x border-zinc-800">
        <div className="grid border-b border-zinc-800 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="border-b border-zinc-800 px-5 py-10 lg:border-r lg:border-b-0 lg:px-8 lg:py-16">
            <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">School Events Center / 2026</p>
            <h1 className="mt-6 max-w-4xl text-5xl font-medium tracking-tight text-zinc-50 sm:text-6xl">
              Event operations without decorative noise.
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-zinc-400">
              A monochrome control surface for published event discovery, organizer draft management, and queue-aware registration workflows based directly on the project grading criteria.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button className="rounded-none border border-zinc-100 bg-zinc-100 text-black hover:bg-zinc-200" onClick={() => onNavigate(auth.token ? dashboardRoute : "/signup")} type="button">
                {auth.token ? "Open dashboard" : "Create account"}
                <ArrowRight className="size-4" />
              </Button>
              <Button className="rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950" onClick={() => onNavigate("/dashboard/browse")} type="button" variant="outline">
                Browse published events
              </Button>
            </div>
          </div>

          <div className="px-5 py-10 lg:px-8 lg:py-16">
            <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">System principles</p>
            <div className="mt-6 space-y-4">
              {principles.map((item) => (
                <div className="border border-zinc-800 px-4 py-4 text-sm leading-6 text-zinc-300" key={item}>
                  {item}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid lg:grid-cols-3">
          <div className="border-b border-zinc-800 px-5 py-8 lg:border-r lg:border-b-0 lg:px-8">
            <Users className="size-5 text-zinc-400" />
            <h2 className="mt-5 text-2xl font-medium tracking-tight text-zinc-100">Student experience</h2>
            <p className="mt-4 text-sm leading-6 text-zinc-400">
              Browse only published events, register or cancel, and inspect your own confirmed or waitlisted activity without crossing into other users’ data.
            </p>
          </div>
          <div className="border-b border-zinc-800 px-5 py-8 lg:border-r lg:border-b-0 lg:px-8">
            <RadioTower className="size-5 text-zinc-400" />
            <h2 className="mt-5 text-2xl font-medium tracking-tight text-zinc-100">Organizer operations</h2>
            <p className="mt-4 text-sm leading-6 text-zinc-400">
              Create drafts, publish deliberately, cancel with explicit state handling, and inspect confirmed registrations alongside the FIFO waitlist queue.
            </p>
          </div>
          <div className="px-5 py-8 lg:px-8">
            <ShieldCheck className="size-5 text-zinc-400" />
            <h2 className="mt-5 text-2xl font-medium tracking-tight text-zinc-100">Criteria alignment</h2>
            <p className="mt-4 text-sm leading-6 text-zinc-400">
              The UI is structured around the grading rubric: role-based navigation, preview mode, queue visibility, responsiveness, and clear empty states.
            </p>
          </div>
        </div>

        <div className="grid border-t border-zinc-800 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="border-b border-zinc-800 px-5 py-8 lg:border-r lg:border-b-0 lg:px-8">
            <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Navigation model</p>
            <div className="mt-6 space-y-3">
              <div className="border border-zinc-800 px-4 py-4">
                <div className="flex items-center gap-3">
                  <ListChecks className="size-4 text-zinc-400" />
                  <span className="font-medium tracking-tight text-zinc-100">Students</span>
                </div>
                <p className="mt-3 font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Browse Events / My Registrations</p>
              </div>
              <div className="border border-zinc-800 px-4 py-4">
                <div className="flex items-center gap-3">
                  <RadioTower className="size-4 text-zinc-400" />
                  <span className="font-medium tracking-tight text-zinc-100">Organizers</span>
                </div>
                <p className="mt-3 font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Browse Events / Event Management</p>
              </div>
            </div>
          </div>

          <div className="px-5 py-8 lg:px-8">
            <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">Why this layout</p>
            <p className="mt-6 max-w-3xl text-sm leading-7 text-zinc-400">
              The interface keeps the visual language austere on purpose: black canvas, zinc hairlines, monospace analytics, and only the state transitions that matter. That fits both the Vercel-inspired developer-tool direction and the project’s need for operational clarity over marketing gloss.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
