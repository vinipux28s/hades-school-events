"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { ApiError, useStore } from "@/lib/store"
import type { EventInput, SchoolEvent } from "@/lib/types"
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
import { fromLocalInputValue, toLocalInputValue } from "@/lib/format"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  event?: SchoolEvent
}

function defaultStart() {
  const d = new Date()
  d.setDate(d.getDate() + 7)
  d.setHours(17, 0, 0, 0)
  return d.toISOString()
}

export function EventFormDialog({ open, onOpenChange, event }: Props) {
  const { createEvent, updateEvent } = useStore()
  const isEdit = Boolean(event)

  const [title, setTitle] = useState(event?.title ?? "")
  const [description, setDescription] = useState(event?.description ?? "")
  const [category, setCategory] = useState(event?.category ?? "")
  const [startsAt, setStartsAt] = useState(event?.startsAt ?? defaultStart())
  const [endsAt, setEndsAt] = useState(
    event?.endsAt ?? new Date(new Date(defaultStart()).getTime() + 2 * 3600_000).toISOString(),
  )
  const [location, setLocation] = useState(event?.location ?? "")
  const [capacity, setCapacity] = useState(String(event?.capacity ?? 30))
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imageAction, setImageAction] = useState<"keep" | "remove">("keep")
  const [previewUrl, setPreviewUrl] = useState(event?.imageUrl ?? "")
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!imageFile) {
      setPreviewUrl(imageAction === "remove" ? "" : event?.imageUrl ?? "")
      return
    }

    const objectUrl = URL.createObjectURL(imageFile)
    setPreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [event?.imageUrl, imageAction, imageFile])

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
      imageAction,
      imageFile,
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
              <FieldLabel htmlFor="ev-image">Event image</FieldLabel>
              <EventImage src={previewUrl} alt={title || "Event image preview"} className="aspect-[16/9] w-full rounded-xl" />
              <Input
                id="ev-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null
                  setImageFile(file)
                  setImageAction("keep")
                }}
              />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => document.getElementById("ev-image")?.click()}>
                  {previewUrl ? "Replace image" : "Choose image"}
                </Button>
                {previewUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setImageFile(null)
                      setImageAction("remove")
                      const input = document.getElementById("ev-image") as HTMLInputElement | null
                      if (input) input.value = ""
                    }}
                  >
                    Remove image
                  </Button>
                )}
              </div>
              <FieldDescription>JPEG, PNG, or WebP up to 10 MB.</FieldDescription>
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