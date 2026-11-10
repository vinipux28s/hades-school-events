import Link from "next/link"
import { ArrowRight, Bell, CheckCircle2, Clock, Users } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-24">
        <div className="flex flex-col gap-6">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            <span className="size-2 rounded-full bg-accent" />
            Built for clubs, lectures &amp; workshops
          </span>

          <h1 className="text-balance text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
            Run campus events without the{" "}
            <span className="text-primary">overbooking chaos</span>
          </h1>

          <p className="max-w-md text-pretty text-lg leading-relaxed text-muted-foreground">
            Organizers publish events with a capacity. Students register or join
            a fair FIFO waitlist. When a seat opens, the next person is promoted
            automatically — and notified instantly.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href="/login" className={buttonVariants({ size: "lg", className: "gap-2" })}>
              Create an event
              <ArrowRight className="size-4" />
            </Link>
            <Link href="/dashboard/browse" className={buttonVariants({ size: "lg", variant: "outline" })}>
              Browse events
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-primary" />
              No overbooking
            </span>
            <span className="flex items-center gap-2">
              <Clock className="size-4 text-primary" />
              Fair FIFO waitlists
            </span>
            <span className="flex items-center gap-2">
              <Bell className="size-4 text-primary" />
              Instant notifications
            </span>
          </div>
        </div>

        <HeroPreview />
      </div>
    </section>
  )
}

function HeroPreview() {
  return (
    <div className="relative">
      <div className="absolute -inset-4 -z-10 rounded-3xl bg-primary/5" />
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-accent-foreground">
              Workshop
            </p>
            <h3 className="mt-1 text-lg font-semibold">
              Intro to Robotics Lab
            </h3>
            <p className="text-sm text-muted-foreground">
              Thu, May 14 · 4:00 PM · Engineering Hall B
            </p>
          </div>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            Published
          </span>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Capacity</span>
            <span className="text-muted-foreground">30 / 30 confirmed</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full w-full rounded-full bg-primary" />
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Users className="size-3.5" />
            8 students on the waitlist
          </p>
        </div>

        <div className="mt-5 space-y-2">
          <PreviewRow name="Ava Chen" status="confirmed" />
          <PreviewRow name="Marcus Lee" status="confirmed" />
          <PreviewRow name="Priya Nair" status="waitlist" position={1} />
          <PreviewRow name="Diego Ramos" status="waitlist" position={2} />
        </div>
      </div>

      <div className="absolute -bottom-5 -left-4 hidden w-56 rotate-[-3deg] rounded-xl border border-border bg-card p-3 shadow-md sm:block">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-accent/20 text-accent-foreground">
            <Bell className="size-4" />
          </span>
          <div>
            <p className="text-xs font-semibold">Seat available!</p>
            <p className="text-xs text-muted-foreground">
              You&apos;ve been promoted from the waitlist.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

function PreviewRow({
  name,
  status,
  position,
}: {
  name: string
  status: "confirmed" | "waitlist"
  position?: number
}) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2">
      <span className="text-sm font-medium">{name}</span>
      {status === "confirmed" ? (
        <span className="flex items-center gap-1 text-xs font-medium text-primary">
          <CheckCircle2 className="size-3.5" />
          Confirmed
        </span>
      ) : (
        <span className="text-xs font-medium text-muted-foreground">
          Waitlist #{position}
        </span>
      )}
    </div>
  )
}
