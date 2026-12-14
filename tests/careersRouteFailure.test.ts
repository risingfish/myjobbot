import type { Route } from "playwright-core";
import { expect, test } from "vitest";
import { abortingOnFailure } from "../src/careers/routeGuard.js";

function route(aborts: string[], abortFails = false) {
    const abort = async (code: string) => {
        aborts.push(code);
        if (abortFails) throw new Error("Route is already handled!");
    };
    return { abort } as unknown as Route;
}

const unreachable = () => Promise.reject(new Error("connect ENETUNREACH 2600::1:443"));

test("a request the browser can't reach is aborted as failed, instead of rejecting where nothing catches it", async () => {
    const aborts: string[] = [];
    await expect(abortingOnFailure(unreachable)(route(aborts))).resolves.toBeUndefined();
    expect(aborts).toEqual(["failed"]);
});

test("a request passed on is left alone, and a failure aborting a route that is already gone is let go", async () => {
    const aborts: string[] = [];
    await abortingOnFailure(async () => undefined)(route(aborts));
    await expect(abortingOnFailure(unreachable)(route([], true))).resolves.toBeUndefined();
    expect(aborts).toEqual([]);
});
