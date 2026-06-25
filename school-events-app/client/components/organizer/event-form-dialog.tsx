"use client"

import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { ApiError, useStore } from "@/lib/store"
import type { EventImageInput, EventInput, SchoolEvent } from "@/lib/types"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Field, FieldGroup, FieldLabel, FieldDescription } from "@/components/ui/field"
import { EventImage } from "@/components/events/event-image"
import { EventImageGallery } from "@/components/events/event-image-gallery"
import { fromLocalInputValue, toLocalInputValue } from "@/lib/format"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  event?: SchoolEvent
}

interface EditableEventImage extends EventImageInput {
  key: string
  isObjectUrl?: boolean
}

const maxEventImages = 10

function defaultStart() {
  const d = new Date()
  d.setDate(d.getDate() + 7)
  d.setHours(17, 0, 0, 0)
  return d.toISOString()
}

export function EventFormDialog({ open, onOpenChange, event }: Props) {
  const { createEvent, updateEvent } = useStore()
  const isEdit = Boolean(event)
  const imageInputId = "ev-images"
  const imagesRef = useRef<EditableEventImage[]>([])

  const [title, setTitle] = useState(event?.title ?? "")
  const [description, setDescription] = useState(event?.description ?? "")
  const [category, setCategory] = useState(event?.category ?? "")
  const [startsAt, setStartsAt] = useState(event?.startsAt ?? defaultStart())
  const [endsAt, setEndsAt] = useState(
    event?.endsAt ?? new Date(new Date(defaultStart()).getTime() + 2 * 3600_000).toISOString(),
  )
  const [location, setLocation] = useState(event?.location ?? "")
  const [capacity, setCapacity] = useState(String(event?.capacity ?? 30))
  const [images, setImages] = useState<EditableEventImage[]>(() => buildInitialImages(event))
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    imagesRef.current = images
  }, [images])

  useEffect(() => {
    return () => {
      revokeObjectUrls(imagesRef.current)
    }
  }, [])

  useEffect(() => {
    if (!open) {
      return
    }

    const nextStart = event?.startsAt ?? defaultStart()
    const nextEnd = event?.endsAt ?? new Date(new Date(nextStart).getTime() + 2 * 3600_000).toISOString()

    setTitle(event?.title ?? "")
    setDescription(event?.description ?? "")
    setCategory(event?.category ?? "")
    setStartsAt(nextStart)
    setEndsAt(nextEnd)
    setLocation(event?.location ?? "")
    setCapacity(String(event?.capacity ?? 30))
    setImages((current) => {
      revokeObjectUrls(current)
      return buildInitialImages(event)
    })
  }, [event, open])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)

    const input: EventInput = {
      title,
      description,
      category,
      startsAt,
      endsAt,
      location,
      capacity: Number.parseInt(capacity, 10),
      status: event?.status ?? "DRAFT",
      images: images.map((image) => ({
        id: image.id,
        url: image.url,
        publicId: image.publicId,
        file: image.file,
      })),
    }

    try {
      if (isEdit && event) {
        await updateEvent(event.id, input)
        toast.success("Event updated.")
      } else {
        await createEvent(input)
        toast.success("Draft event created.")
      }
      onOpenChange(false)
    } catch (err) {
      if (err instanceof ApiError) toast.error(`${err.status} - ${err.message}`)
      else toast.error("Could not save event.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const addImages = (files: FileList | null) => {
    if (!files) {
      return
    }

    const selectedFiles = Array.from(files)
    const remainingSlots = maxEventImages - images.length
    if (remainingSlots <= 0) {
      toast.error(`You can attach up to ${maxEventImages} images.`)
      return
    }

    if (selectedFiles.length > remainingSlots) {
      toast.error(`Only ${remainingSlots} more image${remainingSlots === 1 ? "" : "s"} can be added.`)
    }

    const newImages = selectedFiles.slice(0, remainingSlots).map((file) => ({
      key: crypto.randomUUID(),
      url: URL.createObjectURL(file),
      file,
      isObjectUrl: true,
    }))

    setImages((current) => [...current, ...newImages])
  }

  const moveImage = (key: string, direction: -1 | 1) => {
    setImages((current) => {
      const index = current.findIndex((image) => image.key === key)
      const nextIndex = index + direction
      if (index === -1 || nextIndex < 0 || nextIndex >= current.length) {
        return current
      }

      const nextImages = [...current]
      const [image] = nextImages.splice(index, 1)
      nextImages.splice(nextIndex, 0, image)
      return nextImages
    })
  }

  const removeImage = (key: string) => {
    setImages((current) => {
      const imageToRemove = current.find((image) => image.key === key)
      if (imageToRemove?.isObjectUrl) {
        URL.revokeObjectURL(imageToRemove.url)
      }

      return current.filter((image) => image.key !== key)
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit draft event" : "Create draft event"}</DialogTitle>
          <DialogDescription>
            New events start as a draft. Publish them to make them visible to students.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} id="event-form">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={imageInputId}>Event pictures</FieldLabel>
              <EventImageGallery
                images={images.map((image) => ({ url: image.url }))}
                alt={title || "Event picture preview"}
              />
              <Input
                id={imageInputId}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={(e) => {
                  addImages(e.target.files)
                  e.target.value = ""
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => document.getElementById(imageInputId)?.click()}
                  disabled={images.length >= maxEventImages}
                >
                  <ImagePlus data-icon="inline-start" />
                  Add pictures
                </Button>
                <span className="text-xs text-muted-foreground">{images.length} / {maxEventImages} attached</span>
              </div>
              {images.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {images.map((image, index) => (
                    <div key={image.key} className="rounded-xl border bg-card/60 p-3">
                      <EventImage
                        src={image.url}
                        alt={`${title || "Event image"} ${index + 1}`}
                        className="aspect-[16/10] w-full rounded-lg"
                      />
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-muted-foreground">#{index + 1}</span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="size-8"
                            onClick={() => moveImage(image.key, -1)}
                            disabled={index === 0}
                          >
                            <ArrowLeft className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="size-8"
                            onClick={() => moveImage(image.key, 1)}
                            disabled={index === images.length - 1}
                          >
                            <ArrowRight className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="size-8"
                            onClick={() => removeImage(image.key)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <FieldDescription>Attach up to 10 JPEG, PNG, or WebP images. The first image is used as the cover.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="ev-title">Title</FieldLabel>
              <Input
                id="ev-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Intro to Machine Learning Workshop"
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="ev-desc">Description</FieldLabel>
              <Textarea
                id="ev-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this event about?"
                rows={3}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="ev-category">Category</FieldLabel>
              <Input
                id="ev-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Workshop, Club, Lecture..."
                required
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="ev-start">Starts</FieldLabel>
                <Input
                  id="ev-start"
                  type="datetime-local"
                  value={toLocalInputValue(startsAt)}
                  onChange={(e) => setStartsAt(fromLocalInputValue(e.target.value))}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="ev-end">Ends</FieldLabel>
                <Input
                  id="ev-end"
                  type="datetime-local"
                  value={toLocalInputValue(endsAt)}
                  onChange={(e) => setEndsAt(fromLocalInputValue(e.target.value))}
                  required
                />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="ev-location">Location or URL</FieldLabel>
              <Input
                id="ev-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Room 204 or https://..."
              />
              <FieldDescription>Plain text - a room name or a meeting link.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="ev-capacity">Capacity</FieldLabel>
              <Input
                id="ev-capacity"
                type="number"
                min={1}
                step={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                required
              />
              <FieldDescription>Integer of at least 1. Extra registrants are waitlisted.</FieldDescription>
            </Field>
          </FieldGroup>
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="event-form" disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : isEdit ? "Save changes" : "Create draft"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function buildInitialImages(event?: SchoolEvent): EditableEventImage[] {
  return (event?.images ?? []).map((image) => ({
    key: image.id || `${image.publicId}-${image.displayOrder}`,
    id: image.id,
    publicId: image.publicId,
    url: image.url,
  }))
}

function revokeObjectUrls(images: EditableEventImage[]) {
  images.forEach((image) => {
    if (image.isObjectUrl) {
      URL.revokeObjectURL(image.url)
    }
  })
}
