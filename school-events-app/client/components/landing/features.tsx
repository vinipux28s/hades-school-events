import {
  Bell,
  CalendarPlus,
  ListOrdered,
  Lock,
  RefreshCw,
  ShieldCheck,
} from "lucide-react"

const features = [
  {
    icon: CalendarPlus,
    title: "Draft -> Publish flow",
    description:
      "Organizers build events in draft, preview them as a student, then publish when ready. Students only ever see published events.",
  },
  {
    icon: ListOrdered,
    title: "Fair FIFO waitlists",
    description:
      "When an event fills up, students join a first-in, first-out waitlist with a clear position so everyone knows where they stand.",
  },
  {
    icon: RefreshCw,
    title: "Automatic promotion",
    description:
      "Cancel a confirmed seat and the next student on the waitlist is promoted automatically - no manual juggling required.",
  },
  {
    icon: ShieldCheck,
    title: "No overbooking",
    description:
      "Locking and transactions guarantee a capacity-3 event never confirms a 4th seat, even under concurrent sign-ups.",
  },
  {
    icon: Bell,
    title: "Async notifications",
    description:
      "Confirmed, waitlisted, or promoted - a background worker sends real emails and logs every delivery attempt.",
  },
  {
    icon: Lock,
    title: "Role-based access",
    description:
      "Students see only their own registrations. Organizers manage only their own events. Everything else returns a 403.",
  },
]

export function Features() {
  return (
    <section id="features" className="border-t border-border bg-background">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold text-primary">
            Everything in one place
          </p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            From sign-up sheet to seamless registration
          </h2>
          <p className="mt-4 text-pretty text-lg text-muted-foreground">
            Hades handles capacity, waitlists, and notifications so you can
            focus on the event itself.
          </p>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="group rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/40"
            >
              <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <feature.icon className="size-5" />
              </span>
              <h3 className="mt-4 text-lg font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
