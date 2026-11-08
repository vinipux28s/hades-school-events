"use client"

import Image from "next/image"
import { cn } from "@/lib/utils"

type BrandLogoProps = {
  className?: string
  imageClassName?: string
  markClassName?: string
  showWordmark?: boolean
  subtitle?: string
  priority?: boolean
}

export function BrandLogo({
  className,
  imageClassName,
  markClassName,
  showWordmark = true,
  subtitle,
  priority = false,
}: BrandLogoProps) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]",
          markClassName,
        )}
      >
        <Image
          src="/Hades_White_Logo.png"
          alt="Hades"
          width={28}
          height={28}
          priority={priority}
          className={cn("h-7 w-7 object-contain", imageClassName)}
        />
      </span>
      {showWordmark ? (
        <span className="min-w-0">
          <span className="block truncate text-base font-semibold tracking-tight">Hades</span>
          {subtitle ? (
            <span className="block truncate text-xs uppercase tracking-[0.16em] text-muted-foreground">{subtitle}</span>
          ) : null}
        </span>
      ) : null}
    </div>
  )
}
