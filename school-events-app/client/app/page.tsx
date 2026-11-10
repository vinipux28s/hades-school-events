import { CtaFooter } from "@/components/landing/cta-footer"
import { Faq } from "@/components/landing/faq"
import { Features } from "@/components/landing/features"
import { Hero } from "@/components/landing/hero"
import { HowItWorks } from "@/components/landing/how-it-works"
import { Notifications } from "@/components/landing/notifications"
import { Roles } from "@/components/landing/roles"
import { SiteHeader } from "@/components/landing/site-header"

export default function Page() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <Hero />
        <Features />
        <HowItWorks />
        <Roles />
        <Notifications />
        <Faq />
        <CtaFooter />
      </main>
    </div>
  )
}
