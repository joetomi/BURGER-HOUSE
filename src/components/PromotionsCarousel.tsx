"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ExternalLink } from "lucide-react";
import promotionsContent from "@/data/promotions.json";
import { useLanguage } from "@/context/LanguageContext";
import { DecodedImage, type ImageStatus } from "./DecodedImage";
import { DecodedVideo } from "./DecodedVideo";
import { isVideoSrc } from "@/lib/media";

interface Promotion {
  id: string;
  image: string;
  poster?: string;
  titleAr: string;
  titleEn: string;
  captionAr: string;
  captionEn: string;
  postUrl?: string;
  postUrlVisible?: boolean;
  enabled?: boolean;
}

const PROMOTIONS = (promotionsContent.items as Promotion[]).filter((promotion) => promotion.enabled !== false);
const STORY_DURATION = 6500;
const SLIDE_TRANSITION_DURATION = 0.55;

export const PromotionsCarousel: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [requestedIndex, setRequestedIndex] = useState(0);
  const [imageStates, setImageStates] = useState<Record<string, ImageStatus | undefined>>(() =>
    PROMOTIONS.length ? { [PROMOTIONS[0].image]: "loading" } : {},
  );
  const [videoDurations, setVideoDurations] = useState<Record<string, number | undefined>>({});
  const shouldReduceMotion = useReducedMotion();
  const { language } = useLanguage();
  const activePromotion = PROMOTIONS[activeIndex];
  const requestedPromotion = PROMOTIONS[requestedIndex];
  const activeStatus = activePromotion && imageStates[activePromotion.image];
  const requestedStatus = requestedPromotion && imageStates[requestedPromotion.image];
  const activeImageSettled = activeStatus === "ready" || activeStatus === "error";
  const activeIsVideo = Boolean(activePromotion && isVideoSrc(activePromotion.image));
  const activeDuration = activeIsVideo
    ? (videoDurations[activePromotion.image] ?? 27500)
    : STORY_DURATION;

  const loadImage = useCallback((src: string) => {
    setImageStates((states) => states[src] ? states : { ...states, [src]: "loading" });
  }, []);

  const settleImage = useCallback((src: string, status: Exclude<ImageStatus, "loading">) => {
    setImageStates((states) => ({ ...states, [src]: status }));
  }, []);

  const recordVideoDuration = useCallback((src: string, durationMs: number) => {
    setVideoDurations((durations) => durations[src] === durationMs ? durations : { ...durations, [src]: durationMs });
  }, []);

  useEffect(() => {
    if (!requestedPromotion) return;
    if (requestedStatus === "ready" || requestedStatus === "error") {
      setActiveIndex(requestedIndex);
    } else {
      loadImage(requestedPromotion.image);
    }
  }, [loadImage, requestedIndex, requestedPromotion, requestedStatus]);

  useEffect(() => {
    if (!activeImageSettled || activeIndex !== requestedIndex || PROMOTIONS.length < 2) return;
    const nextIndex = (activeIndex + 1) % PROMOTIONS.length;
    loadImage(PROMOTIONS[nextIndex].image);

    if (shouldReduceMotion || (activeIsVideo && activeStatus !== "error")) return;
    const timeout = window.setTimeout(() => setRequestedIndex(nextIndex), STORY_DURATION);
    return () => window.clearTimeout(timeout);
  }, [activeImageSettled, activeIndex, activeIsVideo, activeStatus, loadImage, requestedIndex, shouldReduceMotion]);

  if (!activePromotion) return null;

  const showAdjacent = (direction: -1 | 1) => {
    const index = (activeIndex + direction + PROMOTIONS.length) % PROMOTIONS.length;
    loadImage(PROMOTIONS[index].image);
    setRequestedIndex(index);
    setActiveIndex(index);
  };

  const activeTitle = language === "ar" ? activePromotion.titleAr : activePromotion.titleEn || activePromotion.titleAr;
  const activeCaption = language === "ar" ? activePromotion.captionAr : activePromotion.captionEn || activePromotion.captionAr;
  const postUrl = activePromotion.postUrl?.trim() || "";
  const showPostButton = activePromotion.postUrlVisible !== false && Boolean(postUrl);
  const isArabic = language === "ar";

  return (
    <section dir="rtl" lang={language} className="px-4 py-5 sm:px-6 sm:py-7" aria-label={isArabic ? "آخر عروضنا" : "Latest promotions"}>
      <div className="mx-auto mb-6 flex flex-col items-center text-center sm:mb-8">
        <h2 className="font-poppins text-2xl font-bold tracking-[0.16em] text-white uppercase sm:text-3xl">
          WHAT&apos;S NEW
        </h2>
        <div className="mt-4 h-px w-12 bg-[#D4A017]/70" />
      </div>

      <div className="mx-auto w-full max-w-[400px]">
        <div className="relative aspect-[9/16] overflow-hidden rounded-[28px] border border-white/10 bg-[#111111] shadow-[0_24px_70px_rgba(0,0,0,0.38)]">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 z-40 flex gap-1.5 p-4"
            dir="ltr"
            aria-hidden="true"
          >
            {PROMOTIONS.map((promotion, index) => (
              <div key={promotion.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25 shadow-sm">
                <motion.div
                  key={`${activeIndex}-${activeImageSettled}-${promotion.id}`}
                  className="h-full w-full origin-left rounded-full bg-white"
                  initial={{ scaleX: index < activeIndex ? 1 : 0 }}
                  animate={{ scaleX: index < activeIndex || (index === activeIndex && activeImageSettled) ? 1 : 0 }}
                  transition={
                    index === activeIndex && activeImageSettled && !shouldReduceMotion
                      ? { duration: activeDuration / 1000, ease: "linear" }
                      : { duration: 0 }
                  }
                />
              </div>
            ))}
          </div>

          {Object.keys(imageStates).map((src) => {
            const isActive = src === activePromotion.image;
            const slide = PROMOTIONS.find((promotion) => promotion.image === src);
            const isVideo = isVideoSrc(src);
            return (
              <motion.div
                key={src}
                aria-hidden={!isActive}
                initial={false}
                animate={{ opacity: isActive ? 1 : 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : SLIDE_TRANSITION_DURATION, ease: "easeOut" }}
                style={{ zIndex: isActive ? 1 : 0 }}
                className="pointer-events-none absolute inset-0"
              >
                {isVideo ? (
                  <DecodedVideo
                    src={src}
                    poster={slide?.poster}
                    active={isActive}
                    loop={PROMOTIONS.length === 1 || Boolean(shouldReduceMotion)}
                    onSettled={settleImage}
                    onDurationChange={recordVideoDuration}
                    onEnded={() => {
                      if (PROMOTIONS.length > 1 && !shouldReduceMotion && isActive) {
                        setRequestedIndex((activeIndex + 1) % PROMOTIONS.length);
                      }
                    }}
                  />
                ) : (
                  <DecodedImage
                    src={src}
                    alt={isActive ? activeTitle : ""}
                    fit="cover"
                    onSettled={settleImage}
                  />
                )}
              </motion.div>
            );
          })}

          <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black via-black/25 to-black/10" />

          {PROMOTIONS.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => showAdjacent(-1)}
                aria-label={isArabic ? "المنشور السابق" : "Previous post"}
                className="absolute inset-y-0 left-0 z-20 w-1/2 touch-manipulation cursor-pointer bg-transparent"
              />
              <button
                type="button"
                onClick={() => showAdjacent(1)}
                aria-label={isArabic ? "المنشور التالي" : "Next post"}
                className="absolute inset-y-0 right-0 z-20 w-1/2 touch-manipulation cursor-pointer bg-transparent"
              />
            </>
          )}

          {activeImageSettled && (
            <motion.div
              key={activePromotion.id}
              initial={{ opacity: shouldReduceMotion ? 1 : 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: shouldReduceMotion ? 0 : SLIDE_TRANSITION_DURATION, ease: "easeOut" }}
              className={`pointer-events-none absolute inset-x-0 bottom-0 z-30 p-6 text-white ${isArabic ? "text-right" : "text-left"}`}
              dir={isArabic ? "rtl" : "ltr"}
            >
              <span className={`mb-3 inline-flex rounded-full border border-white/15 bg-black/35 px-3 py-1.5 text-[10px] font-semibold text-white/80 backdrop-blur-md ${isArabic ? "font-cairo" : "font-poppins"}`}>
                {isArabic ? "منشوراتنا المميزة" : "Featured Posts"}
              </span>
              <h2 className={`${isArabic ? "font-cairo" : "font-poppins"} text-3xl font-bold`}>{activeTitle}</h2>
              <p className={`mt-2 ${isArabic ? "font-cairo" : "font-poppins"} text-sm text-white/75`}>{activeCaption}</p>
              {showPostButton && (
                <a
                  href={postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`pointer-events-auto mt-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:border-[#D4A017]/60 hover:bg-[#D4A017]/15 ${isArabic ? "font-cairo" : "font-poppins"}`}
                >
                  {isArabic ? "عرض المنشور" : "View Post"}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </motion.div>
          )}
        </div>
      </div>
    </section>
  );
};
