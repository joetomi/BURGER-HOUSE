import React, { useEffect, useRef, useState } from "react";

export type ImageStatus = "loading" | "ready" | "error";

interface DecodedImageProps {
  src: string;
  alt: string;
  fit?: "contain" | "cover";
  loading?: "lazy" | "eager";
  onSettled?: (src: string, status: Exclude<ImageStatus, "loading">) => void;
}

export function DecodedImage({ src, alt, fit = "contain", loading = "eager", onSettled }: DecodedImageProps) {
  const imageRef = useRef<HTMLImageElement>(null);
  const [status, setStatus] = useState<ImageStatus>("loading");

  useEffect(() => {
    const image = imageRef.current!;
    let current = true;

    const showError = () => {
      if (current) setStatus("error");
    };
    const showImage = async () => {
      try {
        await image.decode();
        if (current) setStatus("ready");
      } catch {
        showError();
      }
    };

    image.addEventListener("load", showImage);
    image.addEventListener("error", showError);
    if (image.complete) {
      if (image.naturalWidth) void showImage();
      else showError();
    }

    return () => {
      current = false;
      image.removeEventListener("load", showImage);
      image.removeEventListener("error", showError);
    };
  }, [src]);

  useEffect(() => {
    if (status !== "loading") onSettled?.(src, status);
  }, [src, status, onSettled]);

  return (
    <div className="absolute inset-0" data-image-status={status}>
      {status === "loading" && <div className="image-skeleton absolute inset-0" aria-hidden="true" />}
      <img
        ref={imageRef}
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        className={`block h-full w-full ${fit === "cover" ? "object-cover" : "object-contain"}`}
        style={{ visibility: status === "ready" ? "visible" : "hidden" }}
      />
    </div>
  );
}
