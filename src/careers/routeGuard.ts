import type { Route } from "playwright-core";

type RouteHandler = (route: Route) => Promise<void>;

/** Wraps a browser route handler so a request it fails to pass on is aborted, since a rejection there reaches nothing that catches it and stops the process. */
export function abortingOnFailure(handle: RouteHandler): RouteHandler {
    return (route) => handle(route).catch(() => route.abort("failed").catch(() => undefined));
}
