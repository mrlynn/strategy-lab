/**
 * Party, full name and seat for each person, from the public-domain
 * "congress-legislators" dataset (github.com/unitedstates/congress-legislators),
 * which is kept up to date by volunteers and used by GovTrack and others.
 * The trade reports themselves don't say which party someone belongs to.
 */
import type { Chamber, Party } from "@strategy-lab/shared";
import { slug } from "./common";

export const LEGISLATORS_URL =
  "https://unitedstates.github.io/congress-legislators/legislators-current.json";

export interface Legislator {
  id: { bioguide: string };
  name: { first: string; middle?: string; last: string; nickname?: string; official_full?: string };
  terms: {
    type: "rep" | "sen";
    state: string;
    district?: number;
    party?: string;
    start: string;
    end: string;
  }[];
}

export interface MemberProfile {
  memberKey: string;
  bioguide: string;
  officialName: string;
  party: Party;
  chamber: Chamber;
  state: string;
  district?: number;
}

const PARTY: Record<string, Party> = { Democrat: "D", Republican: "R", Independent: "I" };

export interface PersonToMatch {
  memberKey: string;
  chamber: Chamber;
  memberName: string;
  /** "CA11" for the House; absent for the Senate. */
  state?: string;
}

/**
 * Finds each person in the current-members list: same chamber and last name,
 * then (House) the same state and district, then a first-name check to break
 * any remaining tie. People who have left Congress aren't in the list and stay
 * unmatched.
 */
export function matchMembers(
  people: readonly PersonToMatch[],
  list: readonly Legislator[],
): MemberProfile[] {
  const out: MemberProfile[] = [];
  const firstWords = (l: Legislator) =>
    [l.name.first, l.name.middle, l.name.nickname, l.name.official_full?.split(" ")[0]]
      .filter(Boolean)
      .map((s) => slug(s!));
  for (const p of people) {
    const term = (l: Legislator) => l.terms.at(-1)!;
    const type = p.chamber === "house" ? "rep" : "sen";
    const words = p.memberName.split(/\s+/);
    // Keys look like "house-ca-pelosi-nancy" and "senate-paul-rand".
    const prefix = (l: Legislator) =>
      p.chamber === "house"
        ? `house-${slug(term(l).state)}-${slug(l.name.last)}-`
        : `senate-${slug(l.name.last)}-`;
    let c = list.filter((l) => term(l).type === type && p.memberKey.startsWith(prefix(l)));
    if (p.chamber === "house" && p.state) {
      const dist = Number(p.state.slice(2)) || 0;
      if (c.length > 1) c = c.filter((l) => (term(l).district ?? 0) === dist);
    }
    if (c.length > 1) {
      const first = slug(words[0] ?? "");
      const byFirst = c.filter((l) =>
        firstWords(l).some((w) => w === first || w.startsWith(first) || first.startsWith(w)),
      );
      if (byFirst.length) c = byFirst;
    }
    if (c.length !== 1) continue;
    const l = c[0]!;
    const t = term(l);
    out.push({
      memberKey: p.memberKey,
      bioguide: l.id.bioguide,
      officialName: l.name.official_full ?? `${l.name.first} ${l.name.last}`,
      party: PARTY[t.party ?? ""] ?? "I",
      chamber: p.chamber,
      state: t.state,
      ...(t.district != null ? { district: t.district } : {}),
    });
  }
  return out;
}
