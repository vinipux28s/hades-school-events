const steps = [
  {
    step: "01",
    title: "Publish",
    description:
      "An organizer creates a draft event with a capacity, then publishes it so students can find and register.",
  },
  {
    step: "02",
    title: "Register or waitlist",
    description:
      "Students register. If seats remain they're confirmed instantly; if it's full they join the FIFO waitlist with a position.",
  },
  {
    step: "03",
    title: "Cancel",
    description:
      "When a confirmed student cancels, a seat frees up and the system kicks off the promotion process.",
  },
  {
    step: "04",
    title: "Promote & notify",
    description:
      "The next waitlisted student is promoted automatically and a background worker emails everyone affected.",
  },
]

export function HowItWorks() {
  return (
    <section id="how-it-works" className="border-t border-border bg-secondary/40">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold text-primary">The happy path</p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            Publish → register / waitlist → cancel → promotion
          </h2>
          <p className="mt-4 text-pretty text-lg text-muted-foreground">
            A predictable flow that stays fast for everyone, because the heavy
            lifting happens asynchronously.
          </p>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((item) => (
            <div
              key={item.step}
              className="relative rounded-2xl border border-border bg-card p-6"
            >
              <span className="font-mono text-sm font-semibold text-accent-foreground">
                {item.step}
              </span>
              <h3 className="mt-3 text-lg font-semibold">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
