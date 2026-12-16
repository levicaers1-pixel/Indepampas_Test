import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import { fetchEpisodes } from "@/data/episodes-db";
import type { Episode } from "@/data/episodes";
import { HOSTS, HOST_PERSONAS, type HostName } from "@/data/personas";
import {
  BLOCKS,
  DECISIONS,
  EPISODES_WITH_GUEST,
  QUESTIONS,
  REVIEW_SEASON,
  REVIEW_TITLE,
  STATEMENTS,
  type BlockKey,
  type Question,
} from "@/data/season-review";
import { gaps, halfStats, numberedEpisodes, type HalfStats } from "@/lib/seasonStats";
import { Card, Section, Table } from "@/components/admin/StatsTab";

type Review = Tables<"season_reviews">;
type Decision = Tables<"season_decisions">;
type Status = { host: string; submitted: boolean; mine: boolean };
type Answers = {
  text: Record<string, string>;
  episode: Record<string, string>;
  score: Record<string, number>;
};
type SaveState = "idle" | "saving" | "saved" | "error";
type Step = "fill" | "numbers" | "together" | "decisions";

const STEPS: { key: Step; label: string }[] = [
  { key: "fill", label: "1. Invullen" },
  { key: "numbers", label: "2. Cijfers" },
  { key: "together", label: "3. Samen" },
  { key: "decisions", label: "4. Beslissingen" },
];

const AUTOSAVE_MS = 900;
const FIELD =
  "w-full bg-[#0F0F0E] border border-[#2A2A26] px-3 py-2 text-sm text-[#E8E4D8] focus:border-[#BA7517] outline-none";
const PRIMARY =
  "bg-[#BA7517] text-[#0F0F0E] px-5 py-2.5 text-xs tracking-[0.15em] uppercase font-medium hover:bg-[#A56714] disabled:opacity-50";
const SECONDARY =
  "border border-[#2A2A26] text-[#E8E4D8] px-5 py-2.5 text-xs tracking-[0.15em] uppercase hover:border-[#BA7517] disabled:opacity-40 disabled:hover:border-[#2A2A26]";

function readAnswers(raw: Json | undefined): Answers {
  const a = (raw ?? {}) as Partial<Answers>;
  return { text: a.text ?? {}, episode: a.episode ?? {}, score: a.score ?? {} };
}

function missingCount(a: Answers): number {
  const questions = QUESTIONS.filter((q) =>
    q.pickEpisode ? !a.episode[q.key] : !a.text[q.key]?.trim(),
  );
  const scores = STATEMENTS.filter((s) => !a.score[s.key]);
  return questions.length + scores.length;
}

export function SeasonReviewTab() {
  const [step, setStep] = useState<Step>("fill");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [episodes, setEpisodes] = useState<Episode[]>([]);

  const load = useCallback(async () => {
    const st = await supabase.rpc("season_review_status", { _season: REVIEW_SEASON });
    if (st.error) {
      setLoadError(st.error.message);
      setLoading(false);
      return;
    }
    // Row level security returns only your own review until all three hosts have submitted.
    const rv = await supabase.from("season_reviews").select("*").eq("season", REVIEW_SEASON);
    if (rv.error) {
      setLoadError(rv.error.message);
      setLoading(false);
      return;
    }
    setLoadError(null);
    setStatus(st.data ?? []);
    setReviews(rv.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    fetchEpisodes().then(setEpisodes);
    // Coming back to the tab shows whether the others have submitted in the meantime.
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  const unlocked = status.filter((s) => s.submitted).length === HOSTS.length;
  const myHost = status.find((s) => s.mine)?.host;
  const mine = reviews.find((r) => r.host === myHost) ?? null;

  if (loading) return <p className="text-sm text-[#8A8270]">Laden…</p>;
  if (loadError) {
    return (
      <div className="max-w-xl border border-[#2A2A26] bg-[#1A1A18] p-5 text-sm">
        <p>De terugblik kan niet geladen worden.</p>
        <p className="mt-2 text-[#8A8270]">
          Is de databankmigratie voor de terugblik al uitgevoerd in Lovable? Melding: {loadError}
        </p>
        <button onClick={load} className={`${SECONDARY} mt-4`}>
          Opnieuw proberen
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl">
      <h2 className="text-lg font-medium">{REVIEW_TITLE}</h2>
      <p className="mt-1 text-sm text-[#8A8270]">
        Vul eerst apart in. Elkaars antwoorden zie je pas als jullie alle drie ingediend hebben.
      </p>

      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Wie heeft ingediend">
        {HOSTS.map((h) => {
          const s = status.find((x) => x.host === h);
          return (
            <li
              key={h}
              className="flex items-center gap-2 border border-[#2A2A26] bg-[#1A1A18] px-3 py-2 text-xs"
            >
              <Dot host={h} />
              <span>{h}</span>
              <span className={s?.submitted ? "text-[#8FBF4A]" : "text-[#8A8270]"}>
                {s?.submitted ? "Ingediend" : s ? "Bezig" : "Nog niet begonnen"}
              </span>
            </li>
          );
        })}
      </ul>

      <div
        className="mt-6 flex flex-wrap gap-2"
        role="group"
        aria-label="Onderdelen van de terugblik"
      >
        {STEPS.map((s) => (
          <button
            key={s.key}
            onClick={() => {
              setStep(s.key);
              load();
            }}
            aria-pressed={step === s.key}
            className={`border px-3 py-2.5 text-xs ${
              step === s.key
                ? "border-[#BA7517] text-[#E8E4D8]"
                : "border-[#2A2A26] text-[#8A8270] hover:text-[#E8E4D8]"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {/* Stays mounted, so text that is still being typed survives a switch to another part. */}
        <div hidden={step !== "fill"}>
          {mine ? (
            <ReviewForm
              key={mine.id}
              review={mine}
              unlocked={unlocked}
              episodes={episodes}
              onChanged={load}
            />
          ) : (
            <ChooseHost status={status} onChosen={load} />
          )}
        </div>
        {step === "numbers" && <Numbers episodes={episodes} />}
        {step === "together" && (
          <Together
            reviews={reviews}
            status={status}
            unlocked={unlocked}
            episodes={episodes}
            onRefresh={load}
          />
        )}
        {step === "decisions" && <Decisions />}
      </div>
    </div>
  );
}

function Dot({ host }: { host: HostName }) {
  return (
    <span
      aria-hidden
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
      style={{ background: HOST_PERSONAS[host].color }}
    />
  );
}

// ============ 1. FILL IN ============

function ChooseHost({ status, onChosen }: { status: Status[]; onChosen: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);

  async function choose(host: HostName) {
    setBusy(true);
    const { error } = await supabase.from("season_reviews").insert({ season: REVIEW_SEASON, host });
    if (error) toast.error(error.code === "23505" ? "Deze naam is al gekozen." : error.message);
    await onChosen();
    setBusy(false);
  }

  return (
    <div className="border border-[#2A2A26] bg-[#1A1A18] p-5">
      <h3 className="font-medium">Wie ben je?</h3>
      <p className="mt-1 text-sm text-[#8A8270]">Je keuze wordt gekoppeld aan jouw login.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {HOSTS.map((h) => {
          const taken = status.some((s) => s.host === h);
          return (
            <button
              key={h}
              disabled={busy || taken}
              onClick={() => choose(h)}
              className={SECONDARY}
            >
              {h}
              {taken && " (bezet)"}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ReviewForm({
  review,
  unlocked,
  episodes,
  onChanged,
}: {
  review: Review;
  unlocked: boolean;
  episodes: Episode[];
  onChanged: () => Promise<void>;
}) {
  const [answers, setAnswers] = useState<Answers>(() => readAnswers(review.answers));
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [busy, setBusy] = useState(false);
  const latest = useRef(answers);
  const dirty = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const submitted = review.submitted_at != null;

  /** Saves run one after the other, so an older autosave can never overwrite a newer answer. */
  const save = useCallback(
    (extra: { submitted_at?: string | null } = {}): Promise<boolean> => {
      window.clearTimeout(timer.current);
      const run = queue.current.then(async () => {
        dirty.current = false;
        setSaveState("saving");
        const { data, error } = await supabase
          .from("season_reviews")
          .update({ answers: latest.current as unknown as NonNullable<Json>, ...extra })
          .eq("id", review.id)
          .select("id");
        const ok = !error && (data?.length ?? 0) === 1;
        if (!ok) dirty.current = true;
        setSaveState(ok ? "saved" : "error");
        return ok;
      });
      queue.current = run.catch(() => undefined);
      return run;
    },
    [review.id],
  );

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      if (dirty.current) void save();
    };
  }, [save]);

  function change(part: keyof Answers, key: string, value: string | number) {
    const next = {
      ...latest.current,
      [part]: { ...latest.current[part], [key]: value },
    } as Answers;
    latest.current = next;
    dirty.current = true;
    setAnswers(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), AUTOSAVE_MS);
  }

  async function submit() {
    const open = missingCount(latest.current);
    if (open > 0) return toast.error(`Nog ${open} in te vullen.`);
    setBusy(true);
    const ok = await save({ submitted_at: new Date().toISOString() });
    if (ok) toast.success("Ingediend");
    else toast.error("Indienen mislukt. Probeer opnieuw.");
    await onChanged();
    setBusy(false);
  }

  async function reopen() {
    setBusy(true);
    const ok = await save({ submitted_at: null });
    if (!ok) toast.error("Aanpassen kan niet meer: iedereen heeft ingediend.");
    await onChanged();
    setBusy(false);
  }

  async function changeHost() {
    if (!confirm("Je ingevulde antwoorden worden gewist. Doorgaan?")) return;
    window.clearTimeout(timer.current);
    dirty.current = false;
    await queue.current;
    const { error } = await supabase.from("season_reviews").delete().eq("id", review.id);
    if (error) toast.error(error.message);
    await onChanged();
  }

  if (submitted) {
    return (
      <div className="border border-[#2A2A26] bg-[#1A1A18] p-5">
        <h3 className="font-medium">Bedankt {review.host}, je antwoorden zijn binnen.</h3>
        <p className="mt-1 text-sm text-[#8A8270]">
          {unlocked
            ? "Iedereen heeft ingediend. Bekijk alle antwoorden bij 3. Samen."
            : "Aanpassen kan nog tot jullie alle drie ingediend hebben."}
        </p>
        {!unlocked && (
          <button onClick={reopen} disabled={busy} className={`${SECONDARY} mt-4`}>
            Toch nog aanpassen
          </button>
        )}
      </div>
    );
  }

  const open = missingCount(answers);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#8A8270]">
        <span>
          Je vult in als <span className="text-[#E8E4D8]">{review.host}</span>.{" "}
          <button onClick={changeHost} className="text-[#BA7517] hover:underline">
            Verkeerde naam?
          </button>
        </span>
        <span aria-live="polite" className={saveState === "error" ? "text-red-400" : ""}>
          {saveState === "saving" && "Opslaan…"}
          {saveState === "saved" && "Opgeslagen"}
          {saveState === "error" && (
            <>
              Niet opgeslagen.{" "}
              <button onClick={() => void save()} className="underline">
                Opnieuw
              </button>
            </>
          )}
        </span>
      </div>

      <Section title="Zes vragen">
        <div className="space-y-6">
          {QUESTIONS.map((q, i) => (
            <div key={q.key}>
              <label htmlFor={`q-${q.key}`} className="mb-2 block text-sm">
                {i + 1}. {q.label}
              </label>
              {q.pickEpisode && (
                <select
                  id={`q-${q.key}`}
                  value={answers.episode[q.key] ?? ""}
                  onChange={(e) => change("episode", q.key, e.target.value)}
                  className={`${FIELD} mb-2`}
                >
                  <option value="">Kies een aflevering</option>
                  {episodes
                    .filter((e) => e.season === REVIEW_SEASON)
                    .map((e) => (
                      <option key={e.spotifyId} value={e.spotifyId}>
                        {e.title}
                      </option>
                    ))}
                </select>
              )}
              <textarea
                id={q.pickEpisode ? undefined : `q-${q.key}`}
                aria-label={q.pickEpisode ? `Waarom? (vraag ${i + 1})` : undefined}
                placeholder={q.pickEpisode ? "Waarom?" : undefined}
                rows={3}
                value={answers.text[q.key] ?? ""}
                onChange={(e) => change("text", q.key, e.target.value)}
                className={FIELD}
              />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Vijf stellingen">
        <p className="mb-4 text-sm text-[#8A8270]">
          1 is helemaal niet akkoord, 5 is helemaal akkoord.
        </p>
        <div className="divide-y divide-[#2A2A26] border border-[#2A2A26] bg-[#1A1A18]">
          {STATEMENTS.map((s) => (
            <fieldset key={s.key} className="p-4">
              <legend className="float-left w-full text-sm">{s.label}</legend>
              <div className="clear-both flex gap-2 pt-3">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label
                    key={n}
                    className={`flex h-11 w-11 cursor-pointer items-center justify-center border text-sm focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#E8E4D8] ${
                      answers.score[s.key] === n
                        ? "border-[#BA7517] bg-[#BA7517] font-medium text-[#0F0F0E]"
                        : "border-[#3A3A34] hover:border-[#BA7517]"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`s-${s.key}`}
                      value={n}
                      checked={answers.score[s.key] === n}
                      onChange={() => change("score", s.key, n)}
                      className="sr-only"
                    />
                    {n}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </Section>

      <div className="mt-8 flex flex-wrap items-center gap-4">
        <button onClick={submit} disabled={busy} className={PRIMARY}>
          {busy ? "Bezig…" : "Indienen"}
        </button>
        <span className="text-sm text-[#8A8270]">
          {open > 0 ? `Nog ${open} in te vullen` : "Alles ingevuld, klaar om in te dienen"}
        </span>
      </div>
    </div>
  );
}

// ============ 2. NUMBERS ============

function Numbers({ episodes }: { episodes: Episode[] }) {
  const data = useMemo(() => {
    const eps = numberedEpisodes(episodes, REVIEW_SEASON);
    return {
      front: halfStats(
        eps.filter((e) => e.n <= 9),
        EPISODES_WITH_GUEST,
      ),
      back: halfStats(
        eps.filter((e) => e.n > 9),
        EPISODES_WITH_GUEST,
      ),
      gaps: gaps(eps),
      total: episodes.filter((e) => e.season === REVIEW_SEASON).length,
      numbered: eps.length,
    };
  }, [episodes]);

  if (data.numbered === 0) return <p className="text-sm text-[#8A8270]">Afleveringen laden…</p>;

  const { front, back } = data;
  const lastGap = data.gaps[data.gaps.length - 1];
  const extreme = (e: HalfStats["shortest"]) => (e ? `#${e.n}, ${e.minutes} min` : "Onbekend");

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Card
          label="Met gast"
          value={`${front.withGuest}/${front.count} → ${back.withGuest}/${back.count}`}
          hint="Front nine naar back nine"
        />
        <Card
          label="Gemiddelde duur"
          value={`${front.avgMinutes ?? "?"} → ${back.avgMinutes ?? "?"} min`}
          hint="Front nine naar back nine"
        />
        {lastGap && (
          <Card
            label="Laatste pauze"
            value={`${lastGap.days} dagen`}
            hint={`Voor aflevering ${lastGap.n}`}
          />
        )}
      </div>

      <Section title="Front nine en back nine">
        <Table
          head={["", "Front nine", "Back nine"]}
          rows={[
            ["Afleveringen", front.count, back.count],
            ["Kortste", extreme(front.shortest), extreme(back.shortest)],
            ["Langste", extreme(front.longest), extreme(back.longest)],
          ]}
        />
        <p className="mt-3 text-xs text-[#8A8270]">
          {data.total - data.numbered} specials en bonussen tellen niet mee in deze cijfers.
        </p>
      </Section>

      <Section title="Dagen sinds de vorige aflevering">
        <Gaps items={data.gaps} />
      </Section>
    </div>
  );
}

function Gaps({ items }: { items: { n: number; days: number }[] }) {
  const max = Math.max(...items.map((g) => g.days), 1);
  return (
    <ul className="space-y-1.5 text-xs">
      {items.map((g) => (
        <li key={g.n} className="flex items-center gap-3">
          <span className="w-8 shrink-0 tabular-nums text-[#8A8270]">#{g.n}</span>
          <span className="h-3 bg-[#BA7517]" style={{ width: `${(g.days / max) * 70}%` }} />
          <span className="tabular-nums">
            {g.days}
            {g.n === 10 && <span className="text-[#8A8270]"> (zomerstop)</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ============ 3. TOGETHER ============

function Together({
  reviews,
  status,
  unlocked,
  episodes,
  onRefresh,
}: {
  reviews: Review[];
  status: Status[];
  unlocked: boolean;
  episodes: Episode[];
  onRefresh: () => Promise<void>;
}) {
  const byHost = useMemo(
    () => new Map(reviews.map((r) => [r.host, readAnswers(r.answers)])),
    [reviews],
  );

  if (!unlocked) {
    const waiting = HOSTS.filter((h) => !status.some((s) => s.host === h && s.submitted));
    return (
      <div className="border border-[#2A2A26] bg-[#1A1A18] p-5">
        <h3 className="font-medium">Nog even geduld</h3>
        <p className="mt-1 text-sm text-[#8A8270]">
          Dit deel gaat open zodra iedereen ingediend heeft. We wachten nog op{" "}
          {new Intl.ListFormat("nl-BE").format(waiting)}.
        </p>
        <button onClick={onRefresh} className={`${SECONDARY} mt-4`}>
          Vernieuwen
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-[#8A8270]">
        {BLOCKS.reduce((s, b) => s + b.minutes, 0)} minuten, vijf blokken. Start elk blok met de
        hoofdvraag.
      </p>
      {BLOCKS.map((b, i) => (
        <section key={b.key} className="border border-[#2A2A26] bg-[#1A1A18] p-5">
          <div className="flex items-baseline justify-between gap-3 text-xs text-[#8A8270]">
            <h3>
              {i + 1}. {b.title}
            </h3>
            <span className="shrink-0">{b.minutes} min</span>
          </div>
          <p className="mt-2 text-lg">{b.question}</p>
          <p className="mt-1 text-sm text-[#8A8270]">Uitkomst: {b.outcome}</p>

          {b.key === "scorekaart" && <Scores byHost={byHost} />}
          <BlockAnswers block={b.key} byHost={byHost} episodes={episodes} />

          {b.extra.length > 0 && (
            <details className="mt-5 text-sm">
              <summary className="cursor-pointer text-[#BA7517]">
                Extra vragen als het gesprek stilvalt
              </summary>
              <ul className="mt-3 list-disc space-y-2 pl-5">
                {b.extra.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </details>
          )}
        </section>
      ))}
    </div>
  );
}

/** Statements with the widest spread first: that is where the conversation is. */
function Scores({ byHost }: { byHost: Map<string, Answers> }) {
  const rows = STATEMENTS.map((s) => {
    const scores = HOSTS.map((h) => ({ host: h, score: byHost.get(h)?.score[s.key] ?? 0 }));
    const values = scores.map((x) => x.score);
    return { ...s, scores, spread: Math.max(...values) - Math.min(...values) };
  }).sort((a, b) => b.spread - a.spread);

  return (
    <ul className="mt-5 divide-y divide-[#2A2A26] border-y border-[#2A2A26]">
      {rows.map((r) => (
        <li
          key={r.key}
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 text-sm"
        >
          <span className="min-w-[220px] flex-1">{r.label}</span>
          <span className="flex gap-4">
            {r.scores.map((x) => (
              <span key={x.host} className="flex items-center gap-1.5">
                <Dot host={x.host} />
                <span className="text-xs text-[#8A8270]">{x.host}</span>
                <span className="font-medium tabular-nums">{x.score}</span>
              </span>
            ))}
          </span>
          <span
            className={`text-xs sm:w-24 sm:text-right ${r.spread >= 2 ? "text-[#BA7517]" : "text-[#8A8270]"}`}
          >
            {r.spread === 0 ? "Eensgezind" : `Verschil ${r.spread}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

function BlockAnswers({
  block,
  byHost,
  episodes,
}: {
  block: BlockKey;
  byHost: Map<string, Answers>;
  episodes: Episode[];
}) {
  const answer = (q: Question, a: Answers | undefined): ReactNode => {
    const ep = q.pickEpisode ? episodes.find((e) => e.spotifyId === a?.episode[q.key]) : undefined;
    return (
      <>
        {ep && <p className="font-medium">{ep.title}</p>}
        {a?.text[q.key]?.trim() && (
          <p className="whitespace-pre-wrap break-words">{a.text[q.key]}</p>
        )}
      </>
    );
  };
  return (
    <>
      {QUESTIONS.filter((q) => q.block === block).map((q) => (
        <div key={q.key} className="mt-5">
          <h4 className="text-sm text-[#8A8270]">{q.label}</h4>
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            {HOSTS.map((h) => (
              <div key={h} className="space-y-1.5 bg-[#0F0F0E] p-3 text-sm">
                <p className="flex items-center gap-2 text-xs text-[#8A8270]">
                  <Dot host={h} />
                  {h}
                </p>
                {answer(q, byHost.get(h))}
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

// ============ 4. DECISIONS ============

function Decisions() {
  const [rows, setRows] = useState<Record<string, Decision> | null>(null);

  useEffect(() => {
    supabase
      .from("season_decisions")
      .select("*")
      .eq("season", REVIEW_SEASON)
      .then(({ data, error }) => {
        if (error) toast.error(error.message);
        else setRows(Object.fromEntries((data ?? []).map((d) => [d.key, d])));
      });
  }, []);

  if (!rows) return <p className="text-sm text-[#8A8270]">Laden…</p>;
  return (
    <div>
      <p className="mb-4 text-sm text-[#8A8270]">
        Vul deze zes samen in voor jullie van tafel gaan.
      </p>
      <div className="space-y-3">
        {DECISIONS.map((d) => (
          <DecisionRow key={d.key} decisionKey={d.key} label={d.label} initial={rows[d.key]} />
        ))}
      </div>
    </div>
  );
}

function DecisionRow({
  decisionKey,
  label,
  initial,
}: {
  decisionKey: string;
  label: string;
  initial?: Decision;
}) {
  const [form, setForm] = useState({
    choice: initial?.choice ?? "",
    owner: initial?.owner ?? "",
    due: initial?.due ?? "",
  });
  const [stored, setStored] = useState(form);
  const [busy, setBusy] = useState(false);
  const changed =
    form.choice !== stored.choice || form.owner !== stored.owner || form.due !== stored.due;

  async function save() {
    setBusy(true);
    const { error } = await supabase.from("season_decisions").upsert({
      season: REVIEW_SEASON,
      key: decisionKey,
      choice: form.choice.trim(),
      owner: form.owner || null,
      due: form.due || null,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    setStored(form);
    toast.success("Opgeslagen");
  }

  return (
    <div className="border border-[#2A2A26] bg-[#1A1A18] p-4">
      <label htmlFor={`d-${decisionKey}`} className="mb-2 block text-sm font-medium">
        {label}
      </label>
      <textarea
        id={`d-${decisionKey}`}
        rows={2}
        value={form.choice}
        onChange={(e) => setForm({ ...form, choice: e.target.value })}
        className={FIELD}
      />
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="min-w-[130px] flex-1 text-xs text-[#8A8270]">
          Wie
          <select
            value={form.owner}
            onChange={(e) => setForm({ ...form, owner: e.target.value })}
            className={`${FIELD} mt-1`}
          >
            <option value="">Nog niemand</option>
            {[...HOSTS, "Samen"].map((h) => (
              <option key={h}>{h}</option>
            ))}
          </select>
        </label>
        <label className="min-w-[130px] flex-1 text-xs text-[#8A8270]">
          Tegen
          <input
            type="date"
            value={form.due}
            onChange={(e) => setForm({ ...form, due: e.target.value })}
            className={`${FIELD} mt-1 [color-scheme:dark]`}
          />
        </label>
        <button onClick={save} disabled={busy || !changed} className={PRIMARY}>
          {busy ? "Bezig…" : changed || !stored.choice ? "Opslaan" : "Opgeslagen"}
        </button>
      </div>
    </div>
  );
}
