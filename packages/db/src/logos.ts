import { Binary, type Db } from "mongodb";
import { COLLECTIONS } from "./collections";

/**
 * Company logos, downloaded the first time a ticker is shown and kept in
 * MongoDB, so after that the app serves them from your own machine.
 *
 * source "none" means no logo was found (ETFs usually have none): the app
 * shows a letter badge, and the lookup is retried after a while.
 */
export interface StockLogoDoc {
  _id: string; // ticker, upper case
  source: "nvstly" | "none";
  data?: Binary;
  contentType?: string;
  /**
   * "light" for white or very pale logos (drawn on a dark tile so they show),
   * "dark" for everything else (drawn on a white tile).
   */
  tone?: "light" | "dark";
  sourceUrl?: string;
  fetchedAt: Date;
}

export function stockLogosCollection(db: Db) {
  return db.collection<StockLogoDoc>(COLLECTIONS.stockLogos);
}

/** Tickers are letters and digits, with "." or "-" for share classes (BRK.B). */
export function cleanLogoSymbol(symbol: string): string | null {
  const s = symbol.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9.-]{0,9}$/.test(s) ? s : null;
}

export async function getStockLogo(db: Db, symbol: string): Promise<StockLogoDoc | null> {
  const id = cleanLogoSymbol(symbol);
  return id ? stockLogosCollection(db).findOne({ _id: id }) : null;
}

export async function saveStockLogo(
  db: Db,
  logo: {
    symbol: string;
    source: StockLogoDoc["source"];
    data?: Uint8Array;
    contentType?: string;
    tone?: StockLogoDoc["tone"];
    sourceUrl?: string;
  },
  now = new Date(),
): Promise<StockLogoDoc | null> {
  const id = cleanLogoSymbol(logo.symbol);
  if (!id) return null;
  const doc: StockLogoDoc = {
    _id: id,
    source: logo.source,
    ...(logo.data ? { data: new Binary(logo.data) } : {}),
    ...(logo.contentType ? { contentType: logo.contentType } : {}),
    ...(logo.tone ? { tone: logo.tone } : {}),
    ...(logo.sourceUrl ? { sourceUrl: logo.sourceUrl } : {}),
    fetchedAt: now,
  };
  await stockLogosCollection(db).replaceOne({ _id: id }, doc, { upsert: true });
  return doc;
}
