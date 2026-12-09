import type { Fact } from "@strategy-lab/shared";

/**
 * The growing list of facts behind one conversation. Ids keep counting up as
 * lookups add facts, so an answer's [F12] always means the same thing, even
 * several questions later.
 */
export class Sheet {
  facts: Fact[];
  /** Tagged onto every fact added from now on (shown in the sources line). */
  source: string | undefined;

  constructor(prior: readonly Fact[] = []) {
    this.facts = [...prior];
  }

  private nextId(): string {
    let max = 0;
    for (const f of this.facts) {
      const n = Number(f.id.slice(1));
      if (n > max) max = n;
    }
    return `F${max + 1}`;
  }

  add(label: string, value: string, hint?: string) {
    if (value === "—" || value === "") return;
    this.facts.push({
      id: this.nextId(),
      label,
      value,
      ...(hint ? { hint } : {}),
      ...(this.source ? { source: this.source } : {}),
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
