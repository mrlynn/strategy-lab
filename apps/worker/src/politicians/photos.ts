/**
 * Official portraits for members of Congress, downloaded once and kept in
 * MongoDB so the app serves them itself.
 *
 * 1. unitedstates/images (github.com/unitedstates/images): photos from the
 *    Government Publishing Office, public domain, keyed by Bioguide ID.
 * 2. Congress.gov's member API, only when CONGRESS_GOV_API_KEY is set (free key
 *    from api.data.gov). Its image link and credit line are kept as given.
 * 3. Otherwise nothing is stored, and the app shows the person's initials.
 */
import {
  GPO_ATTRIBUTION,
  cleanBioguide,
  photoChecks,
  savePoliticianPhoto,
  type PhotoInfo,
} from "@strategy-lab/db";
import type { Db } from "mongodb";

export const PHOTO_SIZE = "225x275";

/** Where to find someone's portrait, first address first. */
export function memberPhotoUrls(bioguide: string): string[] {
  const id = bioguide.toUpperCase();
  return [
    `https://unitedstates.github.io/images/congress/${PHOTO_SIZE}/${id}.jpg`,
    // The same files on GitHub's raw file host, if the first address is unreachable.
    `https://raw.githubusercontent.com/unitedstates/images/gh-pages/congress/${PHOTO_SIZE}/${id}.jpg`,
  ];
}

/** Photos are re-checked after this many days, and misses retried after a week. */
const REFRESH_DAYS = 180;
const RETRY_MISSING_DAYS = 7;
const MAX_BYTES = 2_000_000;

export interface PhotoReport {
  checked: number;
  stored: number;
  fromCongressGov: number;
  missing: number;
  failed: number;
}

export interface PhotoOptions {
  fetchFn?: typeof fetch;
  congressGovKey?: string;
  /** Look again even if a photo was stored recently. */
  force?: boolean;
  now?: Date;
  pauseMs?: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number, name: string) => Promise<void> | void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Got = { data: Uint8Array; contentType: string } | "missing";

/** Downloads one image; "missing" for a 404, an error for anything else. */
async function getImage(f: typeof fetch, url: string, signal?: AbortSignal): Promise<Got> {
  const res = await f(url, { headers: { "User-Agent": "StrategyLab (personal use)" }, signal });
  if (res.status === 404) return "missing";
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const contentType = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0]!.trim();
  const data = new Uint8Array(await res.arrayBuffer());
  if (!contentType.startsWith("image/") || data.byteLength < 500 || data.byteLength > MAX_BYTES)
    throw new Error(`Not a usable image at ${url}`);
  return { data, contentType };
}

/** Tries each mirror in turn; a 404 from any of them means there is no photo. */
async function fromUnitedStates(f: typeof fetch, id: string, signal?: AbortSignal) {
  let lastError: unknown;
  for (const url of memberPhotoUrls(id)) {
    try {
      const got = await getImage(f, url, signal);
      return got === "missing" ? null : { ...got, sourceUrl: url };
    } catch (e) {
      if (signal?.aborted) throw e;
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

interface CongressMember {
  member?: { depiction?: { imageUrl?: string; attribution?: string } };
}

async function fromCongressGov(f: typeof fetch, id: string, key: string, signal?: AbortSignal) {
  const res = await f(
    `https://api.congress.gov/v3/member/${id}?format=json&api_key=${encodeURIComponent(key)}`,
    { signal },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Congress.gov HTTP ${res.status}`);
  const depiction = ((await res.json()) as CongressMember).member?.depiction;
  if (!depiction?.imageUrl) return null;
  const got = await getImage(f, depiction.imageUrl, signal);
  if (got === "missing") return null;
  return {
    ...got,
    sourceUrl: depiction.imageUrl,
    // Their credit line may contain HTML links; keep the words only.
    attribution: (depiction.attribution ?? "Congress.gov").replace(/<[^>]*>/g, "").trim(),
  };
}

/**
 * Makes sure each person has a stored photo (or a recent "no photo" note), and
 * returns what to put on their profile, keyed by Bioguide ID.
 */
export async function cachePhotos(
  db: Db,
  people: readonly { bioguide: string; name: string }[],
  opts: PhotoOptions = {},
): Promise<{ report: PhotoReport; photos: Map<string, PhotoInfo> }> {
  const f = opts.fetchFn ?? fetch;
  const now = opts.now ?? new Date();
  const day = 86_400_000;
  const report: PhotoReport = { checked: 0, stored: 0, fromCongressGov: 0, missing: 0, failed: 0 };
  const list = [
    ...new Map(
      people.flatMap((p) => {
        const id = cleanBioguide(p.bioguide);
        return id ? [[id, p.name] as const] : [];
      }),
    ),
  ];
  const known = await photoChecks(
    db,
    list.map(([id]) => id),
  );
  const photos = new Map<string, PhotoInfo>();
  const todo: (readonly [string, string])[] = [];
  for (const [id, name] of list) {
    const k = known.get(id);
    const age = k ? (now.getTime() - k.fetchedAt.getTime()) / day : Infinity;
    const fresh = k && age < (k.source === "none" ? RETRY_MISSING_DAYS : REFRESH_DAYS);
    if (fresh && !opts.force) {
      if (k.source !== "none")
        photos.set(id, {
          source: k.source,
          ...(k.attribution ? { attribution: k.attribution } : {}),
        });
    } else todo.push([id, name]);
  }

  let done = 0;
  for (const [id, name] of todo) {
    if (opts.signal?.aborted) throw new Error("Cancelled");
    await opts.onProgress?.(done++, todo.length, name);
    report.checked++;
    try {
      let got: {
        data: Uint8Array;
        contentType: string;
        sourceUrl: string;
        attribution?: string;
      } | null = await fromUnitedStates(f, id, opts.signal);
      let source: PhotoInfo["source"] = "unitedstates";
      if (!got && opts.congressGovKey) {
        got = await fromCongressGov(f, id, opts.congressGovKey, opts.signal);
        source = "congress.gov";
      }
      if (!got) {
        await savePoliticianPhoto(db, { bioguide: id, source: "none" }, now);
        report.missing++;
      } else {
        const attribution = got.attribution ?? GPO_ATTRIBUTION;
        await savePoliticianPhoto(
          db,
          {
            bioguide: id,
            source,
            data: got.data,
            contentType: got.contentType,
            sourceUrl: got.sourceUrl,
            attribution,
          },
          now,
        );
        photos.set(id, { source, attribution });
        report.stored++;
        if (source === "congress.gov") report.fromCongressGov++;
      }
    } catch {
      // Keep an older photo if there was one; try again next run.
      const k = known.get(id);
      if (k && k.source !== "none")
        photos.set(id, {
          source: k.source,
          ...(k.attribution ? { attribution: k.attribution } : {}),
        });
      report.failed++;
    }
    if (opts.pauseMs) await sleep(opts.pauseMs);
  }
  return { report, photos };
}
