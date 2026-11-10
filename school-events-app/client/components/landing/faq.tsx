"use client"

import { useState } from "react"
import { ChevronDown } from "lucide-react"

const faqs = [
  {
    q: "How does the waitlist stay fair?",
    a: "Waitlists are strictly first-in, first-out, ordered by registration time. Each student sees their exact position, and promotions always go to the person who has waited longest.",
  },
  {
    q: "Can an event ever be overbooked?",
    a: "No. Confirmed seats are protected with database locking and transactions, so a capacity-3 event can never end up with four confirmed registrations — even if many students register at the same moment.",
  },
  {
    q: "What happens when a confirmed student cancels?",
    a: "The seat is freed and the next student on the waitlist is promoted to confirmed automatically. Both the promoted student and the organizer are notified.",
  },
  {
    q: "Who can see registrations?",
    a: "Students only ever see their own registrations. Organizers see the confirmed list and ordered waitlist for events they own. Any other access is rejected with a 403.",
  },
  {
    q: "Are notifications real emails?",
    a: "Yes. A background worker sends real emails and writes every delivery attempt to a persistent notification log, with retries and a clear max-attempt policy.",
  },
]

export function Faq() {
  const [open, setOpen] = useState<number | null>(0)

  return (
    <section id="faq" className="border-t border-border bg-background">
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="text-center">
          <p className="text-sm font-semibold text-primary">FAQ</p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            Questions, answered
          </h2>
        </div>

        <div className="mt-10 divide-y divide-border rounded-2xl border border-border bg-card">
          {faqs.map((faq, i) => {
            const isOpen = open === i
            return (
              <div key={faq.q}>
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                  aria-expanded={isOpen}
                >
                  <span className="font-medium">{faq.q}</span>
                  <ChevronDown
                    className={`size-5 shrink-0 text-muted-foreground transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground">
                    {faq.a}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
