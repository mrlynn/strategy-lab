import type { Db } from "mongodb";
import {
  DEFAULT_LEASE_MS,
  claimNextJob,
  completeJob,
  enqueueJob,
  failJob,
  getAppSettings,
  jobsCollection,
  recoverExpiredJobs,
  renewLease,
  retryFailedJob,
  setProgress,
  type JobDoc,
} from "@strategy-lab/db";
import { DEFAULT_SETTINGS, type DataSettings } from "@strategy-lab/shared";
import { handlers } from "./handlers/index";
import { refreshDue } from "./schedule";

export interface RunnerOptions {
  db: Db;
  workerId: string;
  pollMs: number;
  leaseMs?: number;
  log?: (msg: string) => void;
}

/**
 * Claims and runs one job at a time. Wakes on a change stream when the
 * deployment supports one (Atlas does), and polls as a fallback.
 */
export class Runner {
  private readonly db: Db;
  private readonly workerId: string;
  private readonly pollMs: number;
  private readonly leaseMs: number;
  private readonly log: (msg: string) => void;
  private readonly shutdown = new AbortController();
  private wake: (() => void) | null = null;
  private lastMaintenance = 0;

  constructor(opts: RunnerOptions) {
    this.db = opts.db;
    this.workerId = opts.workerId;
    this.pollMs = opts.pollMs;
    this.leaseMs = opts.leaseMs ?? DEFAULT_LEASE_MS;
    this.log = opts.log ?? ((m) => console.log(`[worker ${this.workerId}] ${m}`));
  }

  stop(): void {
    this.shutdown.abort();
    this.wake?.();
  }

  async run(): Promise<void> {
    this.watchForNewJobs();
    this.log(`started, polling every ${this.pollMs} ms`);
    while (!this.shutdown.signal.aborted) {
      await this.maintenance();
      const job = await claimNextJob(this.db, this.workerId, this.leaseMs);
      if (job) {
        await this.execute(job);
        continue;
      }
      await this.idle();
    }
    this.log("stopped");
  }

  private async maintenance(): Promise<void> {
    const now = Date.now();
    if (now - this.lastMaintenance < this.pollMs) return;
    this.lastMaintenance = now;

    const { requeued, failed } = await recoverExpiredJobs(this.db);
    if (requeued || failed) this.log(`expired leases: ${requeued} requeued, ${failed} failed`);

    const data = await this.dataSettings();
    const tradingDate = data.nightly ? refreshDue(new Date(), data.refreshAt) : null;
    if (tradingDate) {
      const dedupeKey = `refresh-bars:${tradingDate}`;
      const { created } = await enqueueJob(this.db, "refresh-bars", { tradingDate }, { dedupeKey });
      if (created) this.log(`queued refresh-bars for ${tradingDate}`);
      // No internet yet after waking up, or Alpaca having a bad minute, shouldn't cost the day.
      else if (await retryFailedJob(this.db, dedupeKey))
        this.log(`trying refresh-bars for ${tradingDate} again`);
    }
  }

  private settingsCache: { at: number; data: DataSettings } | null = null;

  /** The Settings page's nightly download choices, re-read once a minute. */
  private async dataSettings(): Promise<DataSettings> {
    const now = Date.now();
    if (!this.settingsCache || now - this.settingsCache.at > 60_000) {
      try {
        this.settingsCache = { at: now, data: (await getAppSettings(this.db)).data };
      } catch (err) {
        this.log(`couldn't read settings: ${String(err)}`);
        return this.settingsCache?.data ?? DEFAULT_SETTINGS.data;
      }
    }
    return this.settingsCache.data;
  }

  private async execute(job: JobDoc): Promise<void> {
    const id = job._id;
    this.log(`running ${job.type} ${id.toHexString()} (attempt ${job.attempts})`);
    const jobAbort = new AbortController();
    const onShutdown = () => jobAbort.abort(new Error("Worker shutting down"));
    this.shutdown.signal.addEventListener("abort", onShutdown, { once: true });

    const heartbeat = setInterval(
      () => {
        renewLease(this.db, id, this.workerId, this.leaseMs)
          .then((owned) => {
            if (!owned) jobAbort.abort(new Error("Lost lease"));
          })
          .catch((err) => this.log(`lease renewal failed: ${String(err)}`));
      },
      Math.max(1000, Math.floor(this.leaseMs / 3)),
    );

    let lastProgressAt = 0;
    const progress = async (percent: number, message?: string) => {
      const now = Date.now();
      if (percent < 100 && now - lastProgressAt < 1000) return;
      lastProgressAt = now;
      await setProgress(this.db, id, this.workerId, percent, message);
    };

    try {
      const handler = handlers[job.type] as (j: JobDoc, c: unknown) => Promise<unknown>;
      const result = await handler(job, {
        db: this.db,
        workerId: this.workerId,
        progress,
        signal: jobAbort.signal,
      });
      await completeJob(this.db, id, this.workerId, result);
      this.log(`completed ${job.type} ${id.toHexString()}`);
    } catch (err) {
      if (this.shutdown.signal.aborted) {
        // Leave it running; its lease expires and another worker picks it up.
        this.log(`interrupted ${id.toHexString()} by shutdown`);
      } else {
        const message = err instanceof Error ? err.message : String(err);
        await failJob(this.db, id, this.workerId, message);
        this.log(`failed ${job.type} ${id.toHexString()}: ${message}`);
      }
    } finally {
      clearInterval(heartbeat);
      this.shutdown.signal.removeEventListener("abort", onShutdown);
    }
  }

  private idle(): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(done, this.pollMs);
      function done() {
        clearTimeout(timer);
        resolve();
      }
      this.wake = () => {
        this.wake = null;
        done();
      };
    });
  }

  private watchForNewJobs(): void {
    try {
      const stream = jobsCollection(this.db).watch([{ $match: { operationType: "insert" } }]);
      stream.on("change", () => this.wake?.());
      stream.on("error", (err) => {
        this.log(`change stream unavailable, polling only (${err.message})`);
        void stream.close();
      });
      this.shutdown.signal.addEventListener("abort", () => void stream.close(), { once: true });
    } catch (err) {
      this.log(`change stream unavailable, polling only (${String(err)})`);
    }
  }
}
