"use client"

import { useEffect, useState } from "react"
import type { EventImage as EventImageModel } from "@/lib/types"
import { cn } from "@/lib/utils"
import { EventImage } from "@/components/events/event-image"

interface EventImageGalleryProps {
  images: Pick<EventImageModel, "url">[]
  alt: string
  className?: string
}

export function EventImageGallery({ images, alt, className }: EventImageGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    setActiveIndex((current) => Math.min(current, Math.max(images.length - 1, 0)))
  }, [images])

  const activeImage = images[activeIndex]?.url ?? images[0]?.url ?? ""

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <EventImage src={activeImage} alt={alt} className="aspect-[16/9] w-full rounded-xl" />
      {images.length > 1 && (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
          {images.map((image, index) => (
            <button
              key={`${image.url}-${index}`}
              type="button"
              className={cn(
                "overflow-hidden rounded-lg border transition-colors",
                index === activeIndex ? "border-primary ring-2 ring-primary/20" : "border-border hover:border-primary/40",
              )}
              onClick={() => setActiveIndex(index)}
            >
              <EventImage src={image.url} alt={`${alt} ${index + 1}`} className="aspect-square w-full" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
