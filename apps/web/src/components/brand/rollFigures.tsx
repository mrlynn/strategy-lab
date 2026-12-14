import { Children, cloneElement, isValidElement, type ReactNode } from "react";
import { parseFigure } from "@/lib/delight";
import { RollingNumber, type Tone } from "./RollingNumber";

/** "gain" for a positive change, "loss" for a negative one, nothing for zero or unknown. */
export const toneOf = (change: number | null | undefined): Tone | undefined =>
  change == null || !Number.isFinite(change) || change === 0
    ? undefined
    : change > 0
      ? "gain"
      : "loss";

/**
 * Makes the figures in a value roll: plain text and numbers, and text one
 * level inside an element or fragment (a colored <span>, "$12,000 +4.1%").
 * Anything else is left exactly as it was. Works in server components.
 */
export function rollFigures(node: ReactNode, tone?: Tone, depth = 0): ReactNode {
  if (typeof node === "string" || typeof node === "number") {
    const text = String(node);
    return parseFigure(text) ? <RollingNumber text={text} tone={tone} /> : node;
  }
  if (depth > 2) return node;
  if (Array.isArray(node)) return Children.map(node, (c) => rollFigures(c, tone, depth + 1));
  if (isValidElement<{ children?: ReactNode }>(node)) {
    const kids = node.props.children;
    if (kids == null) return node;
    return cloneElement(node, undefined, rollFigures(kids, tone, depth + 1));
  }
  return node;
}
