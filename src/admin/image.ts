import type { PendingImage } from "./types";

export type ImageDirectory = "promotions" | "categories";

const MAX_IMAGE_BYTES = 1_800_000;

export interface ImageCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

const readAsDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("تعذّرت قراءة الصورة."));
    reader.readAsDataURL(blob);
  });

const encodeCanvas = (canvas: HTMLCanvasElement, mimeType: string, quality: number) =>
  new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("تعذّر ضغط الصورة."));
    }, mimeType, quality);
  });

const drawCroppedCanvas = (
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  crop: ImageCrop,
  width: number,
  height: number,
  fillBackground: boolean,
) => {
  canvas.width = width;
  canvas.height = height;
  if (fillBackground) {
    context.fillStyle = "#111111";
    context.fillRect(0, 0, width, height);
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
};

export const prepareCroppedImage = async (
  image: HTMLImageElement,
  crop: ImageCrop,
  id: string,
  directory: ImageDirectory,
): Promise<PendingImage> => {
  const [widthUnits, heightUnits] = directory === "promotions" ? [4, 5] : [5, 3];
  let units = Math.max(1, Math.floor(Math.min(crop.width / widthUnits, 1600 / Math.max(widthUnits, heightUnits))));
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("تعذّر تجهيز الصورة.");

  let mimeType: "image/webp" | "image/jpeg" = "image/webp";
  let optimized: Blob | null = null;
  const qualities = [0.84, 0.74, 0.62, 0.5];

  while (true) {
    drawCroppedCanvas(canvas, context, image, crop, widthUnits * units, heightUnits * units, mimeType === "image/jpeg");
    for (const quality of qualities) {
      optimized = await encodeCanvas(canvas, mimeType, quality);
      // Safari / iOS does not support WebP canvas encoding and silently falls back to huge lossless PNG.
      if (mimeType === "image/webp" && optimized.type !== "image/webp") {
        mimeType = "image/jpeg";
        drawCroppedCanvas(canvas, context, image, crop, widthUnits * units, heightUnits * units, true);
        optimized = await encodeCanvas(canvas, mimeType, quality);
      }
      if (optimized.size <= MAX_IMAGE_BYTES) break;
    }
    if ((optimized && optimized.size <= MAX_IMAGE_BYTES) || units === 1) break;
    units = Math.max(1, Math.floor(units * 0.75));
  }

  if (!optimized || optimized.size > MAX_IMAGE_BYTES) throw new Error("حجم الصورة بعد القص أكبر من حد الرفع.");

  const dataUrl = await readAsDataUrl(optimized);
  const safeId = id.toLowerCase().replace(/[^a-z0-9._-]/g, "-").slice(0, 50) || "image";
  const extension = optimized.type === "image/webp" ? "webp" : optimized.type === "image/jpeg" ? "jpg" : "png";
  const filename = `${safeId}-${Date.now()}.${extension}`;
  return {
    path: `public/${directory}/${filename}`,
    publicPath: `/${directory}/${filename}`,
    contentBase64: dataUrl.split(",")[1],
    previewUrl: dataUrl,
  };
};
