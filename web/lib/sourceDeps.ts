import { systemLookup } from "../../src/careers/fetchPage.js";
import { systemClock } from "../../src/http/clock.js";
import { HttpClient } from "../../src/http/client.js";
import { nodeFetch } from "../../src/http/nodeFetch.js";
import { sourceHttp } from "../../src/sources/sourceHttp.js";
import type { SaveSourceDeps } from "../../src/web/saveSource.js";
import { scheduledElsewhere } from "../../src/web/sourceRules.js";
import { sourceConfig } from "./fileConfig.js";
import { metNeeds } from "./sourceNeeds.js";
import { getStores } from "./uiState.js";

/** Gives saving a source what it needs: the owner's sources, what the rules check against, and a test fetch through the same network-checked client a run uses. */
export async function sourceDeps(): Promise<SaveSourceDeps> {
    const { stores } = await getStores();
    const { http, jsearch } = sourceConfig();
    const client = new HttpClient({ config: http, clock: systemClock, fetchFn: nodeFetch, random: Math.random }).withoutRedirects();
    const apiKey = process.env.JSEARCH_API_KEY ?? "";
    const access = apiKey === "" ? {} : { jsearch: { apiKey, settings: jsearch } };
    return { store: stores.sources, facts: { limits: jsearch, met: await metNeeds(stores), elsewhere: scheduledElsewhere(await stores.sourcePlans.sourcesOnForAll(), stores.userId) }, test: { http: sourceHttp({ http: client, lookup: systemLookup }), access, apiCalls: stores.apiCalls }, now: () => new Date() };
}
