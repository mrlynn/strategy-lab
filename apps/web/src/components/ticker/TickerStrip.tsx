import { loadTickerStrip } from "@/lib/ticker";
import { TickerBar } from "./TickerBar";

/** The scrolling price strip at the very top of every page (off in Settings). */
export async function TickerStrip() {
  const data = await loadTickerStrip();
  return data ? <TickerBar {...data} /> : null;
}
