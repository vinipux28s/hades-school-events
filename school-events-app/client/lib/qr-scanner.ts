import { platform } from "@/lib/runtime"

export type ScannerCameraConfig = string | { facingMode: string | { ideal: string } }

export function isMobileScannerPlatform() {
  if (typeof window === "undefined") return false
  return platform === "android" || platform === "ios" || window.matchMedia("(max-width: 1023px)").matches
}

export function resolveScannerCameraConfig(selectedCameraId: string | null): ScannerCameraConfig {
  if (isMobileScannerPlatform()) {
    return { facingMode: { ideal: "environment" } }
  }

  if (selectedCameraId && selectedCameraId !== "environment") {
    return selectedCameraId
  }

  return { facingMode: { ideal: "environment" } }
}

export function buildScannerConfig(isMobile: boolean) {
  if (isMobile) {
    return {
      fps: 10,
      aspectRatio: 1.777778,
      disableFlip: false,
      qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
        const edge = Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.72)
        return { width: edge, height: edge }
      },
      videoConstraints: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    }
  }

  return {
    fps: 10,
    qrbox: { width: 240, height: 240 },
  }
}

export function releaseScannerCamera(containerId: string) {
  const container = document.getElementById(containerId)
  if (!container) return

  container.querySelectorAll("video").forEach((video) => {
    const stream = video.srcObject
    if (stream instanceof MediaStream) {
      stream.getTracks().forEach((track) => track.stop())
    }

    video.srcObject = null
    video.removeAttribute("src")
    void video.load()
  })

  container.querySelectorAll("canvas").forEach((canvas) => {
    const context = canvas.getContext("2d")
    context?.clearRect(0, 0, canvas.width, canvas.height)
  })

  container.replaceChildren()
}
