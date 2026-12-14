/** Runs once when the server starts: refuse to boot with missing or bad settings. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getWebEnv } = await import("./env");
    getWebEnv();
    // The phone port (Settings > Use on your phone). Stays shut unless switched on.
    const { watchPhoneSettings } = await import("./lib/phone/watch");
    watchPhoneSettings();
  }
}
