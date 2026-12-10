import { describeAlert, type PriceAlertDoc } from "@strategy-lab/db";
import type { AlertView } from "./chart-types";
export { firedText } from "./alert-text";

/** An alert document as the pages show it. */
export function alertView(a: PriceAlertDoc): AlertView {
  return {
    id: a._id.toHexString(),
    symbol: a.symbol,
    direction: a.direction,
    price: a.price,
    kind: a.kind ?? "price",
    when: a.when ?? "close",
    ...(a.pct != null ? { pct: a.pct } : {}),
    ...(a.ratio != null ? { ratio: a.ratio } : {}),
    label: describeAlert(a),
    status: a.status,
    createdAt: a.createdAt.toISOString(),
    ...(a.note ? { note: a.note } : {}),
    ...(a.triggeredDate ? { triggeredDate: a.triggeredDate } : {}),
    ...(a.triggeredClose != null ? { triggeredClose: a.triggeredClose } : {}),
    ...(a.triggeredAt ? { triggeredAt: a.triggeredAt.toISOString() } : {}),
  };
}
