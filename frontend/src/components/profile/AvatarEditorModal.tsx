import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  ImagePlus,
  RotateCcw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button, ModalSheet } from "@/components/ui/primitives";
import { DisabledHint, InlineError } from "@/components/ui/states";
import { userInitials } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { cn } from "@/lib/utils";

const CROP_VIEW_SIZE = 240;
const OUTPUT_SIZE = 256;
const MAX_SOURCE_BYTES = 10 * 1024 * 1024; // 10 MB before client resize/crop
const MAX_DATA_URL_LEN = 340_000;

export function UserAvatar({
  name,
  email,
  avatarInitials,
  avatarData,
  size = "md",
  className,
}: {
  name?: string | null;
  email?: string | null;
  avatarInitials?: string | null;
  avatarData?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarData]);

  const dims =
    size === "xl"
      ? "h-[88px] w-[88px] text-[26px]"
      : size === "lg"
      ? "h-16 w-16 text-[20px]"
      : size === "sm"
      ? "h-9 w-9 text-[12px]"
      : "h-12 w-12 text-[15px]";

  const initials = userInitials(name, email, avatarInitials);

  if (avatarData && !imgError) {
    return (
      <img
        src={avatarData}
        alt={name ? `${name}'s profile photo` : "Profile photo"}
        onError={() => setImgError(true)}
        className={cn(
          "rounded-full aspect-square object-cover shrink-0 border border-[var(--line)] bg-[var(--card-inset)] select-none",
          dims,
          className
        )}
      />
    );
  }

  return (
    <div
      aria-label={name ? `${name}'s initials` : "User initials"}
      className={cn(
        "rounded-full aspect-square shrink-0 bg-[var(--primary)] text-[var(--on-primary)] font-semibold flex items-center justify-center select-none shadow-sm",
        dims,
        className
      )}
    >
      {initials}
    </div>
  );
}

type EditorMode = "choose" | "camera" | "crop";

interface CropImageMeta {
  src: string;
  naturalWidth: number;
  naturalHeight: number;
}

function clampOffset(
  offset: { x: number; y: number },
  meta: CropImageMeta,
  zoom: number
): { x: number; y: number } {
  const baseScale = Math.max(
    CROP_VIEW_SIZE / meta.naturalWidth,
    CROP_VIEW_SIZE / meta.naturalHeight
  );
  const scale = baseScale * zoom;
  const renderedW = meta.naturalWidth * scale;
  const renderedH = meta.naturalHeight * scale;
  const maxX = Math.max(0, (renderedW - CROP_VIEW_SIZE) / 2);
  const maxY = Math.max(0, (renderedH - CROP_VIEW_SIZE) / 2);
  return {
    x: Math.min(maxX, Math.max(-maxX, offset.x)),
    y: Math.min(maxY, Math.max(-maxY, offset.y)),
  };
}

export function AvatarEditorModal({
  open,
  onClose,
  name,
  email,
  avatarInitials,
  currentAvatar,
  saving,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  name?: string | null;
  email?: string | null;
  avatarInitials?: string | null;
  currentAvatar?: string | null;
  saving: boolean;
  onSave: (avatarData: string | null) => Promise<void>;
}) {
  const online = useOnlineStatus();
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const [mode, setMode] = useState<EditorMode>("choose");
  const [error, setError] = useState("");
  const [cropMeta, setCropMeta] = useState<CropImageMeta | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [startingCamera, setStartingCamera] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const resetState = useCallback(() => {
    stopCamera();
    setMode("choose");
    setError("");
    setCropMeta(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setStartingCamera(false);
    dragRef.current = null;
  }, [stopCamera]);

  useEffect(() => {
    if (!open) {
      resetState();
    }
    return () => stopCamera();
  }, [open, resetState, stopCamera]);

  const loadDataUrlForCrop = useCallback((src: string) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth < 16 || img.naturalHeight < 16) {
        setError("Image is too small. Please choose another photo.");
        return;
      }
      setError("");
      setCropMeta({
        src,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setMode("crop");
    };
    img.onerror = () => {
      setError("Could not read that image. Please try a JPEG, PNG, or WebP photo.");
    };
    img.src = src;
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file (JPEG, PNG, or WebP).");
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      setError("Image must be under 10 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        loadDataUrlForCrop(reader.result);
      }
    };
    reader.onerror = () => {
      setError("Failed to read the selected file.");
    };
    reader.readAsDataURL(file);
  };

  const openCamera = async () => {
    setError("");
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      // Fallback to native mobile camera file picker
      cameraInputRef.current?.click();
      return;
    }
    setStartingCamera(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 720 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setMode("camera");
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      // Fallback gracefully if permission denied or no camera device
      setError("Camera unavailable or denied. You can also choose a photo from your device.");
    } finally {
      setStartingCamera(false);
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setError("Camera is still starting. Please try again.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Mirror horizontally so the captured selfie matches the preview
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    stopCamera();
    loadDataUrlForCrop(dataUrl);
  };

  const handleZoomChange = (nextZoom: number) => {
    const clamped = Math.min(3, Math.max(1, nextZoom));
    setZoom(clamped);
    if (cropMeta) {
      setOffset((prev) => clampOffset(prev, cropMeta, clamped));
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropMeta) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !cropMeta) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setOffset(clampOffset({ x: drag.originX + dx, y: drag.originY + dy }, cropMeta, zoom));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const handleSaveCrop = async () => {
    if (!cropMeta || !online) return;
    setError("");
    const img = new Image();
    img.onload = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const baseScale = Math.max(
        CROP_VIEW_SIZE / cropMeta.naturalWidth,
        CROP_VIEW_SIZE / cropMeta.naturalHeight
      );
      const scale = baseScale * zoom;
      const ratio = OUTPUT_SIZE / CROP_VIEW_SIZE;
      const drawW = cropMeta.naturalWidth * scale * ratio;
      const drawH = cropMeta.naturalHeight * scale * ratio;
      const dx = OUTPUT_SIZE / 2 + offset.x * ratio - drawW / 2;
      const dy = OUTPUT_SIZE / 2 + offset.y * ratio - drawH / 2;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      ctx.drawImage(img, dx, dy, drawW, drawH);

      let quality = 0.85;
      let out = canvas.toDataURL("image/jpeg", quality);
      while (out.length > MAX_DATA_URL_LEN && quality > 0.4) {
        quality -= 0.15;
        out = canvas.toDataURL("image/jpeg", quality);
      }
      if (out.length > MAX_DATA_URL_LEN) {
        setError("Photo is too complex to save. Please try another image.");
        return;
      }
      try {
        await onSave(out);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save profile photo.");
      }
    };
    img.onerror = () => setError("Could not process image.");
    img.src = cropMeta.src;
  };

  const handleRemove = async () => {
    if (!online) return;
    setError("");
    try {
      await onSave(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove profile photo.");
    }
  };

  const renderScale = cropMeta
    ? Math.max(CROP_VIEW_SIZE / cropMeta.naturalWidth, CROP_VIEW_SIZE / cropMeta.naturalHeight) * zoom
    : 1;

  return (
    <ModalSheet
      open={open}
      onClose={() => {
        stopCamera();
        onClose();
      }}
      title={
        mode === "camera"
          ? "Take Photo"
          : mode === "crop"
          ? "Crop Photo"
          : "Profile Photo"
      }
      subtitle={
        mode === "crop"
          ? "Drag to reposition and use the slider to zoom."
          : undefined
      }
    >
      <div className="space-y-4">
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          className="hidden"
          onChange={handleFileChange}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="user"
          className="hidden"
          onChange={handleFileChange}
        />

        {error && <InlineError message={error} />}

        {mode === "choose" && (
          <div className="space-y-5">
            <div className="flex flex-col items-center gap-3 py-2">
              <UserAvatar
                name={name}
                email={email}
                avatarInitials={avatarInitials}
                avatarData={currentAvatar}
                size="xl"
              />
              {currentAvatar && (
                <button
                  type="button"
                  onClick={() => loadDataUrlForCrop(currentAvatar)}
                  className="text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  Re-crop current photo
                </button>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--line)] bg-[var(--card-inset)] divide-y divide-[var(--line)] overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setError("");
                  galleryInputRef.current?.click();
                }}
                disabled={saving}
                className="pressable w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[var(--card-hover)] disabled:opacity-50 cursor-pointer"
              >
                <span className="h-9 w-9 rounded-lg bg-[var(--card-solid)] border border-[var(--line)] text-[var(--ink-muted)] flex items-center justify-center shrink-0">
                  <ImagePlus className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <span className="text-[14px] font-medium text-[var(--ink)]">
                  Choose from gallery
                </span>
              </button>

              <button
                type="button"
                onClick={openCamera}
                disabled={saving || startingCamera}
                className="pressable w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[var(--card-hover)] disabled:opacity-50 cursor-pointer"
              >
                <span className="h-9 w-9 rounded-lg bg-[var(--card-solid)] border border-[var(--line)] text-[var(--ink-muted)] flex items-center justify-center shrink-0">
                  <Camera className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <span className="text-[14px] font-medium text-[var(--ink)]">
                  {startingCamera ? "Opening camera…" : "Take photo"}
                </span>
              </button>

              {currentAvatar && (
                <button
                  type="button"
                  onClick={handleRemove}
                  disabled={saving || !online}
                  className="pressable w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[var(--card-hover)] disabled:opacity-50 cursor-pointer"
                >
                  <span className="h-9 w-9 rounded-lg bg-[var(--danger-soft)] text-[var(--danger)] flex items-center justify-center shrink-0">
                    <Trash2 className="h-[18px] w-[18px]" strokeWidth={2} />
                  </span>
                  <span className="text-[14px] font-medium text-[var(--danger)]">
                    Remove current photo
                  </span>
                </button>
              )}
            </div>

            {!online && (
              <DisabledHint>Offline — reconnect to save or remove your photo.</DisabledHint>
            )}
          </div>
        )}

        {mode === "camera" && (
          <div className="space-y-4">
            <div className="relative mx-auto w-[260px] h-[260px] rounded-full overflow-hidden border-2 border-[var(--line-strong)] bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover scale-x-[-1]"
              />
            </div>

            <div className="flex items-center justify-center gap-3">
              <Button
                variant="secondary"
                onClick={() => {
                  stopCamera();
                  setMode("choose");
                }}
              >
                <X className="h-4 w-4" strokeWidth={2} />
                Cancel
              </Button>
              <Button onClick={captureFrame}>
                <Camera className="h-4 w-4" strokeWidth={2} />
                Capture
              </Button>
            </div>
          </div>
        )}

        {mode === "crop" && cropMeta && (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-3">
              <div
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                style={{ width: CROP_VIEW_SIZE, height: CROP_VIEW_SIZE, touchAction: "none" }}
                className="relative rounded-full overflow-hidden border-2 border-[var(--accent)] bg-[var(--card-inset)] cursor-grab active:cursor-grabbing select-none"
                aria-label="Drag to reposition photo"
              >
                <img
                  src={cropMeta.src}
                  alt="Crop preview"
                  draggable={false}
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: "50%",
                    width: `${cropMeta.naturalWidth * renderScale}px`,
                    height: `${cropMeta.naturalHeight * renderScale}px`,
                    maxWidth: "none",
                    transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                  }}
                  className="pointer-events-none select-none"
                />
              </div>

              <div className="w-full max-w-[280px] flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleZoomChange(zoom - 0.15)}
                  aria-label="Zoom out"
                  className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:bg-[var(--card-inset)] cursor-pointer"
                >
                  <ZoomOut className="h-4 w-4" strokeWidth={2} />
                </button>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.01}
                  value={zoom}
                  onChange={(e) => handleZoomChange(Number(e.target.value))}
                  aria-label="Zoom level"
                  className="flex-1 accent-[var(--accent)] cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => handleZoomChange(zoom + 0.15)}
                  aria-label="Zoom in"
                  className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:bg-[var(--card-inset)] cursor-pointer"
                >
                  <ZoomIn className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setOffset({ x: 0, y: 0 });
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                  Reset crop
                </button>
                <span className="text-[var(--line-strong)]">•</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode("choose");
                    setCropMeta(null);
                  }}
                  className="text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  Choose another
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex justify-end gap-2">
                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={() => {
                    setMode("choose");
                    setCropMeta(null);
                  }}
                >
                  Back
                </Button>
                <Button loading={saving} disabled={!online} onClick={handleSaveCrop}>
                  {saving ? "Saving…" : "Save Photo"}
                </Button>
              </div>
              {!online && (
                <DisabledHint>Offline — reconnect to save your photo.</DisabledHint>
              )}
            </div>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
