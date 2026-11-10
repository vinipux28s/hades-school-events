import { CheckCircle2, Clock, Mail, RefreshCw } from "lucide-react"

const events = [
  {
    type: "RegistrationConfirmed",
    detail: "Ava Chen · Intro to Robotics Lab",
    state: "sent",
  },
  {
    type: "RegistrationWaitlisted",
    detail: "Priya Nair · position #1",
    state: "sent",
  },
  {
    type: "WaitlistPromoted",
    detail: "Priya Nair → confirmed seat",
    state: "processing",
  },
]

export function Notifications() {
  return (
    <section
      id="notifications"
      className="border-t border-border bg-secondary/40"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-24">
        <div className="flex flex-col gap-6">
          <p className="text-sm font-semibold text-primary">
            Event-driven by design
          </p>
          <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            Domain events queue the work, a worker delivers it
          </h2>
          <p className="text-pretty text-lg leading-relaxed text-muted-foreground">
            Every registration change emits a domain event onto a queue. The API
            responds instantly while a separate worker process sends emails and
            records each attempt — with retries and idempotency so no one gets a
            duplicate.
          </p>

          <ul className="space-y-3 text-sm">
            <li className="flex items-center gap-3">
              <RefreshCw className="size-4 text-primary" />
              At least three distinct job types, end to end
            </li>
            <li className="flex items-center gap-3">
              <Mail className="size-4 text-primary" />
              Real email delivery with a persistent notification log
            </li>
            <li className="flex items-center gap-3">
              <CheckCircle2 className="size-4 text-primary" />
              Idempotent retries — no duplicate notifications
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <p className="text-sm font-semibold">Notification jobs</p>
            <span className="font-mono text-xs text-muted-foreground">
              worker · queue
            </span>
          </div>
          <div className="mt-4 space-y-3">
            {events.map((event) => (
              <div
                key={event.type}
                className="flex items-center justify-between rounded-lg border border-border bg-background px-4 py-3"
              >
                <div>
                  <p className="font-mono text-sm font-medium">{event.type}</p>
                  <p className="text-xs text-muted-foreground">
                    {event.detail}
                  </p>
                </div>
                {event.state === "sent" ? (
                  <span className="flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                    <CheckCircle2 className="size-3.5" />
                    sent
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 rounded-full bg-accent/20 px-2.5 py-1 text-xs font-medium text-accent-foreground">
                    <Clock className="size-3.5" />
                    processing
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
