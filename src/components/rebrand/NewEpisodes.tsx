import { useEffect, useState } from "react";
import { Link, useLoaderData } from "@tanstack/react-router";
import { SpotifyEmbed } from "@/components/SpotifyEmbed";
import { formatDescription } from "@/lib/formatDescription";
import { buildEpisodeSlugs } from "@/lib/episodeSlug";

/** Elk seizoen is genoemd naar een golfbaan; de afleveringen naar de holes. */
const SEASON_COURSES: Record<string, string> = {
  S01: "Augusta National",
};

export function NewEpisodes() {
  // Loaded on the server (route loader) so crawlers get the full, current archive in the HTML.
  const episodes = useLoaderData({ from: "/afleveringen/" });

  const slugs = buildEpisodeSlugs(episodes);

  // Episodes arrive newest first, so the newest season is the first group.
  const seasons = new Map<string, typeof episodes>();
  for (const ep of episodes) {
    const list = seasons.get(ep.season);
    if (list) list.push(ep);
    else seasons.set(ep.season, [ep]);
  }

  const [openId, setOpenId] = useState<string | null>(episodes[0]?.spotifyId ?? null);
  useEffect(() => {
    if (!openId && episodes[0]) setOpenId(episodes[0].spotifyId);
  }, [episodes, openId]);

  return (
    <>
      <div className="px-6 lg:px-14 pt-16 pb-12 border-b border-[rgba(242,239,230,0.15)] flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div>
          <p className="font-rb-mono text-[0.7rem] tracking-[0.2em] uppercase text-[var(--rb-muted)] mb-4">
            Het archief
          </p>
          <h1 className="font-rb-serif font-light text-[clamp(2.8rem,5vw,4.5rem)] text-[var(--rb-ink)] leading-none">
            Afleveringen<em className="italic">.</em>
          </h1>
          <p className="font-rb-sans text-[0.95rem] text-[var(--rb-muted)] mt-3 whitespace-pre-line">
            Elke dinsdag een nieuwe episode.{"\n"}
            Tijdens de zomermaanden doen we het net iets rustiger aan, verwacht enkele specials maar niets wekelijks!
          </p>
        </div>
        <div className="text-right font-rb-mono text-[0.7rem] tracking-[0.12em] uppercase text-[var(--rb-muted)] leading-[2]">
          <div>Seizoen 01 / 2026</div>
          <div className="text-[var(--rb-lime)]">{episodes.length.toString().padStart(2, "0")} afleveringen</div>
        </div>
      </div>

      <div className="px-6 lg:px-14">
        {[...seasons].map(([season, seasonEpisodes]) => (
          <section key={season} aria-labelledby={`seizoen-${season}`}>
            <div className="pt-14 pb-6 border-b-2 border-[var(--rb-lime)] flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
              <h2
                id={`seizoen-${season}`}
                className="font-rb-serif font-light text-[clamp(1.8rem,3.5vw,2.8rem)] text-[var(--rb-ink)] leading-[1.1]"
              >
                Season {Number(season.replace(/\D/g, "")) || season}
                {SEASON_COURSES[season] && <em className="italic"> - {SEASON_COURSES[season]}</em>}
              </h2>
              <span className="font-rb-mono text-[0.7rem] tracking-[0.12em] uppercase text-[var(--rb-muted)]">
                {seasonEpisodes.length} {seasonEpisodes.length === 1 ? "aflevering" : "afleveringen"}
              </span>
            </div>
            {seasonEpisodes.map((ep) => {
          const isOpen = openId === ep.spotifyId;
          return (
            <div key={ep.spotifyId} className="border-b border-[rgba(242,239,230,0.15)]">
              <button
                onClick={() => setOpenId(isOpen ? null : ep.spotifyId)}
                className="w-full grid grid-cols-1 sm:grid-cols-[100px_1fr_auto] gap-3 sm:gap-6 lg:gap-10 items-start pt-8 sm:pt-10 pb-4 text-left hover:bg-[var(--rb-surface)] transition-colors -mx-2 px-2 lg:-mx-6 lg:px-6"
              >
                <div className="flex items-baseline gap-3 sm:block">
                  <p className="font-rb-mono text-[0.7rem] tracking-[0.14em] uppercase text-[var(--rb-muted)] sm:mb-1">
                    {ep.season}
                  </p>
                  <p className="font-rb-serif font-light text-[2rem] sm:text-[2.8rem] text-[var(--rb-ink-2)] leading-none">
                    {ep.number?.toLowerCase().includes("special") ? "special" : ep.number}
                  </p>
                </div>
                <div>
                  <h3 className="font-rb-serif text-[1.5rem] font-normal text-[var(--rb-ink)] leading-[1.25] mb-2">
                    {ep.title}
                  </h3>
                  <p className="font-rb-sans text-[0.9rem] text-[var(--rb-muted)] leading-[1.65] max-w-2xl mb-3 line-clamp-2">
                    {formatDescription(ep.description)}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {ep.topics.map((t) => (
                      <span
                        key={t}
                        className="font-rb-mono text-[0.7rem] tracking-[0.12em] uppercase border border-[rgba(242,239,230,0.3)] text-[var(--rb-muted)] px-2 py-0.5"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-4 sm:flex-col sm:items-end sm:gap-1">
                  <span className="font-rb-mono text-[0.7rem] tracking-[0.1em] text-[var(--rb-muted)]">{ep.date}</span>
                  <span className="font-rb-mono text-[0.7rem] tracking-[0.1em] text-[var(--rb-lime)]">{ep.duration}</span>
                  <span
                    className={`ml-auto sm:ml-0 sm:mt-3 w-10 h-10 flex items-center justify-center border transition-all ${
                      isOpen
                        ? "bg-[var(--rb-surface)] text-[var(--rb-ink)] border-[rgba(242,239,230,0.5)]"
                        : "border-[rgba(242,239,230,0.3)] text-[var(--rb-ink)]"
                    }`}
                  >
                    <span className={`transition-transform ${isOpen ? "rotate-45" : ""}`}>+</span>
                  </span>
                </div>
              </button>

              <p className="pb-8 sm:pl-[calc(100px+1.5rem)] lg:pl-[calc(100px+2.5rem)]">
                <Link
                  to="/afleveringen/$slug"
                  params={{ slug: slugs.get(ep.spotifyId)! }}
                  className="font-rb-mono text-[0.7rem] tracking-[0.14em] uppercase text-[var(--rb-ink)] no-underline border-b border-[var(--rb-lime)] pb-1 hover:text-[var(--rb-lime)]"
                >
                  Aflevering bekijken →
                </Link>
              </p>

              {isOpen && (
                <div className="pb-10 sm:pl-[calc(100px+1.5rem)] lg:pl-[calc(100px+2.5rem)]">
                  <SpotifyEmbed uri={ep.spotifyId} type="episode" />
                </div>
              )}
            </div>
          );
            })}
          </section>
        ))}
      </div>

      <div className="px-6 lg:px-14 py-8 border-t border-[rgba(242,239,230,0.15)] flex flex-wrap items-center gap-0">
        <span className="font-rb-mono text-[0.7rem] tracking-[0.16em] uppercase text-[var(--rb-muted)] mr-8">
          Ook op
        </span>
        {[
          { label: "Spotify", href: "https://open.spotify.com" },
          { label: "Apple Podcasts", href: "https://podcasts.apple.com" },
          { label: "YouTube", href: "https://youtube.com" },
        ].map((p, i) => (
          <a
            key={p.label}
            href={p.href}
            target="_blank"
            rel="noreferrer"
            className={`font-rb-mono text-[0.7rem] tracking-[0.12em] uppercase text-[var(--rb-ink)] no-underline px-6 py-2.5 border border-[rgba(242,239,230,0.15)] hover:bg-[var(--rb-surface)] hover:text-[var(--rb-ink)] transition-colors ${
              i > 0 ? "border-l-0" : ""
            }`}
          >
            {p.label}
          </a>
        ))}
      </div>
    </>
  );
}
