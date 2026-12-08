import { Binary, type Db } from "mongodb";
import { COLLECTIONS } from "./collections";

/**
 * Official portraits of members of Congress, kept in MongoDB so the app shows
 * them from your own machine instead of asking another site each time.
 *
 * Keyed by Bioguide ID, Congress's own id for each member (e.g. "P000197").
 * A doc with source "none" means neither source had a photo: the app shows
 * initials, and the worker tries again after a while.
 */
export type PhotoSource = "unitedstates" | "congress.gov" | "none";

export interface PoliticianPhotoDoc {
  _id: string; // Bioguide ID, upper case
  source: PhotoSource;
  data?: Binary;
  contentType?: string;
  bytes?: number;
  /** Where the image came from. */
  sourceUrl?: string;
  /** Credit line to show next to the photo, when the source asks for one. */
  attribution?: string;
  fetchedAt: Date;
}

/** What the app needs to show and credit a photo, without the image bytes. */
export interface PhotoInfo {
  source: Exclude<PhotoSource, "none">;
  attribution?: string;
}

/** The credit line for photos from the unitedstates/images project. */
export const GPO_ATTRIBUTION =
  "Official portrait, U.S. Government Publishing Office (public domain)";

export function politicianPhotosCollection(db: Db) {
  return db.collection<PoliticianPhotoDoc>(COLLECTIONS.politicianPhotos);
}

/** Bioguide IDs are one letter and six digits. Anything else is refused. */
export function cleanBioguide(id: string): string | null {
  const s = id.trim().toUpperCase();
  return /^[A-Z]\d{6}$/.test(s) ? s : null;
}

export async function getPoliticianPhoto(
  db: Db,
  bioguide: string,
): Promise<PoliticianPhotoDoc | null> {
  const id = cleanBioguide(bioguide);
  if (!id) return null;
  return politicianPhotosCollection(db).findOne({ _id: id, source: { $ne: "none" } });
}

/** When each of these people's photo was last looked for (found or not). */
export async function photoChecks(
  db: Db,
  bioguides: readonly string[],
): Promise<Map<string, { source: PhotoSource; fetchedAt: Date; attribution?: string }>> {
  const docs = await politicianPhotosCollection(db)
    .find(
      { _id: { $in: [...bioguides] } },
      { projection: { source: 1, fetchedAt: 1, attribution: 1 } },
    )
    .toArray();
  return new Map(
    docs.map((d) => [
      d._id,
      {
        source: d.source,
        fetchedAt: d.fetchedAt,
        ...(d.attribution ? { attribution: d.attribution } : {}),
      },
    ]),
  );
}

export async function savePoliticianPhoto(
  db: Db,
  photo: {
    bioguide: string;
    source: PhotoSource;
    data?: Uint8Array;
    contentType?: string;
    sourceUrl?: string;
    attribution?: string;
  },
  now = new Date(),
): Promise<void> {
  const id = cleanBioguide(photo.bioguide);
  if (!id) return;
  const doc: PoliticianPhotoDoc = {
    _id: id,
    source: photo.source,
    ...(photo.data ? { data: new Binary(photo.data), bytes: photo.data.byteLength } : {}),
    ...(photo.contentType ? { contentType: photo.contentType } : {}),
    ...(photo.sourceUrl ? { sourceUrl: photo.sourceUrl } : {}),
    ...(photo.attribution ? { attribution: photo.attribution } : {}),
    fetchedAt: now,
  };
  await politicianPhotosCollection(db).replaceOne({ _id: id }, doc, { upsert: true });
}
