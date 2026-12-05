import React, { useEffect, useState } from "react";

export function SiteBackground() {
  const [pattern, setPattern] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;

    const loadPattern = async () => {
      for (const source of ["/pattern.avif", "/pattern.jpg"]) {
        if (controller.signal.aborted) return;

        try {
          const response = await fetch(source, { signal: controller.signal });
          if (!response.ok) continue;
          const blob = await response.blob();
          if (controller.signal.aborted) return;

          objectUrl = URL.createObjectURL(blob);
          const image = new Image();
          image.src = objectUrl;
          await image.decode();
          if (!controller.signal.aborted) setPattern(objectUrl);
          return;
        } catch {
          if (objectUrl) URL.revokeObjectURL(objectUrl);
          objectUrl = undefined;
        }
      }
    };

    void loadPattern();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);

  if (!pattern) return null;

  return (
    <div
      className="site-pattern"
      aria-hidden="true"
      style={{ backgroundImage: `linear-gradient(#0f0f0f59, #0f0f0f59), url("${pattern}")` }}
    />
  );
}
