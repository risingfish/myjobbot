import { expect, test } from "vitest";
import type { JobRow } from "../src/db/jobStore.js";
import { knownPostings } from "../src/sources/knownPostings.js";

function storeWith(row: Partial<JobRow> | null) {
    return { findJob: async () => (row === null ? null : ({ ats: "workday", job_id: "a/b/1", location: "Denver, CO", description: "Build APIs.", description_format: "markdown", ...row } as JobRow)) };
}

test("only a posting stored under the same board with a Markdown description is known; any other must be read", async () => {
    const key = { ats: "workday", jobId: "a/b/1" };
    const cases = [storeWith({}), storeWith(null), storeWith({ ats: "lever" }), storeWith({ description: null }), storeWith({ description_format: "text" })];
    expect(await Promise.all(cases.map((store) => knownPostings(store)(key)))).toEqual([{ location: "Denver, CO" }, null, null, null, null]);
});
