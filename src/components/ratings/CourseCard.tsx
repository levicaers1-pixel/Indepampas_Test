import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Play, ExternalLink, Flame } from "lucide-react";
import {
  CRITERIA,
  HOSTS,
  HOST_PERSONAS,
  type HostName,
  type Persona,
} from "@/data/personas";
import { personalScore } from "@/lib/personalScore";
import { useDialog } from "@/lib/useDialog";
import type { CourseWithRatings } from "@/data/courses-db";
import { PhotoCarousel } from "@/components/ratings/PhotoCarousel";
import { CommunityVote } from "@/components/ratings/CommunityVote";
import { DogChip, DogQuickModal } from "@/components/ratings/DogQuickVote";
import { DogVote } from "@/components/ratings/DogVote";
import { useCourseVotes } from "@/lib/useCourseVotes";
import { weightedCommunityScore } from "@/lib/communityVotes";
import { PampasScoreBadge } from "./PampasScoreBadge";


const COMMUNITY_COLOR = "#B895F2";

function HostDot({
  host,
  rated,
  score,
}: {
  host: HostName;
  rated: boolean;
  score?: number;
}) {
  const p = HOST_PERSONAS[host];
  return (
    <div
      className="inline-flex items-center gap-1.5 px-2 py-1 text-[0.7rem] font-rb-sans border"
      style={{
        background: rated ? `${p.color}14` : "transparent",
        color: rated ? p.color : "#8FA297",
        borderColor: rated ? `${p.color}55` : "rgba(242,239,230,0.15)",
      }}
    >
      <span
        className="inline-block w-2 h-2 rounded-full"
        style={{
          background: rated ? p.color : "transparent",
          border: rated ? "none" : "1.5px solid #8FA297",
        }}
      />
      {host}
      {rated && score != null && (
        <span className="font-rb-mono text-[0.7rem]">{score.toFixed(0)}</span>
      )}
    </div>
  );
}

function CommunityDot({
  avg,
  count,
}: {
  avg: number | null;
  count: number;
}) {
  const rated = count > 0 && avg != null;
  return (
    <div
      className="inline-flex items-center gap-1.5 px-2 py-1 text-[0.7rem] font-rb-sans border"
      style={{
        background: rated ? `${COMMUNITY_COLOR}14` : "transparent",
        color: rated ? COMMUNITY_COLOR : "#8FA297",
        borderColor: rated ? `${COMMUNITY_COLOR}55` : "rgba(242,239,230,0.15)",
      }}
    >
      <span
        className="inline-block w-2 h-2 rounded-full"
        style={{
          background: rated ? COMMUNITY_COLOR : "transparent",
          border: rated ? "none" : "1.5px solid #8FA297",
        }}
      />
      <span>Community</span>
      {rated && (
        <span className="font-rb-mono text-[0.7rem]">
          {avg.toFixed(0)} ({count} {count === 1 ? "stem" : "stemmen"})
        </span>
      )}
    </div>
  );
}

function QuickVoteModal({
  courseName,
  initial,
  saving,
  error,
  onClose,
  onSubmit,
}: {
  courseName: string;
  initial: number | null;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (score: number) => void;
}) {
  const [value, setValue] = useState(initial ?? 75);
  const dialogRef = useDialog<HTMLDivElement>(onClose);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-md bg-[var(--rb-surface)] border border-[rgba(242,239,230,0.2)] p-6"
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Stem op ${courseName}`}
      >
        <p className="font-rb-mono text-[0.7rem] tracking-[0.22em] uppercase text-[var(--rb-muted)]">
          Stem nu
        </p>
        <h3 className="font-rb-serif text-2xl text-[var(--rb-ink)] mt-1">{courseName}</h3>
        <p className="font-rb-sans text-sm text-[var(--rb-ink-2)] mt-3">
          Geef deze baan een score van 0 tot 100
        </p>
        <div className="mt-3 flex items-center gap-4">
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={value}
            aria-label="Score (0-100)"
            onChange={(e) => setValue(Number(e.target.value))}
            className="flex-1 accent-[var(--rb-lime)]"
          />
          <input
            type="number"
            min={0}
            max={100}
            step={1}
            value={value}
            aria-label="Score getal (0-100)"
            onChange={(e) =>
              setValue(Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))))
            }
            className="w-20 border border-[rgba(242,239,230,0.25)] bg-[var(--rb-surface)] px-2 py-1 font-rb-mono text-sm text-[var(--rb-ink)]"
          />
        </div>
        {error && <p className="font-rb-sans text-sm text-[var(--rb-danger)] mt-3">{error}</p>}
        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => onSubmit(value)}
            disabled={saving}
            className="font-rb-mono text-[0.7rem] tracking-[0.18em] uppercase bg-[var(--rb-lime)] text-[var(--rb-ground)] px-5 py-2.5 disabled:opacity-60"
          >
            {saving ? "Bezig…" : initial == null ? "Stem" : "Stem bijwerken"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="font-rb-mono text-[0.7rem] tracking-[0.18em] uppercase text-[var(--rb-muted)] hover:text-[var(--rb-ink)]"
          >
            Annuleer
          </button>
        </div>
      </div>
    </div>
  );
}

function CriteriaBars({
  ratings,
}: {
  ratings: CourseWithRatings["ratings"];
}) {
  return (
    <div className="space-y-2.5">
      {CRITERIA.map(({ key, label, weight }) => {
        const vals = ratings.map((r) => r[key]);
        const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
        const pct = (avg / 10) * 100;
        const col = avg >= 8 ? "#B6F04A" : avg >= 7 ? "#6FD6A8" : avg >= 5.5 ? "#E0A23A" : "#FF7A6B";
        return (
          <div key={key} className="grid grid-cols-[90px_1fr_56px] md:grid-cols-[140px_1fr_60px] items-center gap-2 md:gap-3">
            <span className="font-rb-sans text-[0.72rem] md:text-[0.78rem] text-[var(--rb-ink-2)] truncate">{label}</span>
            <div className="h-[6px] bg-[var(--rb-surface)] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${pct}%`, background: col }}
              />
            </div>
            <span className="font-rb-mono text-[0.7rem] md:text-[0.7rem] text-[var(--rb-muted)] text-right whitespace-nowrap">
              {avg.toFixed(1)} <span className="text-[var(--rb-dim)]">· {Math.round(weight * 100)}%</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function CourseCard({
  course,
  activePersona,
  autoOpen,
  detailSlug,
  variant = "list",
}: {
  course: CourseWithRatings;
  activePersona: Persona | null;
  autoOpen?: boolean;
  detailSlug?: string;
  /** "page": on the course's own page (hero above shows name and score), so only the details render, always open. */
  variant?: "list" | "page";
}) {
  const isPage = variant === "page";
  // On a course page the sections sit directly under the hero h1, so they are h2s; in lists they stay h4s.
  const SubTag: "h2" | "h4" = isPage ? "h2" : "h4";
  const [open, setOpen] = useState(!!autoOpen || variant === "page");
  useEffect(() => {
    if (autoOpen) setOpen(true);
  }, [autoOpen]);
  // On a course's own page (autoOpen) the name is the page's h1; in lists it stays an h3.
  const TitleTag: "h1" | "h3" = autoOpen && !isPage ? "h1" : "h3";

  const { summary: communitySummary, myVote, vote } = useCourseVotes(course.id);
  const [voteOpen, setVoteOpen] = useState(false);
  const [voteSaving, setVoteSaving] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [dogOpen, setDogOpen] = useState(false);

  async function submitQuickVote(score: number) {
    setVoteSaving(true);
    setVoteError(null);
    try {
      await vote(score);
      setVoteOpen(false);
    } catch (e) {
      setVoteError(e instanceof Error ? e.message : "Stemmen mislukt");
    } finally {
      setVoteSaving(false);
    }
  }

  const hostScores = course.ratings.map((r) => Number(r.host_score));
  const combinedScore =
    weightedCommunityScore(hostScores, communitySummary) ?? course.pampasScore;


  const ratedHosts = new Set(course.ratings.map((r) => r.host));
  const personal = useMemo(
    () => (activePersona ? personalScore(course.ratings, activePersona.affinities) : null),
    [course.ratings, activePersona],
  );

  const scores = course.ratings.map((r) => r.host_score);
  const spread = scores.length >= 2 ? Math.max(...scores) - Math.min(...scores) : 0;
  const disagree = spread > 15;

  const onlyOneRated = course.ratings.length === 1;
  const reviewSnippet = course.ratings.find((r) => r.review)?.review ?? "";



  const chips = (
    <div className="flex items-center gap-1.5 mt-3 flex-wrap">
      {HOSTS.map((h) => {
        const r = course.ratings.find((x) => x.host === h);
        return <HostDot key={h} host={h} rated={ratedHosts.has(h)} score={r?.host_score} />;
      })}
      <CommunityDot
        avg={communitySummary && communitySummary.vote_count > 0
          ? communitySummary.score_total / communitySummary.vote_count
          : null}
        count={communitySummary?.vote_count ?? 0}
      />
      <DogChip courseId={course.id} onOpen={() => setDogOpen(true)} />
      <span
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          setVoteError(null);
          setVoteOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            setVoteError(null);
            setVoteOpen(true);
          }
        }}
        className="inline-flex items-center gap-1 px-2 py-1 font-rb-mono text-[0.7rem] tracking-[0.14em] uppercase cursor-pointer border"
        style={{
          color: COMMUNITY_COLOR,
          borderColor: `${COMMUNITY_COLOR}55`,
          background: `${COMMUNITY_COLOR}0D`,
        }}
      >
        {myVote == null ? "Stem nu" : `Jouw stem: ${myVote}`}
      </span>
      {course.episode_url && (
        <a
          href={course.episode_url}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 font-rb-mono text-[0.7rem] tracking-[0.14em] uppercase text-[var(--rb-lime)] hover:text-[var(--rb-ink)] ml-1"
        >
          <Play size={10} /> Episode
        </a>
      )}
    </div>
  );

  return (
    <div className="rb-row bg-[var(--rb-surface)] border border-[rgba(242,239,230,0.15)] hover:border-[rgba(242,239,230,0.35)] transition-colors">
      {/* COLLAPSED HEADER (not on a course's own page: the hero shows it there) */}
      {!isPage && (
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full text-left p-4 md:p-6 grid grid-cols-[minmax(0,1fr)_auto] gap-3 md:gap-6 items-start md:items-center"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-2">
            {course.region && (
              <span className="font-rb-mono text-[0.7rem] tracking-[0.2em] uppercase text-[var(--rb-muted)]">
                {course.region}
                {course.country !== "België" ? ` · ${course.country}` : ""}
              </span>
            )}
            {course.type && (
              <span className="font-rb-mono text-[0.7rem] tracking-[0.2em] uppercase px-2 py-0.5 bg-[var(--rb-surface)] text-[var(--rb-ink)]">
                {course.type}
              </span>
            )}
            {course.fee_category && (
              <span className="font-rb-mono text-[0.7rem] text-[var(--rb-amber)]">{course.fee_category}</span>
            )}
            {disagree && (
              <span className="inline-flex items-center gap-1 font-rb-mono text-[0.7rem] tracking-[0.15em] uppercase text-[var(--rb-danger)] bg-[rgba(255,122,107,0.15)] px-2 py-0.5">
                <Flame size={10} /> Verdeeld oordeel
              </span>
            )}
            {onlyOneRated && (
              <span className="font-rb-mono text-[0.7rem] tracking-[0.15em] uppercase text-[var(--rb-muted)] bg-[var(--rb-surface)] px-2 py-0.5">
                Enkel door {course.ratings[0].host}
              </span>
            )}
          </div>
          <TitleTag className="font-rb-serif text-[1.4rem] md:text-[1.75rem] text-[var(--rb-ink)] !normal-case !font-extrabold !tracking-normal !leading-[1.1]">
            {course.name}
          </TitleTag>
          {chips}
          {reviewSnippet && (
            <p className="font-rb-sans text-[0.8rem] md:text-[0.85rem] text-[var(--rb-muted)] mt-3 line-clamp-3 md:line-clamp-2 max-w-2xl italic">
              "{reviewSnippet}"
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 md:gap-4 shrink-0">
          <div className="flex flex-col items-end gap-1.5">
            <div className="md:hidden">
              <PampasScoreBadge score={combinedScore} small />
            </div>
            <div className="hidden md:block">
              <PampasScoreBadge score={combinedScore} />
            </div>
            {activePersona && personal != null && (
              <div
                className="font-rb-mono text-[0.7rem] md:text-[0.7rem] tracking-[0.1em] uppercase px-1.5 md:px-2 py-0.5 whitespace-nowrap"
                style={{
                  color: activePersona.color,
                  background: `${activePersona.color}18`,
                }}
                title={`Berekend op basis van wat ${activePersona.name} het meest waardeert`}
              >
                {activePersona.icon} jouw: {personal}
              </div>
            )}
          </div>
          <ChevronDown
            size={20}
            className="text-[var(--rb-muted)] transition-transform"
            style={{ transform: open ? "rotate(180deg)" : "rotate(0)" }}
          />
        </div>
      </button>
      )}

      {/* EXPANDED */}
      {open && (
        <div className={`${isPage ? "" : "border-t border-[rgba(242,239,230,0.15)] "}p-4 md:p-6 space-y-6 md:space-y-8 bg-[var(--rb-ground)]`}>
          {isPage && chips}
          {/* PHOTOS */}
          {course.photos.length > 0 && (
            <div>
              <SubTag className="font-rb-mono text-[0.7rem] tracking-[0.2em] uppercase text-[var(--rb-ink)] mb-3">
                Foto's
              </SubTag>
              <PhotoCarousel photos={course.photos} alt={course.name} />
            </div>
          )}

          {/* PER HOST */}
          <div>
            <SubTag className="font-rb-mono text-[0.7rem] tracking-[0.2em] uppercase text-[var(--rb-ink)] mb-4">
              Per host
            </SubTag>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {HOSTS.map((h) => {
                const r = course.ratings.find((x) => x.host === h);
                const p = HOST_PERSONAS[h];
                if (!r) {
                  return (
                    <div
                      key={h}
                      className="p-4 border border-dashed border-[rgba(242,239,230,0.2)] bg-white/[0.03]"
                    >
                      <div className="font-rb-mono text-[0.7rem] uppercase tracking-[0.15em] text-[var(--rb-dim)]">
                        {p.icon} {h}
                      </div>
                      <div className="font-rb-sans text-[0.78rem] text-[var(--rb-dim)] mt-1.5">
                        Nog niet gespeeld
                      </div>
                    </div>
                  );
                }
                return (
                  <div
                    key={h}
                    className="p-4 bg-[var(--rb-surface)] flex flex-col"
                    style={{ border: `1px solid ${p.color}44` }}
                  >
                    <div className="flex items-baseline justify-between mb-3">
                      <span
                        className="font-rb-mono text-[0.7rem] uppercase tracking-[0.15em]"
                        style={{ color: p.color }}
                      >
                        {p.icon} {h}
                      </span>
                      <span
                        className="font-rb-serif text-[1.8rem] leading-none"
                        style={{ color: p.color }}
                      >
                        {r.host_score.toFixed(0)}
                        <span className="text-[0.75rem] text-[var(--rb-muted)] ml-0.5">/100</span>
                      </span>
                    </div>

                    {r.review && (
                      <p className="font-rb-sans text-[0.82rem] text-[var(--rb-ink-2)] leading-[1.6] italic mb-3 flex-1">
                        “{r.review}”
                      </p>
                    )}

                    <div className="mt-auto space-y-2 pt-3 border-t border-[rgba(242,239,230,0.1)]">
                      {r.one_word && (
                        <div className="flex flex-col gap-0.5">
                          <span className="font-rb-mono text-[0.7rem] uppercase tracking-[0.12em] text-[var(--rb-dim)]">In één woord</span>
                          <span className="font-rb-sans text-[0.8rem] text-[var(--rb-ink)] break-words">{r.one_word}</span>
                        </div>
                      )}
                      {r.hole_of_day && (
                        <div className="flex flex-col gap-0.5">
                          <span className="font-rb-mono text-[0.7rem] uppercase tracking-[0.12em] text-[var(--rb-dim)]">Hole van de dag</span>
                          <span className="font-rb-sans text-[0.8rem] text-[var(--rb-ink)] break-words">{r.hole_of_day}</span>
                        </div>
                      )}
                      {r.would_return && (
                        <div className="flex flex-col gap-0.5">
                          <span className="font-rb-mono text-[0.7rem] uppercase tracking-[0.12em] text-[var(--rb-dim)]">Terugkomen?</span>
                          <span className="font-rb-sans text-[0.8rem] text-[var(--rb-ink)] break-words">{r.would_return}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* CRITERIA AVG */}
          <div>
            <SubTag className="font-rb-mono text-[0.7rem] tracking-[0.2em] uppercase text-[var(--rb-ink)] mb-4">
              Gemiddelde per criterium
            </SubTag>
            <CriteriaBars ratings={course.ratings} />
          </div>

          {/* COMMUNITY VOTE */}
          <CommunityVote course={course} />

          {/* DOG FRIENDLY */}
          <DogVote course={course} />



          {/* DETAILS */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-rb-mono text-[0.7rem] uppercase tracking-[0.12em] text-[var(--rb-muted)]">
            {course.greenfee != null && (
              <span>
                Greenfee · <span className="text-[var(--rb-ink)]">€{course.greenfee}</span>
              </span>
            )}
            <span>
              Holes · <span className="text-[var(--rb-ink)]">{course.holes}</span>
            </span>
            {course.website && (
              <a
                href={course.website}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-6 items-center gap-1 text-[var(--rb-lime)] hover:text-[var(--rb-ink)]"
              >
                Website <ExternalLink size={10} />
              </a>
            )}
            {detailSlug && (
              <Link
                to="/courses/$slug"
                params={{ slug: detailSlug }}
                className="inline-flex items-center gap-1 text-[var(--rb-lime)] hover:text-[var(--rb-ink)] ml-auto"
              >
                Volledige pagina →
              </Link>
            )}
          </div>
        </div>
      )}
      {voteOpen && (
        <QuickVoteModal
          courseName={course.name}
          initial={myVote}
          saving={voteSaving}
          error={voteError}
          onClose={() => setVoteOpen(false)}
          onSubmit={submitQuickVote}
        />
      )}
      {dogOpen && <DogQuickModal course={course} onClose={() => setDogOpen(false)} />}
    </div>
  );
}
