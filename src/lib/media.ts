export const isVideoSrc = (src: string | undefined | null): boolean =>
  Boolean(src && /\.(?:mp4|webm)(?:$|[?#])/i.test(src));
