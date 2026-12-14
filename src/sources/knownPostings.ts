import type { JobStore } from "../db/jobStore.js";
import type { JobKey } from "../db/store.js";
import type { KnownPosting } from "./module.js";

/** Gives a source the stored details it may reuse for a posting the user already has with its description, or null when the posting must be read. */
export function knownPostings(store: Pick<JobStore, "findJob">): (key: JobKey) => Promise<KnownPosting | null> {
    return async (key) => {
        const row = await store.findJob(key.jobId);
        return row === null || row.ats !== key.ats || row.description === null ? null : { location: row.location };
    };
}
