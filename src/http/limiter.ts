import type { Settings } from "../config/schema.js";
import type { Clock } from "./clock.js";

export class HostLimiter {
    private readonly nextSlot = new Map<string, number>();
    private readonly counts = new Map<string, number>();

    constructor(
        private readonly config: Settings["http"],
        private readonly clock: Clock,
    ) {}

    /** Runs a task against a host, delaying it as needed so requests to that host stay spaced out and capped. */
    async schedule<T>(host: string, task: () => Promise<T>): Promise<T> {
        this.claim(host);
        const now = this.clock.now();
        const { slot, interval } = this.spacing(host);
        const start = Math.max(now, this.nextSlot.get(slot) ?? now);
        this.nextSlot.set(slot, start + interval);
        if (start > now) await this.clock.sleep(start - now);
        return task();
    }

    /** Gives what a host's requests are spaced against, and by how much: its slow domain, shared by all its hosts, when one is set, else the host itself by the shared interval. */
    private spacing(host: string): { slot: string; interval: number } {
        const named = Object.entries(this.config.host_min_interval_ms).find(([domain]) => host === domain || host.endsWith(`.${domain}`));
        return named === undefined ? { slot: host, interval: this.config.min_interval_ms } : { slot: named[0], interval: named[1] };
    }

    /** Enforces the per-host per-run request cap, throwing once a host's budget is used up. */
    private claim(host: string): void {
        const used = this.counts.get(host) ?? 0;
        if (used >= this.config.max_requests_per_host_per_run) {
            throw new Error(`rate_limit_cap: already made ${used} requests to ${host} this run`);
        }
        this.counts.set(host, used + 1);
    }
}
