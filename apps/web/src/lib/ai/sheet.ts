import type { ChartDataset, Fact, NextStep } from "@strategy-lab/shared";

/** Distributive Omit, so each chart kind keeps its own fields. */
export type NewDataset = ChartDataset extends infer T
  ? T extends ChartDataset
    ? Omit<T, "id">
    : never
  : never;

/** The page to open for facts from each source, unless a lookup names a closer one. */
export const SOURCE_LINKS: Record<string, string> = {
  "What I own": "/holdings",
  "Stock awards": "/holdings/awards",
  Retirement: "/holdings/retirement",
  "Play money": "/pots",
  Backtests: "/runs",
  "Congress trades": "/politicians",
  News: "/news",
  "Market hub": "/market",
  Today: "/today",
  Screener: "/research",
  "My stocks": "/stocks",
  Alerts: "/watchlist",
  "Buy check": "/research/check",
  "Quick test": "/ideas",
  "My goal": "/goal",
};

/**
 * The growing list of facts behind one conversation. Ids keep counting up as
 * lookups add facts, so an answer's [F12] always means the same thing, even
 * several questions later.
 */
export class Sheet {
  facts: Fact[];
  private _source: string | undefined;
  /** Where to see facts added from now on; reset whenever the source changes. */
  link: string | undefined;

  /** Tagged onto every fact added from now on (shown in the sources line). */
  get source(): string | undefined {
    return this._source;
  }
  set source(s: string | undefined) {
    this._source = s;
    this.link = s ? SOURCE_LINKS[s] : undefined;
  }

  /** Charts lookups made this question (the model only sees their ids and titles). */
  datasets: ChartDataset[] = [];
  /** Next steps the app will offer under the answer. */
  steps: NextStep[] = [];
  private datasetCount: number;

  /** `datasetStart`: charts earlier in the conversation, so ids keep counting. */
  constructor(prior: readonly Fact[] = [], datasetStart = 0) {
    this.facts = [...prior];
    this.datasetCount = datasetStart;
  }

  /** Adds chart data; returns its id ("D3"). */
  chart(d: NewDataset): string {
    const id = `D${++this.datasetCount}`;
    this.datasets.push({ ...d, id } as ChartDataset);
    return id;
  }

  step(s: NextStep) {
    const key = s.kind === "link" ? s.href : s.label;
    if (!this.steps.some((x) => (x.kind === "link" ? x.href : x.label) === key)) this.steps.push(s);
  }

  private nextId(): string {
    let max = 0;
    for (const f of this.facts) {
      const n = Number(f.id.slice(1));
      if (n > max) max = n;
    }
    return `F${max + 1}`;
  }

  /** `href` overrides the current link for this one fact (a news article, one backtest). */
  add(label: string, value: string, hint?: string, href?: string) {
    if (value === "—" || value === "") return;
    const link = href ?? this.link;
    this.facts.push({
      id: this.nextId(),
      label,
      value,
      ...(hint ? { hint } : {}),
      ...(this._source ? { source: this._source } : {}),
      ...(link ? { href: link } : {}),
    });
  }

  /** Facts added since `from` (a length taken earlier). */
  since(from: number): Fact[] {
    return this.facts.slice(from);
  }
}

/** One line per fact, as the model reads them. */
export function factLines(facts: readonly Fact[]): string {
  return facts
    .map((f) => `[${f.id}] ${f.label}: ${f.value}${f.hint ? ` (${f.hint})` : ""}`)
    .join("\n");
}
