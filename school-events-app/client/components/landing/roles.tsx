import { Check, GraduationCap, Megaphone } from "lucide-react"

const studentPoints = [
  "Browse published events with capacity and “full” status",
  "Register in one click — confirmed or waitlisted with a position",
  "Cancel your own registration any time before the event starts",
  "Track all your registrations and waitlist spots in one view",
]

const organizerPoints = [
  "Create and edit events in draft, then publish to students",
  "Preview exactly how an event looks before it goes live",
  "See confirmed registrations and the ordered waitlist for your events",
  "Cancel an event with clear, documented handling for sign-ups",
]

export function Roles() {
  return (
    <section id="roles" className="border-t border-border bg-background">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold text-primary">Two clear views</p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            Made for students and organizers
          </h2>
          <p className="mt-4 text-pretty text-lg text-muted-foreground">
            Role-based navigation keeps each person focused on what they can
            actually do.
          </p>
        </div>

        <div className="mt-14 grid gap-6 lg:grid-cols-2">
          <RoleCard
            icon={GraduationCap}
            label="Students"
            title="Find events and never lose your spot"
            points={studentPoints}
          />
          <RoleCard
            icon={Megaphone}
            label="Organizers"
            title="Manage events and registrations with confidence"
            points={organizerPoints}
            highlighted
          />
        </div>
      </div>
    </section>
  )
}

function RoleCard({
  icon: Icon,
  label,
  title,
  points,
  highlighted,
}: {
  icon: typeof GraduationCap
  label: string
  title: string
  points: string[]
  highlighted?: boolean
}) {
  return (
    <div
      className={`rounded-2xl border p-7 ${
        highlighted
          ? "border-primary/30 bg-primary/5"
          : "border-border bg-card"
      }`}
    >
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Icon className="size-5" />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <h3 className="text-lg font-semibold">{title}</h3>
        </div>
      </div>

      <ul className="mt-6 space-y-3">
        {points.map((point) => (
          <li key={point} className="flex items-start gap-3 text-sm">
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Check className="size-3.5" />
            </span>
            <span className="leading-relaxed text-foreground">{point}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
