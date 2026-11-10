import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { Toaster } from '@/components/ui/sonner'
import './globals.css'

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] })
const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})
const shouldEnableAnalytics =
  process.env.VERCEL_ENV === 'production' ||
  process.env.NEXT_PUBLIC_APP_ENV === 'production'

export const metadata: Metadata = {
  title: 'Hades - School Events & Notification Center',
  description:
    'Browse and register for school events with FIFO waitlists, automatic promotion, and an async notification queue.',
  icons: {
    icon: '/favicon.ico',
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'white' },
    { media: '(prefers-color-scheme: dark)', color: 'black' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} bg-background`}
    >
      <body className="font-sans antialiased">
        <div className="app-scroll-root min-h-dvh">{children}</div>
        <Toaster position="top-right" />
        {shouldEnableAnalytics && <Analytics />}
      </body>
    </html>
  )
}
