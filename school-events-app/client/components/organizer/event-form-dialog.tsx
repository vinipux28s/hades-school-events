"use client"

import { ArrowLeft, ArrowRight, ImagePlus, Loader2, RefreshCw, Trash2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { releaseEventImages, uploadEventImages } from "@/lib/api"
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
  previewUrl?: string
  isPreviewObjectUrl?: boolean
  uploadState: "uploaded" | "uploading" | "error"
  uploadError?: string
}

const maxEventImages = 10

function defaultStart() {
  const d = new Date()
  d.setDate(d.getDate() + 7)
  d.setHours(17, 0, 0, 0)
  return d.toISOString()
}

export function EventFormDialog({ open, onOpenChange, event }: Props) {
  const { auth, createEvent, updateEvent } = useStore()
  const isEdit = Boolean(event)
  const imageInputId = "ev-images"
  const imagesRef = useRef<EditableEventImage[]>([])
  const initialPublicIdsRef = useRef<Set<string>>(new Set())
  const releasedPublicIdsRef = useRef<Set<string>>(new Set())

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
  const hasPendingUploads = images.some((image) => image.uploadState === "uploading")
  const hasUploadErrors = images.some((image) => image.uploadState === "error")

  useEffect(() => {
    imagesRef.current = images
  }, [images])

  useEffect(() => {
    return () => {
      const currentImages = imagesRef.current
      revokeObjectUrls(currentImages)
      void releaseTransientUploads(currentImages)
    }
  }, [])

  useEffect(() => {
    if (!open) {
      return
    }

    const currentImages = imagesRef.current
    revokeObjectUrls(currentImages)
    void releaseTransientUploads(currentImages)

    const nextStart = event?.startsAt ?? defaultStart()
    const nextEnd = event?.endsAt ?? new Date(new Date(nextStart).getTime() + 2 * 3600_000).toISOString()
    initialPublicIdsRef.current = new Set((event?.images ?? []).map((image) => image.publicId).filter(Boolean))
    releasedPublicIdsRef.current.clear()

    setTitle(event?.title ?? "")
    setDescription(event?.description ?? "")
    setCategory(event?.category ?? "")
    setStartsAt(nextStart)
    setEndsAt(nextEnd)
    setLocation(event?.location ?? "")
    setCapacity(String(event?.capacity ?? 30))
    setImages(buildInitialImages(event))
  }, [event, open])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (hasPendingUploads) {
      toast.error("Wait for the image uploads to finish before saving.")
      return
    }

    if (hasUploadErrors) {
      toast.error("Resolve the failed image uploads before saving the event.")
      return
    }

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
      initialPublicIdsRef.current = new Set(images.map((image) => image.publicId).filter(Boolean) as string[])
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
      url: "",
      previewUrl: URL.createObjectURL(file),
      file,
      isPreviewObjectUrl: true,
      uploadState: "uploading" as const,
    }))

    setImages((current) => [...current, ...newImages])
    void uploadSelectedImages(newImages)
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
    const imageToRemove = imagesRef.current.find((image) => image.key === key)
    if (imageToRemove?.isPreviewObjectUrl && imageToRemove.previewUrl) {
      URL.revokeObjectURL(imageToRemove.previewUrl)
    }

    if (imageToRemove?.publicId && !initialPublicIdsRef.current.has(imageToRemove.publicId)) {
      void releaseUploadedPublicIds([imageToRemove.publicId])
    }

    setImages((current) => current.filter((image) => image.key !== key))
  }

  const retryImageUpload = (key: string) => {
    const imageToRetry = imagesRef.current.find((image) => image.key === key && image.file)
    if (!imageToRetry) {
      return
    }

    setImages((current) =>
      current.map((image) =>
        image.key === key
          ? {
              ...image,
              uploadState: "uploading",
              uploadError: undefined,
            }
          : image,
      ),
    )

    void uploadSelectedImages([
      {
        ...imageToRetry,
        uploadState: "uploading",
        uploadError: undefined,
      },
    ])
  }

  const uploadSelectedImages = async (pendingImages: EditableEventImage[]) => {
    try {
      const uploadedImages = await uploadEventImages(
        auth,
        pendingImages.map((image) => image.file).filter((file): file is File => Boolean(file)),
      )
      const orphanedPublicIds: string[] = []

      setImages((current) => {
        const currentKeys = new Set(current.map((image) => image.key))
        const uploadsByKey = new Map(pendingImages.map((image, index) => [image.key, uploadedImages[index]]))

        pendingImages.forEach((image, index) => {
          if (!currentKeys.has(image.key)) {
            orphanedPublicIds.push(uploadedImages[index].publicId)
          }
        })

        return current.map((image) => {
          const uploadedImage = uploadsByKey.get(image.key)
          if (!uploadedImage) {
            return image
          }

          return {
            ...image,
            url: uploadedImage.url,
            publicId: uploadedImage.publicId,
            file: null,
            uploadState: "uploaded",
            uploadError: undefined,
          }
        })
      })

      if (orphanedPublicIds.length > 0) {
        void releaseUploadedPublicIds(orphanedPublicIds)
      }
    } catch (error) {
      const message = error instanceof ApiError ? `${error.status} - ${error.message}` : "Could not upload the selected images."
      const pendingKeys = new Set(pendingImages.map((image) => image.key))

      setImages((current) =>
        current.map((image) =>
          pendingKeys.has(image.key)
            ? {
                ...image,
                uploadState: "error",
                uploadError: error instanceof ApiError ? error.message : "Upload failed.",
              }
            : image,
        ),
      )
      toast.error(message)
    }
  }

  const releaseUploadedPublicIds = async (publicIds: string[]) => {
    const nextPublicIds = publicIds.filter(
      (publicId) => publicId && !initialPublicIdsRef.current.has(publicId) && !releasedPublicIdsRef.current.has(publicId),
    )

    if (nextPublicIds.length === 0) {
      return
    }

    nextPublicIds.forEach((publicId) => releasedPublicIdsRef.current.add(publicId))

    try {
      await releaseEventImages(auth, nextPublicIds)
    } catch {
      nextPublicIds.forEach((publicId) => releasedPublicIdsRef.current.delete(publicId))
    }
  }

  const releaseTransientUploads = async (imagesToRelease: EditableEventImage[]) => {
    await releaseUploadedPublicIds(
      imagesToRelease
        .map((image) => image.publicId)
        .filter((publicId): publicId is string => Boolean(publicId && !initialPublicIdsRef.current.has(publicId))),
    )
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
                images={images.map((image) => ({ url: image.previewUrl ?? image.url }))}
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
                {hasPendingUploads && (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" />
                    Uploading in the background
                  </span>
                )}
              </div>
              {images.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {images.map((image, index) => (
                    <div key={image.key} className="rounded-xl border bg-card/60 p-3">
                      <EventImage
                        src={image.previewUrl ?? image.url}
                        alt={`${title || "Event image"} ${index + 1}`}
                        className="aspect-[16/10] w-full rounded-lg"
                      />
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-muted-foreground">#{index + 1}</span>
                        {image.uploadState === "uploading" && (
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Loader2 className="size-3.5 animate-spin" />
                            Uploading...
                          </span>
                        )}
                        {image.uploadState === "uploaded" && !image.id && (
                          <span className="text-xs text-success">Uploaded</span>
                        )}
                        {image.uploadState === "error" && (
                          <span className="max-w-36 truncate text-xs text-destructive" title={image.uploadError}>
                            {image.uploadError || "Upload failed"}
                          </span>
                        )}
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
                          {image.uploadState === "error" && image.file && (
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="size-8"
                              onClick={() => retryImageUpload(image.key)}
                            >
                              <RefreshCw className="size-4" />
                            </Button>
                          )}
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
              <FieldDescription>
                Attach up to 10 JPEG, PNG, or WebP images. Uploads start immediately, and the first image is used as the cover.
              </FieldDescription>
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
          <Button type="submit" form="event-form" disabled={isSubmitting || hasPendingUploads || hasUploadErrors}>
            {isSubmitting ? "Saving..." : hasPendingUploads ? "Uploading images..." : isEdit ? "Save changes" : "Create draft"}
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
    uploadState: "uploaded",
  }))
}

function revokeObjectUrls(images: EditableEventImage[]) {
  images.forEach((image) => {
    if (image.isPreviewObjectUrl && image.previewUrl) {
      URL.revokeObjectURL(image.previewUrl)
    }
  })
}
