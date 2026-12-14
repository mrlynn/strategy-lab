import { getAppSettings, getDb } from "@strategy-lab/db";
import { applyPhoneSettings } from "./gateway";

const g = globalThis as unknown as { __strategyLabPhoneWatch?: ReturnType<typeof setInterval> };

/**
 * Keeps the phone port in step with Settings > Use on your phone. Saving the
 * setting applies it at once; this check every few seconds catches anything
 * else (a reset, a change from another window, the first start).
 */
export function watchPhoneSettings(everyMs = 5_000): void {
  if (g.__strategyLabPhoneWatch) return;
  const check = async () => {
    try {
      const { phone } = await getAppSettings(getDb());

      await applyPhoneSettings({ on: phone.on, port: phone.port });
    } catch {
      // The database may not be up yet; try again on the next round.
    }
  };
  void check();
  g.__strategyLabPhoneWatch = setInterval(() => void check(), everyMs);
  g.__strategyLabPhoneWatch.unref?.();
}
