import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent, ReactNode, RefObject } from "react";
import { flushSync } from "react-dom";
import { Check, LoaderCircle, RotateCcw, X } from "lucide-react";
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

interface ImageCropPickerProps {
  id: string;
  directory: ImageDirectory;
  onApply: (image: PendingImage) => void;
  className: string;
  label: string;
  children: ReactNode;
}

interface ImageCropDialogProps extends Pick<ImageCropPickerProps, "id" | "directory" | "onApply"> {
  pickerRef: RefObject<HTMLInputElement>;
  onClose: () => void;
}

const centered: Point = { x: 0.5, y: 0.5 };
const imageLoadError = "المتصفح ما قدرش يفتح الصورة. جرّب ملف صورة آخر.";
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

export function ImageCropPicker({ id, directory, onApply, className, label, children }: ImageCropPickerProps) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const close = useCallback(() => setEditing(false), []);

  const openPicker = () => {
    // Keep the native picker in the button's user gesture, with the loader already mounted.
    flushSync(() => setEditing(true));
    pickerRef.current?.click();
  };

  return (
    <>
      <button type="button" className={className} aria-label={label} aria-haspopup="dialog" onClick={openPicker}>
        {children}
      </button>
      {editing && (
        <ImageCropDialog id={id} directory={directory} pickerRef={pickerRef} onClose={close}
          onApply={(image) => { onApply(image); close(); }} />
      )}
    </>
  );
}

function ImageCropDialog({ pickerRef, id, directory, onApply, onClose }: ImageCropDialogProps) {
  const titleId = useId();
  const instructionsId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ pointerId: number; start: Point; crop: ImageCrop; scale: number } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState("");
  const [size, setSize] = useState<Size | null>(null);
  const [center, setCenter] = useState(centered);
  const [zoom, setZoom] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isPromotion = directory === "promotions";
  const aspect = isPromotion ? 4 / 5 : 5 / 3;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const picker = pickerRef.current;
    const cancelPick = (event: Event) => {
      event.stopPropagation();
      onClose();
    };
    picker?.addEventListener("cancel", cancelPick);
    dialog?.showModal();
    return () => {
      picker?.removeEventListener("cancel", cancelPick);
      dialog?.close();
    };
  }, [onClose, pickerRef]);

  useEffect(() => {
    if (!file) return;
    let url: string | undefined;
    let decodeFrame = 0;
    // Allow one paint of the loader before handing the selected file to the image decoder.
    const paintFrame = requestAnimationFrame(() => {
      decodeFrame = requestAnimationFrame(() => {
        try {
          url = URL.createObjectURL(file);
          setSource(url);
        } catch {
          setError(imageLoadError);
        }
      });
    });
    return () => {
      cancelAnimationFrame(paintFrame);
      cancelAnimationFrame(decodeFrame);
      if (url) URL.revokeObjectURL(url);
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

  const showImage = async (image: HTMLImageElement) => {
    const url = image.currentSrc;
    try {
      await image.decode?.();
      if (imageRef.current === image && image.currentSrc === url) {
        setSize({ width: image.naturalWidth, height: image.naturalHeight });
      }
    } catch {
      if (imageRef.current === image && image.currentSrc === url) setError(imageLoadError);
    }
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
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-[#171717] text-white shadow-2xl backdrop:bg-black/75 sm:m-auto sm:h-auto sm:max-h-[92dvh] sm:w-[calc(100%_-_1.5rem)] sm:max-w-4xl sm:rounded-2xl sm:border sm:border-white/15"
    >
      <input
        ref={pickerRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const chosenFile = event.currentTarget.files?.[0];
          if (chosenFile) setFile(chosenFile);
          else onClose();
        }}
      />
      <div className="flex h-full max-h-[100dvh] flex-col sm:h-auto sm:max-h-[92dvh]">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 px-4 pb-3 pt-[max(0.875rem,env(safe-area-inset-top))] sm:px-6 sm:pt-5">
          <div>
            <h2 id={titleId} className="text-lg font-bold sm:text-xl">{isPromotion ? "قص صورة المنشور" : "قص صورة القسم"}</h2>
            <p id={instructionsId} className="mt-1 text-sm text-white/65">اسحب الإطار واستعمل التكبير لاختيار الجزء الظاهر.</p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="إغلاق محرر الصورة" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-50">
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-3 sm:p-6">
          {!crop && !error && (
            <div role="status" className="flex min-h-56 flex-1 flex-col items-center justify-center gap-3 text-center text-sm text-white/70">
              <LoaderCircle aria-hidden="true" className="h-10 w-10 text-[#D4A017] motion-safe:animate-spin" />
              <span>جاري تحميل الصورة…</span>
            </div>
          )}
          <div className={crop ? "grid grid-cols-[minmax(0,1fr)_5.75rem] items-start gap-3 sm:grid-cols-[minmax(0,1fr)_11rem] sm:gap-4" : "hidden"}>
            <div className="col-span-2 min-w-0 rounded-xl bg-black/40 p-2 sm:col-span-1">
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
                  decoding="async"
                  draggable={false}
                  className="pointer-events-none block max-h-[46dvh] w-auto max-w-full select-none sm:max-h-[52dvh]"
                  onLoad={(event) => void showImage(event.currentTarget)}
                  onError={() => setError(imageLoadError)}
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
            </div>
            <div className="min-w-0 sm:flex sm:items-end sm:gap-3">
              <label className="block min-w-0 flex-1 text-sm text-white/75">
                <span className="flex items-center justify-between gap-2">
                  <span>التكبير</span>
                  <span dir="ltr" className="tabular-nums">{Math.round(zoom * 100)}%</span>
                </span>
                <input aria-label="التكبير" type="range" dir="ltr" min={1} max={4} step={0.05} value={zoom}
                  onChange={(event) => setZoom(event.currentTarget.valueAsNumber)} disabled={!crop || saving}
                  className="block h-11 w-full accent-[#D4A017]" />
              </label>
              <button type="button" onClick={() => { setZoom(1); setCenter(centered); }} disabled={!crop || saving}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/5 px-3 text-sm hover:bg-white/10 disabled:opacity-45">
                <RotateCcw size={15} aria-hidden="true" /> إعادة الضبط
              </button>
            </div>

            {size && crop && (
              <div className="min-w-0 sm:col-start-2 sm:row-span-2 sm:row-start-1">
                <CropPreview src={source} size={size} crop={crop} label={isPromotion ? "معاينة الإعلان" : "معاينة القسم"} />
              </div>
            )}
          </div>
          {error && <p role="alert" className="mt-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
        </div>

        <footer className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)] gap-2 border-t border-white/10 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:flex sm:justify-end sm:px-6">
          <button type="button" onClick={onClose} disabled={saving} className="min-h-12 rounded-xl bg-white/5 px-4 text-sm hover:bg-white/10 disabled:opacity-50">إلغاء</button>
          <button type="button" onClick={() => void apply()} disabled={!crop || saving}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#D4A017] px-4 text-sm font-bold text-black hover:bg-[#E2B22D] disabled:opacity-50">
            {saving ? <LoaderCircle size={17} aria-hidden="true" className="motion-safe:animate-spin" /> : <Check size={17} aria-hidden="true" />}
            {saving ? "جاري تجهيز الصورة…" : "اعتماد القص"}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
