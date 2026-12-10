import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { prepareCroppedImage } from "./image";
import type { ImageCrop, ImageDirectory } from "./image";
import type { PendingImage } from "./types";

interface Size {
  width: number;
  height: number;
}

interface Point {
  x: number;
  y: number;
}

interface ImageCropDialogProps {
  file: File;
  id: string;
  directory: ImageDirectory;
  onApply: (image: PendingImage) => void;
  onClose: () => void;
}

const centered: Point = { x: 0.5, y: 0.5 };
const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));

function CropPreview({ src, size, crop, label }: { src: string; size: Size; crop: ImageCrop; label: string }) {
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 text-xs font-semibold text-white/65">{label}</figcaption>
      <div className="relative overflow-hidden rounded-xl bg-[#111111]" style={{ aspectRatio: crop.width / crop.height }}>
        <img
          src={src}
          alt=""
          className="pointer-events-none absolute max-w-none select-none"
          style={{
            width: `${size.width / crop.width * 100}%`,
            height: `${size.height / crop.height * 100}%`,
            left: `${-crop.x / crop.width * 100}%`,
            top: `${-crop.y / crop.height * 100}%`,
          }}
        />
      </div>
    </figure>
  );
}

export function ImageCropDialog({ file, id, directory, onApply, onClose }: ImageCropDialogProps) {
  const titleId = useId();
  const instructionsId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ pointerId: number; start: Point; crop: ImageCrop; scale: number } | null>(null);
  const [source, setSource] = useState("");
  const [size, setSize] = useState<Size | null>(null);
  const [center, setCenter] = useState(centered);
  const [zoom, setZoom] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isPromotion = directory === "promotions";
  const aspect = isPromotion ? 4 / 5 : 5 / 3;

  useEffect(() => {
    const dialog = dialogRef.current;
    const url = URL.createObjectURL(file);
    setSource(url);
    dialog?.showModal();
    return () => {
      dialog?.close();
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const cropWidth = size ? Math.min(size.width, size.height * aspect) / zoom : 0;
  const cropHeight = cropWidth / aspect;
  const crop = size ? {
    x: clamp(center.x * size.width - cropWidth / 2, size.width - cropWidth),
    y: clamp(center.y * size.height - cropHeight / 2, size.height - cropHeight),
    width: cropWidth,
    height: cropHeight,
  } : null;
  const moveCrop = (origin: ImageCrop, deltaX: number, deltaY: number) => {
    if (!size) return;
    const x = clamp(origin.x + deltaX, size.width - origin.width);
    const y = clamp(origin.y + deltaY, size.height - origin.height);
    setCenter({ x: (x + origin.width / 2) / size.width, y: (y + origin.height / 2) / size.height });
  };

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!crop || !size || !event.isPrimary || event.button !== 0 || saving) return;
    const width = event.currentTarget.getBoundingClientRect().width;
    if (!width) return;
    dragRef.current = {
      pointerId: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      crop,
      scale: size.width / width,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const dragCrop = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    moveCrop(drag.crop, (event.clientX - drag.start.x) * drag.scale, (event.clientY - drag.start.y) * drag.scale);
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  };

  const moveWithKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!crop || saving) return;
    const directions: Record<string, Point | undefined> = {
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
    };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = crop.width * (event.shiftKey ? 0.1 : 0.02);
    moveCrop(crop, direction.x * step, direction.y * step);
  };

  const apply = async () => {
    const image = imageRef.current;
    if (!image || !crop || saving) return;
    setSaving(true);
    setError("");
    try {
      onApply(await prepareCroppedImage(image, crop, id, directory));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذّر اعتماد الصورة.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      dir="rtl"
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}
      className="m-auto max-h-[92dvh] w-[calc(100%_-_1.5rem)] max-w-4xl overflow-y-auto rounded-2xl border border-white/15 bg-[#171717] text-white shadow-2xl backdrop:bg-black/75"
    >
      <div className="space-y-4 p-4 sm:p-6">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-lg font-bold sm:text-xl">{isPromotion ? "قص صورة المنشور" : "قص صورة القسم"}</h2>
            <p id={instructionsId} className="mt-1 text-sm text-white/65">حرّك الإطار بالسحب أو بالأسهم، واستعمل التكبير لاختيار الجزء الظاهر.</p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="إغلاق محرر الصورة" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-50">
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
          <div className="min-w-0 space-y-3">
            <div className="rounded-xl bg-black/40 p-2">
              <div
                tabIndex={crop ? 0 : -1}
                role="group"
                aria-label="إطار قص الصورة"
                aria-describedby={instructionsId}
                onPointerDown={startDrag}
                onPointerMove={dragCrop}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onLostPointerCapture={endDrag}
                onKeyDown={moveWithKeys}
                className="relative mx-auto w-fit max-w-full touch-none select-none overflow-hidden rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#D4A017]"
                style={{ cursor: crop ? "move" : "default" }}
              >
                {source && <img
                  ref={imageRef}
                  src={source}
                  alt="الصورة الأصلية"
                  draggable={false}
                  className="pointer-events-none block max-h-[42dvh] w-auto max-w-full select-none sm:max-h-[52dvh]"
                  onLoad={(event) => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
                  onError={() => setError("المتصفح ما قدرش يفتح الصورة. جرّب ملف صورة آخر.")}
                />}
                {size && crop && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute box-border border-2 border-[#F1C04B] shadow-[0_0_0_9999px_rgba(0,0,0,0.65)]"
                    style={{
                      left: `${crop.x / size.width * 100}%`, top: `${crop.y / size.height * 100}%`,
                      width: `${crop.width / size.width * 100}%`, height: `${crop.height / size.height * 100}%`,
                    }}
                  >
                    <div className="absolute inset-y-0 left-1/3 right-1/3 border-x border-white/40" />
                    <div className="absolute inset-x-0 bottom-1/3 top-1/3 border-y border-white/40" />
                  </div>
                )}
              </div>
              {!crop && !error && <p role="status" className="p-4 text-center text-sm text-white/60">جاري فتح الصورة…</p>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm text-white/75">
                <span>التكبير</span>
                <input aria-label="التكبير" type="range" dir="ltr" min={1} max={4} step={0.05} value={zoom}
                  onChange={(event) => setZoom(event.currentTarget.valueAsNumber)} disabled={!crop || saving}
                  className="min-w-0 flex-1 accent-[#D4A017]" />
                <span dir="ltr" className="w-11 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
              </label>
              <button type="button" onClick={() => { setZoom(1); setCenter(centered); }} disabled={!crop || saving}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/5 px-3 text-sm hover:bg-white/10 disabled:opacity-45">
                <RotateCcw size={15} aria-hidden="true" /> إعادة الضبط
              </button>
            </div>
          </div>

          {size && crop && (
            <div className="w-full max-w-[176px]">
              <CropPreview src={source} size={size} crop={crop} label={isPromotion ? "معاينة الإعلان" : "معاينة القسم"} />
            </div>
          )}
        </div>

        {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
        <footer className="flex justify-end gap-2 border-t border-white/10 pt-3">
          <button type="button" onClick={onClose} disabled={saving} className="min-h-11 rounded-xl bg-white/5 px-4 text-sm hover:bg-white/10 disabled:opacity-50">إلغاء</button>
          <button type="button" onClick={() => void apply()} disabled={!crop || saving}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#D4A017] px-4 text-sm font-bold text-black hover:bg-[#E2B22D] disabled:opacity-50">
            <Check size={17} aria-hidden="true" /> {saving ? "جاري تجهيز الصورة…" : "اعتماد القص"}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
