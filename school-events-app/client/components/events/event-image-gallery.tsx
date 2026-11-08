"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"
import { useEffect, useRef, useState } from "react"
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
  const thumbnailRefs = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    setActiveIndex((current) => Math.min(current, Math.max(images.length - 1, 0)))
  }, [images])

  useEffect(() => {
    thumbnailRefs.current[activeIndex]?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    })
  }, [activeIndex])

  const activeImage = images[activeIndex]?.url ?? images[0]?.url ?? ""
  const hasMultipleImages = images.length > 1
  const canGoPrevious = activeIndex > 0
  const canGoNext = activeIndex < images.length - 1

  const showImage = (index: number) => {
    setActiveIndex(Math.max(0, Math.min(index, images.length - 1)))
  }

  return (
    <div className={cn("flex flex-col", className)}>
      <div className="group relative">
        <EventImage src={activeImage} alt={alt} className="aspect-[16/9] w-full rounded-xl" />
        {hasMultipleImages && (
          <>
            <button
              type="button"
              className={cn(
                "absolute left-4 top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white shadow-lg backdrop-blur-sm transition-all sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100",
                canGoPrevious ? "cursor-pointer" : "cursor-not-allowed opacity-45 sm:opacity-0 sm:group-hover:opacity-45 sm:group-focus-within:opacity-45",
              )}
              onClick={() => showImage(activeIndex - 1)}
              disabled={!canGoPrevious}
              aria-label="Show previous image"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              className={cn(
                "absolute right-4 top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white shadow-lg backdrop-blur-sm transition-all sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100",
                canGoNext ? "cursor-pointer" : "cursor-not-allowed opacity-45 sm:opacity-0 sm:group-hover:opacity-45 sm:group-focus-within:opacity-45",
              )}
              onClick={() => showImage(activeIndex + 1)}
              disabled={!canGoNext}
              aria-label="Show next image"
            >
              <ChevronRight className="size-5" />
            </button>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-xl bg-gradient-to-t from-black/70 via-black/25 to-transparent px-3 pb-3 pt-12 opacity-0 transition-all sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
              <div className="pointer-events-none flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:group-hover:pointer-events-auto sm:group-focus-within:pointer-events-auto [&::-webkit-scrollbar]:hidden">
                {images.map((image, index) => (
                  <button
                    key={`${image.url}-${index}`}
                    ref={(element) => {
                      thumbnailRefs.current[index] = element
                    }}
                    type="button"
                    className={cn(
                      "relative shrink-0 overflow-hidden rounded-lg border border-white/15 bg-black/30 p-0.5 transition-all",
                      index === activeIndex
                        ? "translate-y-[-2px] border-white/80 shadow-[0_0_0_1px_rgba(255,255,255,0.28)]"
                        : "opacity-75 hover:opacity-100",
                    )}
                    onClick={() => showImage(index)}
                    aria-label={`Show image ${index + 1}`}
                    aria-pressed={index === activeIndex}
                  >
                    <EventImage src={image.url} alt={`${alt} ${index + 1}`} className="size-12 rounded-md sm:size-14" />
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
