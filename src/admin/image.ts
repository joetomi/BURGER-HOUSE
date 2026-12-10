import type { PendingImage } from "./types";

export type ImageDirectory = "promotions" | "categories";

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

export const prepareCroppedImage = async (
  image: HTMLImageElement,
  crop: ImageCrop,
  id: string,
  directory: ImageDirectory,
): Promise<PendingImage> => {
  const [widthUnits, heightUnits] = directory === "promotions" ? [4, 5] : [5, 3];
  const units = Math.max(1, Math.floor(Math.min(crop.width / widthUnits, 1600 / Math.max(widthUnits, heightUnits))));
  const canvas = document.createElement("canvas");
  canvas.width = widthUnits * units;
  canvas.height = heightUnits * units;

  const context = canvas.getContext("2d");
  if (!context) throw new Error("تعذّر تجهيز الصورة.");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);

  const optimized = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("تعذّر ضغط الصورة."));
    }, "image/webp", 0.84);
  });
  if (optimized.size > 1_800_000) throw new Error("حجم الصورة بعد القص أكبر من حد الرفع.");

  const dataUrl = await readAsDataUrl(optimized);
  const safeId = id.toLowerCase().replace(/[^a-z0-9._-]/g, "-").slice(0, 50) || "image";
  const extension = optimized.type === "image/webp" ? "webp" : "png";
  const filename = `${safeId}-${Date.now()}.${extension}`;
  return {
    path: `public/${directory}/${filename}`,
    publicPath: `/${directory}/${filename}`,
    contentBase64: dataUrl.split(",")[1],
    previewUrl: dataUrl,
  };
};
