/**
 * Asks Spotify's public oEmbed endpoint whether an episode is a video episode.
 * Video episodes get Spotify's video player (with their 16:9 thumbnail) and use that
 * thumbnail as share image; nothing has to be filled in by hand.
 */
export type SpotifyVideo = { thumbnail: string; width: number; height: number };

const cache = new Map<string, Promise<SpotifyVideo | null>>();

const SPOTIFY_IMAGE_HOST = /(^|\.)(spotifycdn\.com|scdn\.co)$/;

export function parseOembed(json: unknown): SpotifyVideo | null {
  if (typeof json !== "object" || json === null) return null;
  const o = json as Record<string, unknown>;
  if (typeof o.iframe_url !== "string" || !/\/video(\?|$)/.test(o.iframe_url)) return null;
  if (typeof o.thumbnail_url !== "string") return null;
  try {
    const url = new URL(o.thumbnail_url);
    if (url.protocol !== "https:" || !SPOTIFY_IMAGE_HOST.test(url.hostname)) return null;
  } catch {
    return null;
  }
  return {
    thumbnail: o.thumbnail_url,
    width: Number(o.thumbnail_width) || 640,
    height: Number(o.thumbnail_height) || 360,
  };
}

/** Video info for an episode, or null for audio episodes and whenever Spotify doesn't answer in time. */
export async function getSpotifyVideo(episodeId: string, timeoutMs = 2500): Promise<SpotifyVideo | null> {
  let lookup = cache.get(episodeId);
  if (!lookup) {
    const episodeUrl = `https://open.spotify.com/episode/${encodeURIComponent(episodeId)}`;
    lookup = fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(episodeUrl)}`, {
      signal: AbortSignal.timeout(timeoutMs),
    }).then(async (res) => {
      if (!res.ok) throw new Error(`Spotify oEmbed: ${res.status}`);
      return parseOembed(await res.json());
    });
    cache.set(episodeId, lookup);
    // A failed lookup may succeed next time.
    lookup.catch(() => cache.delete(episodeId));
  }
  try {
    return await lookup;
  } catch {
    return null;
  }
}
