/** Runs once when the server starts: refuse to boot with missing or bad settings. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getWebEnv } = await import("./env");
    getWebEnv();
  }
}
