import { episodeTimestamp, type Episode } from "@/data/episodes";

export type NumberedEpisode = { n: number; title: string; minutes: number | null; ts: number };
export type HalfStats = {
  count: number;
  withGuest: number;
  avgMinutes: number | null;
  shortest: NumberedEpisode | null;
  longest: NumberedEpisode | null;
};

/** "1u 35min+", "50min 3sec" and "1u 0min" to minutes. */
export function parseMinutes(duration: string): number | null {
  const h = /(\d+)\s*u/.exec(duration);
  const m = /(\d+)\s*min/.exec(duration);
  if (!h && !m) return null;
  return Number(h?.[1] ?? 0) * 60 + Number(m?.[1] ?? 0);
}

/** Only the numbered episodes (1 to 18) of a season, in order. Specials and bonuses have no number. */
export function numberedEpisodes(all: Episode[], season: string): NumberedEpisode[] {
  return all
    .filter((e) => e.season === season)
    .flatMap((e) => {
      const n = /^#?0*(\d{1,2})$/.exec(e.number.trim())?.[1];
      return n
        ? [
            {
              n: Number(n),
              title: e.title,
              minutes: parseMinutes(e.duration),
              ts: episodeTimestamp(e),
            },
          ]
        : [];
    })
    .sort((a, b) => a.n - b.n);
}

export function halfStats(eps: NumberedEpisode[], guests: Set<number>): HalfStats {
  const timed = eps.filter((e) => e.minutes != null).sort((a, b) => a.minutes! - b.minutes!);
  return {
    count: eps.length,
    withGuest: eps.filter((e) => guests.has(e.n)).length,
    avgMinutes: timed.length
      ? Math.round(timed.reduce((s, e) => s + e.minutes!, 0) / timed.length)
      : null,
    shortest: timed[0] ?? null,
    longest: timed[timed.length - 1] ?? null,
  };
}

/** Whole days between each episode and the one before it. */
export function gaps(eps: NumberedEpisode[]): { n: number; days: number }[] {
  return eps
    .slice(1)
    .map((e, i) => ({ n: e.n, days: Math.round((e.ts - eps[i].ts) / 86_400_000) }));
}
