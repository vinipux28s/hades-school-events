import Link from "next/link"
import { ArrowRight, CalendarCheck } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"

export function CtaFooter() {
  return (
    <>
      <section className="border-t border-border bg-background">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="rounded-3xl bg-primary px-6 py-14 text-center text-primary-foreground sm:px-12">
            <h2 className="mx-auto max-w-2xl text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Ready to run your next campus event?
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-pretty text-lg text-primary-foreground/80">
              Publish in minutes, fill seats fairly, and let the notifications
              take care of themselves.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/signup" className={buttonVariants({ size: "lg", variant: "secondary", className: "gap-2" })}>
                Get started free
                <ArrowRight className="size-4" />
              </Link>
              <a
                href="#faq"
                className={buttonVariants({
                  size: "lg",
                  variant: "outline",
                  className:
                    "border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground",
                })}
              >
                Talk to us
              </a>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-border bg-background">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <CalendarCheck className="size-4" />
            </span>
            <span className="font-semibold">Hades</span>
          </div>
          <p className="text-sm text-muted-foreground">
            School Events &amp; Notification Center
          </p>
          <p className="text-sm text-muted-foreground">
            Copyright {new Date().getFullYear()} Hades. All rights reserved.
          </p>
        </div>
      </footer>
    </>
  )
}
