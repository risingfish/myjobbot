import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, expect, test } from "vitest";
import { nodeFetch } from "../../src/http/nodeFetch.js";

let server: Server;
let base: string;

const ROUTES: Record<string, (request: IncomingMessage, body: string, response: ServerResponse) => void> = {
    "/echo": (request, body, response) => response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ method: request.method, type: request.headers["content-type"], body })),
    "/gzip": (_request, _body, response) => response.writeHead(200, { "content-encoding": "gzip", "set-cookie": ["a=1", "b=2"] }).end(gzipSync("squeezed")),
    "/moved": (_request, _body, response) => response.writeHead(303, { location: "/echo" }).end(),
    "/empty": (_request, _body, response) => response.writeHead(204).end(),
};

beforeAll(async () => {
    server = createServer((request, response) => {
        let body = "";
        request.on("data", (chunk: Buffer) => (body += chunk.toString()));
        request.on("end", () => (ROUTES[request.url ?? ""] ?? ((_q, _b, r) => r.writeHead(404).end()))(request, body, response));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

test("a request is sent with its method, headers and body, and a compressed answer arrives decompressed with every header kept", async () => {
    const echoed = await nodeFetch(`${base}/echo`, { method: "POST", headers: { "content-type": "application/json" }, body: '{"a":1}' });
    expect(await echoed.json()).toEqual({ method: "POST", type: "application/json", body: '{"a":1}' });
    const squeezed = await nodeFetch(`${base}/gzip`);
    expect([await squeezed.text(), squeezed.headers.getSetCookie()]).toEqual(["squeezed", ["a=1", "b=2"]]);
});

test("a redirect is followed unless the request asks for it back, and an answer with no content has no body", async () => {
    const followed = await nodeFetch(`${base}/moved`, { method: "POST", body: "{}" });
    expect(await followed.json()).toEqual({ method: "GET", body: "" });
    const manual = await nodeFetch(`${base}/moved`, { redirect: "manual" });
    expect([manual.status, manual.headers.get("location")]).toEqual([303, "/echo"]);
    const empty = await nodeFetch(`${base}/empty`);
    expect([empty.status, empty.body, (await nodeFetch(`${base}/nowhere`)).status]).toEqual([204, null, 404]);
});

test("a request that can't be answered, or takes longer than its signal allows, fails", async () => {
    await expect(nodeFetch("http://127.0.0.1:1/")).rejects.toThrow();
    await expect(nodeFetch(`${base}/echo`, { signal: AbortSignal.abort() })).rejects.toThrow();
});
