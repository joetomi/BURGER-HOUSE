import React, { useEffect, useRef, useState } from "react";
import type { ImageStatus } from "./DecodedImage";

interface DecodedVideoProps {
  src: string;
  poster?: string;
  active: boolean;
  loop?: boolean;
  onSettled?: (src: string, status: Exclude<ImageStatus, "loading">) => void;
  onDurationChange?: (src: string, durationMs: number) => void;
  onEnded?: () => void;
}

export function DecodedVideo({
  src,
  poster,
  active,
  loop = false,
  onSettled,
  onDurationChange,
  onEnded,
}: DecodedVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<ImageStatus>("loading");

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let current = true;

    const reportDuration = () => {
      if (current && Number.isFinite(video.duration) && video.duration > 0) {
        onDurationChange?.(src, Math.round(video.duration * 1000));
      }
    };

    const showReady = () => {
      reportDuration();
      if (current) setStatus("ready");
    };

    const showError = () => {
      if (current) setStatus("error");
    };

    video.addEventListener("loadedmetadata", reportDuration);
    video.addEventListener("canplay", showReady);
    video.addEventListener("loadeddata", showReady);
    video.addEventListener("playing", showReady);
    video.addEventListener("error", showError);

    if (video.readyState >= 2) {
      showReady();
    }

    return () => {
      current = false;
      video.removeEventListener("loadedmetadata", reportDuration);
      video.removeEventListener("canplay", showReady);
      video.removeEventListener("loadeddata", showReady);
      video.removeEventListener("playing", showReady);
      video.removeEventListener("error", showError);
    };
  }, [src, onDurationChange]);

  useEffect(() => {
    if (status !== "loading") onSettled?.(src, status);
  }, [src, status, onSettled]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (active) {
      if (video.readyState >= 1) video.currentTime = 0;
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [active]);

  return (
    <div className="absolute inset-0" data-image-status={status}>
      {status === "loading" && <div className="image-skeleton absolute inset-0" aria-hidden="true" />}
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        muted
        playsInline
        autoPlay={active}
        loop={loop}
        preload="auto"
        disablePictureInPicture
        onEnded={onEnded}
        className="block h-full w-full object-cover transition-opacity duration-300"
        style={{ opacity: status === "loading" ? 0 : 1 }}
      />
    </div>
  );
}
