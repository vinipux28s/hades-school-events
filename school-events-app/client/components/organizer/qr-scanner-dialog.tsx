"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Camera, CheckCircle2, Loader2, ScanLine, TriangleAlert } from "lucide-react"
import type { Registration, SchoolEvent } from "@/lib/types"
import { ApiError } from "@/lib/store"
import {
  buildScannerConfig,
  isMobileScannerPlatform,
  releaseScannerCamera,
  resolveScannerCameraConfig,
} from "@/lib/qr-scanner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

type ScannerState = "idle" | "starting" | "scanning" | "success" | "error"

type CameraOption = {
  id: string
  label: string
}

type QrScannerDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  event: SchoolEvent
  onScan: (payload: string) => Promise<Registration>
}

type Html5QrcodeInstance = {
  start: (
    cameraIdOrConfig: string | MediaTrackConstraints,
    configuration: Record<string, unknown>,
    qrCodeSuccessCallback: (decodedText: string) => void,
    qrCodeErrorCallback: (errorMessage: string) => void,
  ) => Promise<void>
  stop: () => Promise<void>
  clear: () => void
  getState?: () => number
}

const cameraPreferenceKey = "hades.qr-scanner.camera-id"
const SCANNING_STATE = 2

function pickPreferredCamera(cameras: CameraOption[]) {
  return cameras.find((camera) => /back|rear|environment/i.test(camera.label))?.id ?? cameras[0]?.id ?? null
}

export function QrScannerDialog({ open, onOpenChange, event, onScan }: QrScannerDialogProps) {
  const isMobileScanner = isMobileScannerPlatform()
  const [scannerState, setScannerState] = useState<ScannerState>("idle")
  const [message, setMessage] = useState("Point the camera at a student's rotating QR ticket.")
  const [availableCameras, setAvailableCameras] = useState<CameraOption[]>([])
  const [selectedCameraId, setSelectedCameraId] = useState<string | null>(isMobileScanner ? "environment" : null)
  const [scannerAttempt, setScannerAttempt] = useState(0)
  const processingRef = useRef(false)
  const resetTimerRef = useRef<number | null>(null)
  const scannerRef = useRef<Html5QrcodeInstance | null>(null)
  const scannerStartedRef = useRef(false)
  const scannerId = useMemo(() => `qr-scanner-${event.id.replace(/[^a-zA-Z0-9]/g, "")}`, [event.id])

  const teardownScanner = useCallback(async () => {
    processingRef.current = false
    if (resetTimerRef.current) {
      window.clearTimeout(resetTimerRef.current)
      resetTimerRef.current = null
    }

    const activeScanner = scannerRef.current
    scannerRef.current = null
    scannerStartedRef.current = false

    if (activeScanner) {
      try {
        if (activeScanner.getState?.() === SCANNING_STATE) {
          await activeScanner.stop()
        }
      } catch {
        // Best-effort stop before clearing the viewport.
      }

      try {
        activeScanner.clear()
      } catch {
        // Best-effort clear before releasing tracks.
      }
    }

    releaseScannerCamera(scannerId)
  }, [scannerId])

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        void teardownScanner()
      }
      onOpenChange(nextOpen)
    },
    [onOpenChange, teardownScanner],
  )

  useEffect(() => {
    if (!open) {
      setAvailableCameras([])
      setSelectedCameraId(isMobileScanner ? "environment" : null)
      setScannerAttempt(0)
      setScannerState("idle")
      setMessage("Point the camera at a student's rotating QR ticket.")
      void teardownScanner()
      return
    }

    if (isMobileScanner) {
      setSelectedCameraId("environment")
      return
    }

    let disposed = false

    const loadCameras = async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode")
        const cameras = await Html5Qrcode.getCameras().catch(() => [])
        if (disposed) return

        const options = cameras.map((camera) => ({
          id: camera.id,
          label: camera.label?.trim() || `Camera ${camera.id.slice(0, 8)}`,
        }))
        setAvailableCameras(options)

        const storedCameraId = window.localStorage.getItem(cameraPreferenceKey)
        const preferredCameraId =
          options.find((camera) => camera.id === storedCameraId)?.id ??
          pickPreferredCamera(options)

        setSelectedCameraId(preferredCameraId)
      } catch {
        if (!disposed) {
          setSelectedCameraId(null)
        }
      }
    }

    void loadCameras()

    return () => {
      disposed = true
    }
  }, [isMobileScanner, open, event.id, teardownScanner])

  useEffect(() => {
    if (!open) {
      return
    }

    if (!isMobileScanner && selectedCameraId === null) {
      return
    }

    let disposed = false

    const resetProcessing = () => {
      if (resetTimerRef.current) {
        window.clearTimeout(resetTimerRef.current)
      }

      resetTimerRef.current = window.setTimeout(() => {
        processingRef.current = false
        setScannerState("scanning")
        setMessage("Ready for the next ticket.")
      }, 1400)
    }

    const startScanner = async () => {
      await teardownScanner()
      if (disposed) return

      setScannerState("starting")
      setMessage("Starting camera...")

      try {
        const { Html5Qrcode } = await import("html5-qrcode")
        if (disposed) return

        releaseScannerCamera(scannerId)
        const scanner = new Html5Qrcode(scannerId) as Html5QrcodeInstance
        scannerRef.current = scanner

        await scanner.start(
          resolveScannerCameraConfig(selectedCameraId),
          buildScannerConfig(isMobileScanner),
          async (decodedText: string) => {
            if (processingRef.current) return

            processingRef.current = true

            try {
              const registration = await onScan(decodedText)
              if (disposed) return
              await playSuccessTone()
              setScannerState("success")
              setMessage(`${registration.userName ?? "Student"} checked in.`)
            } catch (error) {
              if (disposed) return
              setScannerState("error")
              setMessage(error instanceof ApiError ? `${error.status} - ${error.message}` : "Could not verify this ticket.")
            } finally {
              if (!disposed) {
                resetProcessing()
              }
            }
          },
          () => undefined,
        )
        scannerStartedRef.current = true

        if (disposed) return
        setScannerState("scanning")
        setMessage("Point the camera at a student's rotating QR ticket.")
      } catch (error) {
        if (disposed) return
        scannerStartedRef.current = false
        scannerRef.current = null
        releaseScannerCamera(scannerId)
        setScannerState("error")
        setMessage(
          error instanceof Error && error.message
            ? error.message
            : "Unable to access the camera. Grant permission or choose another camera.",
        )
      }
    }

    void startScanner()

    return () => {
      disposed = true
      void teardownScanner()
    }
  }, [event.id, isMobileScanner, onScan, open, scannerAttempt, scannerId, selectedCameraId, teardownScanner])

  const handleCameraChange = (cameraId: string) => {
    window.localStorage.setItem(cameraPreferenceKey, cameraId)
    setSelectedCameraId(cameraId)
  }

  const handleRetryCamera = () => {
    setScannerAttempt((attempt) => attempt + 1)
    setMessage("Retrying camera access...")
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl gap-4 p-0 sm:max-w-2xl">
        <div className="p-5">
          <DialogHeader>
            <DialogTitle>Scan QR Code Ticket</DialogTitle>
            <DialogDescription>
              {event.title}. The scanner uses the browser camera directly, so it works in laptops, mobile browsers, and Tauri webviews.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div
              className={cn(
                "overflow-hidden rounded-2xl border bg-black/90 p-3 transition-colors",
                scannerState === "success" && "border-green-400 shadow-[0_0_0_1px_rgba(74,222,128,0.45)]",
                scannerState === "error" && "border-destructive shadow-[0_0_0_1px_rgba(239,68,68,0.35)]",
              )}
            >
              <div id={scannerId} className="qr-scanner-viewport rounded-xl bg-black" />
            </div>

            <div className="flex flex-col gap-3 rounded-2xl border bg-card/70 p-4">
              <div className="flex items-center gap-2">
                {scannerState === "starting" ? (
                  <Loader2 className="size-4 animate-spin text-cyan-300" />
                ) : scannerState === "success" ? (
                  <CheckCircle2 className="size-4 text-green-400" />
                ) : scannerState === "error" ? (
                  <TriangleAlert className="size-4 text-destructive" />
                ) : scannerState === "scanning" ? (
                  <ScanLine className="size-4 text-cyan-300" />
                ) : (
                  <Camera className="size-4 text-muted-foreground" />
                )}
                <p className="text-sm font-medium">
                  {scannerState === "starting"
                    ? "Starting camera"
                    : scannerState === "success"
                      ? "Ticket accepted"
                      : scannerState === "error"
                        ? "Verification failed"
                        : scannerState === "scanning"
                          ? "Scanner live"
                          : "Scanner idle"}
                </p>
              </div>

              {!isMobileScanner && availableCameras.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">Camera source</p>
                  <Select value={selectedCameraId ?? undefined} onValueChange={handleCameraChange}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select a camera" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableCameras.map((camera) => (
                        <SelectItem key={camera.id} value={camera.id}>
                          {camera.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              <p className="text-sm text-muted-foreground">{message}</p>

              {scannerState === "error" ? (
                <Button variant="outline" size="sm" className="w-full" onClick={handleRetryCamera}>
                  Retry camera access
                </Button>
              ) : null}

              <div className="rounded-xl border bg-background/70 p-3 text-xs text-muted-foreground">
                The event check-in gate must stay open. Each ticket rotates every 30 seconds, and expired payloads are rejected by the API.
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

async function playSuccessTone() {
  if (typeof window === "undefined") return

  const AudioContextCtor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioContextCtor) return

  const context = new AudioContextCtor()
  const oscillator = context.createOscillator()
  const gain = context.createGain()

  oscillator.type = "sine"
  oscillator.frequency.setValueAtTime(880, context.currentTime)
  gain.gain.setValueAtTime(0.0001, context.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.08, context.currentTime + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.22)

  oscillator.connect(gain)
  gain.connect(context.destination)
  oscillator.start()
  oscillator.stop(context.currentTime + 0.24)

  await new Promise((resolve) => window.setTimeout(resolve, 260))
  await context.close().catch(() => undefined)
}
