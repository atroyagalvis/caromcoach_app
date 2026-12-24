import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  RefreshCw,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import {
  captureVideoFrame,
  describeCameraError,
} from "../lib/imageUtils.ts";

interface CameraCaptureModalProps {
  onCapture: (dataUrl: string) => void;
  onClose: () => void;
  onFallbackUpload?: () => void;
}

type FacingMode = "environment" | "user";

export function CameraCaptureModal({
  onCapture,
  onClose,
  onFallbackUpload,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<FacingMode>("environment");
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [cameraState, setCameraState] = useState<
    "starting" | "live" | "preview" | "error"
  >("starting");
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      stopStream();
      setCapturedUrl(null);
      setErrorMessage(null);
      setCameraState("starting");

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        setErrorMessage(
          "Live camera capture is not supported on this device. You can upload an image instead."
        );
        setCameraState("error");
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
        } catch (constraintErr) {
          const errName =
            constraintErr &&
            typeof constraintErr === "object" &&
            "name" in constraintErr
              ? String((constraintErr as { name?: unknown }).name)
              : "";
          if (
            errName === "OverconstrainedError" ||
            errName === "ConstraintNotSatisfiedError"
          ) {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          } else {
            throw constraintErr;
          }
        }

        if (cancelled) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }

        streamRef.current = stream;

        if (typeof navigator.mediaDevices.enumerateDevices === "function") {
          navigator.mediaDevices
            .enumerateDevices()
            .then((devices) => {
              if (cancelled) return;
              const videoInputs = devices.filter(
                (d) => d.kind === "videoinput"
              );
              setHasMultipleCameras(videoInputs.length > 1);
            })
            .catch(() => {
              // Ignore device enumeration errors
            });
        }

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {
            // Some WebViews start playback automatically once metadata loads
          });
        }

        if (!cancelled) {
          setCameraState("live");
        }
      } catch (err) {
        if (cancelled) return;
        setErrorMessage(describeCameraError(err));
        setCameraState("error");
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [facingMode, attempt, stopStream]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        stopStream();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, stopStream]);

  function handleClose() {
    stopStream();
    onClose();
  }

  function handleSnap() {
    const video = videoRef.current;
    if (!video) return;
    try {
      const dataUrl = captureVideoFrame(video);
      stopStream();
      setCapturedUrl(dataUrl);
      setCameraState("preview");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not capture photo."
      );
    }
  }

  function handleRetake() {
    setCapturedUrl(null);
    setAttempt((n) => n + 1);
  }

  function handleConfirm() {
    if (!capturedUrl) return;
    stopStream();
    onCapture(capturedUrl);
  }

  function handleFlipCamera() {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  }

  return (
    <div
      className="fixed inset-0 z-[60] safe-fullscreen flex flex-col bg-slate-950 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Take Drill Photo"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/80 flex-shrink-0">
        <button
          type="button"
          onClick={handleClose}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold transition-colors"
        >
          <X className="w-4 h-4" />
          Cancel
        </button>

        <span className="text-sm font-bold tracking-tight">
          {cameraState === "preview" ? "Review Photo" : "Take Drill Photo"}
        </span>

        {cameraState === "live" && hasMultipleCameras ? (
          <button
            type="button"
            onClick={handleFlipCamera}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-bold transition-colors"
            aria-label="Switch camera"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Flip
          </button>
        ) : (
          <div className="w-16" />
        )}
      </div>

      <div className="flex-1 relative flex items-center justify-center overflow-hidden bg-black p-4">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`max-w-full max-h-full rounded-2xl object-contain ${
            cameraState === "live" ? "opacity-100" : "opacity-0 absolute pointer-events-none"
          }`}
        />

        {cameraState === "starting" && (
          <div className="flex flex-col items-center gap-3 text-slate-300">
            <div className="w-9 h-9 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Starting camera...
            </p>
          </div>
        )}

        {cameraState === "preview" && capturedUrl && (
          <img
            src={capturedUrl}
            alt="Captured drill photo"
            className="max-w-full max-h-full rounded-2xl object-contain border border-slate-800 shadow-2xl animate-pop-in"
          />
        )}

        {cameraState === "error" && (
          <div className="max-w-xs w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-4 animate-pop-in">
            <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white">
                Camera Unavailable
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                {errorMessage}
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAttempt((n) => n + 1)}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Retry Camera
              </button>
              {onFallbackUpload && (
                <button
                  type="button"
                  onClick={() => {
                    stopStream();
                    onFallbackUpload();
                  }}
                  className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  Upload Image Instead
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="px-6 py-5 border-t border-slate-800/80 bg-slate-950 flex-shrink-0">
        {cameraState === "live" && (
          <div className="flex flex-col items-center gap-2">
            {errorMessage && (
              <p className="text-xs text-red-400 text-center mb-1">
                {errorMessage}
              </p>
            )}
            <button
              type="button"
              onClick={handleSnap}
              className="w-16 h-16 rounded-full bg-white hover:bg-slate-100 active:scale-95 transition-transform flex items-center justify-center ring-4 ring-white/25 shadow-lg"
              aria-label="Capture photo"
            >
              <Camera className="w-7 h-7 text-slate-950" />
            </button>
            <span className="text-[11px] text-slate-400">
              Frame the table position and tap to capture
            </span>
          </div>
        )}

        {cameraState === "preview" && (
          <div className="flex gap-3 max-w-sm mx-auto">
            <button
              type="button"
              onClick={handleRetake}
              className="flex-1 py-3.5 px-4 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl text-sm font-bold flex items-center justify-center gap-2 active:scale-95 transition-transform"
            >
              <RotateCcw className="w-4 h-4" />
              Retake
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="flex-1 py-3.5 px-4 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-blue-500/25 active:scale-95 transition-transform"
            >
              <Check className="w-4 h-4" />
              Use Photo
            </button>
          </div>
        )}

        {(cameraState === "starting" || cameraState === "error") && (
          <div className="text-center text-[11px] text-slate-500">
            Photos are resized and saved locally on your device.
          </div>
        )}
      </div>
    </div>
  );
}
