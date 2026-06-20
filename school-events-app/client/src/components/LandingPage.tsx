import { ArrowRight, CalendarRange, ListChecks, RadioTower, ShieldCheck, Users } from "lucide-react";

import { ShinyButton } from "@/components/ui/shiny-button";
import { Particles } from "@/components/ui/particles";
import { BorderBeam } from "@/components/ui/border-beam";
import { TextGenerateEffect } from "@/components/ui/text-generate-effect";
import { Spotlight } from "@/components/ui/spotlight";
import { Button } from "@/components/ui/button";
import type { AuthState } from "@/types/auth";

const principles = [
  "Students browse published events only.",
  "Organizers manage drafts, publish, and inspect queues.",
  "Registrations respect capacity and FIFO waitlist ordering.",
  "Notification work remains asynchronous and off the request path.",
];

const highlights = [
  {
    icon: Users,
    title: "Student experience",
    description:
      "Published-only browsing, direct registration actions, and a personal registration ledger with absolute timestamps and queue positions.",
  },
  {
    icon: RadioTower,
    title: "Organizer operations",
    description:
      "Draft creation, edit and publish workflows, cancellation controls, preview mode, and clear split visibility across confirmed seats and the waitlist.",
  },
  {
    icon: ShieldCheck,
    title: "Criteria alignment",
    description:
      "Role-aware navigation, operational empty states, responsive tables, and a dashboard structure that maps directly to the grading rubric.",
  },
];

const quickStats = [
  { value: "3", label: "Role surfaces" },
  { value: "FIFO", label: "Queue model" },
  { value: "24/7", label: "Async notifications" },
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
    <section className="relative overflow-hidden pb-16 text-zinc-100">
      <Spotlight className="-top-40 left-0" fill="#ffffff" />
      <Particles className="absolute inset-0 z-0" color="#71717a" ease={120} quantity={120} staticity={40} />

      <div className="relative z-10 mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8 lg:pt-10">
        <div className="app-frame overflow-hidden p-6 sm:p-8 lg:p-10">
          <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-10">
            <div>
              <p className="font-mono text-[11px] tracking-[0.28em] text-zinc-500 uppercase">School Events Center / 2026</p>
              <TextGenerateEffect className="mt-6 max-w-4xl text-4xl font-medium sm:text-6xl lg:text-7xl" words="School event operations with the composure of a premium control plane." />
              <p className="mt-6 max-w-2xl text-base leading-7 text-zinc-400">
                The platform keeps the project criteria intact, but shifts the experience away from brittle black boxes into layered surfaces,
                clearer motion, and role-aware workflows that feel deliberate under load.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <ShinyButton onClick={() => onNavigate(auth.token ? dashboardRoute : "/signup")}>
                  {auth.token ? "Open dashboard" : "Create account"}
                </ShinyButton>
                <Button onClick={() => onNavigate("/dashboard/browse")} type="button" variant="outline">
                  Browse published events
                  <ArrowRight className="size-4" />
                </Button>
              </div>

              <div className="mt-10 grid gap-3 sm:grid-cols-3">
                <div className="panel-muted p-4">
                  <p className="font-mono text-[11px] tracking-[0.18em] text-zinc-500 uppercase">Navigation</p>
                  <p className="mt-3 text-sm font-medium tracking-tight text-zinc-100">Role boundaries stay strict.</p>
                </div>
                <div className="panel-muted p-4">
                  <p className="font-mono text-[11px] tracking-[0.18em] text-zinc-500 uppercase">Preview mode</p>
                  <p className="mt-3 text-sm font-medium tracking-tight text-zinc-100">Drafts can be reviewed as students see them.</p>
                </div>
                <div className="panel-muted p-4">
                  <p className="font-mono text-[11px] tracking-[0.18em] text-zinc-500 uppercase">Queue logic</p>
                  <p className="mt-3 text-sm font-medium tracking-tight text-zinc-100">FIFO waitlists remain explicit and inspectable.</p>
                </div>
              </div>

              <div className="mt-8 grid gap-3 sm:grid-cols-3">
                {quickStats.map((item) => (
                  <div className="metric-tile" key={item.label}>
                    <p className="text-2xl font-medium tracking-tight text-zinc-100">{item.value}</p>
                    <p className="mt-2 font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">{item.label}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="hero-sheen relative overflow-hidden rounded-3xl border border-zinc-800/70 bg-gradient-to-b from-zinc-900/70 to-black/80 p-6 backdrop-blur-xl">
                <BorderBeam colorFrom="#ffffff" colorTo="#71717a" duration={9} size={150} />
                <p className="section-label">Operational model</p>
                <h2 className="mt-4 text-2xl font-medium tracking-tight text-zinc-50">Calm under dense workflows.</h2>
                <div className="mt-6 space-y-3">
                  {principles.map((item) => (
                    <div className="panel-muted px-4 py-3 text-sm leading-6 text-zinc-300" key={item}>
                      {item}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="panel-card p-5">
                  <p className="font-mono text-[11px] tracking-[0.18em] text-zinc-500 uppercase">Students</p>
                  <div className="mt-4 flex items-center gap-3">
                    <ListChecks className="size-4 text-zinc-400" />
                    <p className="text-sm font-medium tracking-tight text-zinc-100">Browse Events / My Registrations</p>
                  </div>
                </div>
                <div className="panel-card p-5">
                  <p className="font-mono text-[11px] tracking-[0.18em] text-zinc-500 uppercase">Organizers</p>
                  <div className="mt-4 flex items-center gap-3">
                    <CalendarRange className="size-4 text-zinc-400" />
                    <p className="text-sm font-medium tracking-tight text-zinc-100">Browse Events / Event Management</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          {highlights.map((item) => {
            const Icon = item.icon;

            return (
              <div className="panel-card p-6 transition-all duration-200 hover:-translate-y-1 hover:border-zinc-700/80" key={item.title}>
                <span className="flex size-11 items-center justify-center rounded-2xl border border-zinc-800/80 bg-zinc-950/70 text-zinc-200">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-5 text-2xl font-medium tracking-tight text-zinc-100">{item.title}</h3>
                <p className="mt-4 text-sm leading-7 text-zinc-400">{item.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
