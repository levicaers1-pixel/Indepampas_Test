import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  castVote,
  fetchMyVotes,
  getVoterId,
  weightedCommunityScore,
  type CommunityVoteSummary,
} from "./communityVotes";

let cache: Map<string, CommunityVoteSummary> | null = null;
let inflight: Promise<Map<string, CommunityVoteSummary>> | null = null;
let myVotes: Map<string, number> | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

async function loadAll(): Promise<Map<string, CommunityVoteSummary>> {
  if (cache) return cache;
  if (!inflight) {
    inflight = (async () => {
      const { data, error } = await supabase.rpc("get_community_vote_totals");
      if (error) throw new Error(error.message);
      const map = new Map<string, CommunityVoteSummary>();
      for (const row of data ?? []) {
        map.set(row.course_id, {
          course_id: row.course_id,
          vote_count: Number(row.vote_count),
          score_total: Number(row.score_total),
        });
      }
      cache = map;
      inflight = null;
      return map;
    })().catch((error) => {
      inflight = null;
      throw error;
    });
  }
  return inflight;
}

async function loadMine(voterId: string) {
  if (myVotes) return myVotes;
  myVotes = await fetchMyVotes(voterId);
  notify();
  return myVotes;
}

function applyVote(courseId: string, score: number, previous: number | null) {
  if (!cache) cache = new Map();
  const current = cache.get(courseId) ?? {
    course_id: courseId,
    vote_count: 0,
    score_total: 0,
  };
  cache.set(courseId, {
    course_id: courseId,
    vote_count: current.vote_count + (previous == null ? 1 : 0),
    score_total: current.score_total + score - (previous ?? 0),
  });
  if (!myVotes) myVotes = new Map();
  myVotes.set(courseId, score);
  notify();
}

/** Gedeelde, geaggregeerde community-stemmen per baan (één query voor alle banen). */
export function useCourseVotes(courseId: string) {
  const [, setTick] = useState(0);
  const [loading, setLoading] = useState(!cache);
  const [error, setError] = useState<string | null>(null);
  const [voterId, setVoterId] = useState<string | null>(null);

  useEffect(() => {
    const id = getVoterId();
    setVoterId(id);
    const listener = () => setTick((tick) => tick + 1);
    listeners.add(listener);
    let active = true;
    if (id) loadMine(id).catch(() => undefined);
    loadAll()
      .then(() => active && setLoading(false))
      .catch((cause) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "Laden mislukt");
        setLoading(false);
      })
      .finally(() => active && listener());
    return () => {
      active = false;
      listeners.delete(listener);
    };
  }, []);

  const summary = cache?.get(courseId) ?? null;
  const myVote = myVotes?.get(courseId) ?? null;

  const vote = useCallback(
    async (score: number) => {
      const id = voterId ?? getVoterId();
      if (!id) throw new Error("Geen voter-id beschikbaar");
      const previous = myVotes?.get(courseId) ?? null;
      const clean = await castVote(courseId, id, score);
      applyVote(courseId, clean, previous);
      return clean;
    },
    [courseId, voterId],
  );

  return { loading, error, summary, myVote, vote };
}

/**
 * Gedeelde gewogen score (hosts 10x + community 1x) voor alle banen.
 * Gebruik dit overal waar gesorteerd/gerangschikt wordt, zodat de volgorde
 * overeenkomt met het getoonde hoofdcijfer.
 */
export function useCombinedScore() {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const listener = () => setTick((value) => value + 1);
    listeners.add(listener);
    loadAll()
      .then(listener)
      .catch(() => undefined);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return useCallback(
    (course: {
      id: string;
      pampasScore: number | null;
      ratings: { host_score: number | string | null }[];
    }): number | null => {
      const community = cache?.get(course.id) ?? null;
      const hostScores = course.ratings
        .map((rating) => Number(rating.host_score))
        .filter((score) => Number.isFinite(score));
      return weightedCommunityScore(hostScores, community) ?? course.pampasScore;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tick],
  );
}
