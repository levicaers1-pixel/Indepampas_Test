import { supabase } from "@/integrations/supabase/client";
import { castCommunityVote } from "@/lib/votes.functions";

const STORAGE_KEY = "pampas_voter_id";

/** Host-ratings wegen 10x zwaarder dan community-stemmen. */
export const HOST_WEIGHT = 10;
export const COMMUNITY_WEIGHT = 1;

export type CommunityVoteSummary = {
  course_id: string;
  vote_count: number;
  score_total: number;
};

export function getVoterId(): string | null {
  if (typeof window === "undefined") return null;
  let id = window.localStorage.getItem(STORAGE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    window.localStorage.setItem(STORAGE_KEY, id);
  }
  return id;
}

export function communityVoteAverage(summary: CommunityVoteSummary | null): number | null {
  return summary && summary.vote_count > 0 ? summary.score_total / summary.vote_count : null;
}

export async function castVote(courseId: string, voterId: string, score: number) {
  const clean = Math.max(0, Math.min(100, Math.round(score)));
  const result = await castCommunityVote({ data: { courseId, voterId, score: clean } });
  return result.score;
}

export async function fetchMyVotes(voterId: string): Promise<Map<string, number>> {
  const { data, error } = await supabase.rpc("get_my_community_votes", { _voter_id: voterId });
  if (error) throw new Error(error.message);
  const map = new Map<string, number>();
  for (const row of (data ?? []) as { course_id: string; score: number }[]) {
    map.set(row.course_id, row.score);
  }
  return map;
}

/**
 * Gewogen gemiddelde over host-ratings + geaggregeerde community-stemmen.
 * (SUM(host)*10 + SUM(community)*1) / (COUNT(host)*10 + COUNT(community)*1)
 */
export function weightedCommunityScore(
  hostScores: number[],
  community: CommunityVoteSummary | null,
): number | null {
  const num =
    hostScores.reduce((sum, value) => sum + value, 0) * HOST_WEIGHT +
    (community?.score_total ?? 0) * COMMUNITY_WEIGHT;
  const den =
    hostScores.length * HOST_WEIGHT + (community?.vote_count ?? 0) * COMMUNITY_WEIGHT;
  if (den === 0) return null;
  return Math.round((num / den) * 10) / 10;
}
