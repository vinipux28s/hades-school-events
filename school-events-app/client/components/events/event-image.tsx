import { ImageIcon } from "lucide-react"
import { cn } from "@/lib/utils"

interface EventImageProps {
  src?: string | null
  alt: string
  className?: string
}

export function EventImage({ src, alt, className }: EventImageProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-[radial-gradient(circle_at_top_left,_rgba(34,197,94,0.28),_transparent_52%),linear-gradient(135deg,rgba(15,23,42,0.96),rgba(30,41,59,0.9))]",
        className,
      )}
    >
      {src ? (
        <img src={src} alt={alt} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-center text-white/80">
          <ImageIcon className="size-7" />
          <p className="max-w-[14rem] text-xs font-medium uppercase tracking-[0.22em] text-white/70">
            Event image
          </p>
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(15,23,42,0.02),rgba(15,23,42,0.55))]" />
    </div>
  )
}