import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { workday } from "../src/sources/modules/workday.js";
import { numbered, WORKDAY_BASE, WORKDAY_PARAMS, workdaySite } from "./helpers/workdaySite.js";

const PARAMS = WORKDAY_PARAMS;
const BASE = WORKDAY_BASE;

async function pages(site: ReturnType<typeof workdaySite>, from: Record<string, unknown> | null) {
    const read = [];
    for await (const page of workday.fetch(PARAMS, { http: site.http, sourceName: "Acme" }, from)) read.push(page);
    return read;
}

test("the Workday module recognises a jobs site's link, with or without a locale, and a posting on it", () => {
    const links = ["https://acme.wd5.myworkdayjobs.com/Acme_Careers", "https://acme.wd5.myworkdayjobs.com/en-US/Acme_Careers", "https://acme.wd5.myworkdayjobs.com/en-US/Acme_Careers/job/Remote/SBE_R1"];
    expect(links.map((link) => workday.fromUrl?.(new URL(link)))).toEqual([PARAMS, PARAMS, PARAMS]);
    expect(workday.fromUrl?.(new URL("https://jobs.lever.co/acme"))).toBeNull();
});

test("a Workday site is read 20 jobs a page, each page saying where the next starts, from a given place", async () => {
    const site = workdaySite(numbered(45));
    const read = await pages(site, { offset: 20 });
    expect(read.map((page) => [page.jobs.length, page.next, page.cost])).toEqual([
        [20, { offset: 40 }, 0],
        [5, null, 0],
    ]);
    expect(site.posts).toEqual([
        { url: `${BASE}/jobs`, body: { appliedFacets: {}, limit: 20, offset: 20, searchText: "" } },
        { url: `${BASE}/jobs`, body: { appliedFacets: {}, limit: 20, offset: 40, searchText: "" } },
    ]);
});

test("a short last page, and an empty page after exactly 20 jobs, both end the site", async () => {
    expect((await pages(workdaySite(numbered(7)), null)).map((page) => page.next)).toEqual([null]);
    expect((await pages(workdaySite(numbered(20)), null)).map((page) => [page.jobs.length, page.next])).toEqual([
        [20, { offset: 20 }],
        [0, null],
    ]);
});

test("each Workday job takes its posting's description as Markdown, and an id unique to its site", async () => {
    const long = `/job/Remote/${"x".repeat(260)}`;
    const [page] = await pages(workdaySite(["/job/Remote/SBE_R1", long]), null);
    expect(page?.jobs[0]).toMatchObject({ ats: "workday", jobId: "acme/Acme_Careers/SBE_R1", company: "Acme", title: "Engineer at /job/Remote/SBE_R1", location: "Remote", url: "https://acme.wd5.myworkdayjobs.com/Acme_Careers/job/Remote/SBE_R1", description: "Build APIs \\& services.", descriptionFormat: "markdown" });
    expect(page?.jobs[1]?.jobId).toBe(
        createHash("sha256")
            .update(`acme/Acme_Careers/${"x".repeat(260)}`)
            .digest("hex"),
    );
});

test("a posting already stored with its description isn't read again: its job comes from the listing with the stored location, and no description, so the stored one stays", async () => {
    const site = workdaySite(["/job/Remote/SBE_R1", "/job/Remote/SBE_R2"]);
    const asked: unknown[] = [];
    const known = async (key: { ats: string; jobId: string }) => (asked.push(key), key.jobId === "acme/Acme_Careers/SBE_R1" ? { location: "Denver, CO" } : null);
    const read = [];
    for await (const page of workday.fetch(PARAMS, { http: site.http, sourceName: "Acme", known }, null)) read.push(page);
    expect([site.gets, asked[0]]).toEqual([[`${BASE}/job/Remote/SBE_R2`], { ats: "workday", jobId: "acme/Acme_Careers/SBE_R1" }]);
    expect(read[0]?.jobs.map((job) => [job.jobId, job.title, job.location, job.description])).toEqual([
        ["acme/Acme_Careers/SBE_R1", "Engineer 0", "Denver, CO", null],
        ["acme/Acme_Careers/SBE_R2", "Engineer at /job/Remote/SBE_R2", "Remote", "Build APIs \\& services."],
    ]);
});

test("a known posting stored without a location keeps the listing's", async () => {
    const site = workdaySite(["/job/Remote/SBE_R1"]);
    const read = [];
    for await (const page of workday.fetch(PARAMS, { http: site.http, sourceName: "Acme", known: async () => ({ location: null }) }, null)) read.push(page);
    expect([site.gets, read[0]?.jobs[0]?.location]).toEqual([[], "Remote"]);
});
