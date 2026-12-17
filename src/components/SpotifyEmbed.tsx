import { useEffect, useRef, useState } from "react";
import { getSpotifyVideo } from "@/lib/spotifyVideo";

type Props = {
  /** Spotify URI like episode/xxxx or show/xxxx */
  uri: string;
  type?: "episode" | "show";
  height?: number;
  title?: string;
};

export function SpotifyEmbed({ uri, type = "episode", height = 232, title = "Spotify player" }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  /** null until we know which player to show */
  const [kind, setKind] = useState<"audio" | "video" | null>(type === "episode" ? null : "audio");

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setShouldLoad(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!shouldLoad) return;
    if (type !== "episode") {
      setKind("audio");
      return;
    }
    let cancelled = false;
    setKind(null);
    getSpotifyVideo(uri).then((video) => {
      if (!cancelled) setKind(video ? "video" : "audio");
    });
    return () => {
      cancelled = true;
    };
  }, [shouldLoad, type, uri]);

  const isVideo = kind === "video";
  const src = `https://open.spotify.com/embed/${type}/${uri}${isVideo ? "/video" : ""}?utm_source=generator&theme=0`;

  return (
    <div
      ref={containerRef}
      className="rounded-xl overflow-hidden border border-charcoal/10 bg-[var(--rb-surface)] shadow-sm"
      style={isVideo ? { aspectRatio: "16 / 9" } : { minHeight: height }}
    >
      {shouldLoad && kind ? (
        <iframe
          title={title}
          src={src}
          width="100%"
          height={isVideo ? "100%" : height}
          frameBorder="0"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          loading="lazy"
          style={{ display: "block", height: isVideo ? "100%" : height }}
        />
      ) : null}
    </div>
  );
}
