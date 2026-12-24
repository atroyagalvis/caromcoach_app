export const DEFAULT_MAX_IMAGE_DIM = 800;
export const DEFAULT_JPEG_QUALITY = 0.8;

export interface ScaledDimensions {
  width: number;
  height: number;
}

export interface ImageCompressionOptions {
  maxDim?: number;
  quality?: number;
}

/**
 * Computes aspect-ratio-preserving dimensions capped to `maxDim` on the longest side.
 */
export function computeScaledDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxDim: number = DEFAULT_MAX_IMAGE_DIM
): ScaledDimensions {
  if (
    !Number.isFinite(sourceWidth) ||
    !Number.isFinite(sourceHeight) ||
    sourceWidth <= 0 ||
    sourceHeight <= 0
  ) {
    throw new Error("Invalid image dimensions.");
  }

  const safeMax = Math.max(1, Math.round(maxDim));
  let width = sourceWidth;
  let height = sourceHeight;

  if (width > height) {
    if (width > safeMax) {
      height *= safeMax / width;
      width = safeMax;
    }
  } else if (height > safeMax) {
    width *= safeMax / height;
    height = safeMax;
  }

  return {
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
  };
}

/**
 * Draws a canvas image source (HTMLImageElement, HTMLVideoElement, ImageBitmap)
 * onto an offscreen canvas scaled to `maxDim` and encodes it as a compressed JPEG data URL.
 */
export function compressCanvasSource(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  options: ImageCompressionOptions = {}
): string {
  const maxDim = options.maxDim ?? DEFAULT_MAX_IMAGE_DIM;
  const quality = options.quality ?? DEFAULT_JPEG_QUALITY;
  const { width, height } = computeScaledDimensions(
    sourceWidth,
    sourceHeight,
    maxDim
  );

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize image canvas.");
  }

  // Paint white background so transparent PNGs don't turn black in JPEG output.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);

  return canvas.toDataURL("image/jpeg", quality);
}

/**
 * Loads an image File (from gallery picker or native mobile camera capture)
 * and compresses it into a local JPEG data URL.
 */
export async function compressImageFile(
  file: File,
  options: ImageCompressionOptions = {}
): Promise<string> {
  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadImageElement(objectUrl);
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      return compressCanvasSource(img, width, height, options);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  return compressCanvasSource(img, width, height, options);
}

/**
 * Captures the current frame from a live HTMLVideoElement as a compressed JPEG data URL.
 */
export function captureVideoFrame(
  video: HTMLVideoElement,
  options: ImageCompressionOptions = {}
): string {
  if (!video.videoWidth || !video.videoHeight) {
    throw new Error("Camera feed is not ready yet.");
  }
  return compressCanvasSource(video, video.videoWidth, video.videoHeight, options);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode the selected image."));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read image file."));
      }
    };
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

/**
 * Returns true on mobile platforms (Android / iOS) where `<input type="file" capture="environment">`
 * launches the OS native camera app (autofocus, flash, wide-angle lens).
 * On desktop WebView / browsers, `capture` is ignored so an in-app camera modal is preferred instead.
 */
export function shouldPreferNativeCameraCapture(
  userAgent: string = typeof navigator !== "undefined" ? navigator.userAgent : ""
): boolean {
  return /Android|iPhone|iPad|iPod/i.test(userAgent);
}

/**
 * Converts a `getUserMedia` error into a clear, user-facing message.
 */
export function describeCameraError(err: unknown): string {
  const name =
    err && typeof err === "object" && "name" in err
      ? String((err as { name?: unknown }).name)
      : "";

  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Camera permission was denied. Allow camera access in your device or app settings, or upload an image instead.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No camera was found on this device. You can upload an image from your files instead.";
    case "NotReadableError":
    case "TrackStartError":
      return "Your camera is currently in use by another app. Close it and tap Retry.";
    case "OverconstrainedError":
    case "ConstraintNotSatisfiedError":
      return "The selected camera lens is unavailable. Try switching cameras or retrying.";
    case "SecurityError":
      return "Camera access is blocked in this context. You can upload an image instead.";
    default:
      if (err instanceof Error && err.message.trim().length > 0) {
        return err.message;
      }
      return "Could not access the camera. Check permissions or upload an image instead.";
  }
}
