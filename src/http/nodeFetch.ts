import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { pipeline, Readable, type Transform } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { redirected } from "./redirect.js";

const MAX_REDIRECTS = 20;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);
const ACCEPTED_ENCODINGS = "gzip, deflate, br";
const DECODERS: Record<string, () => Transform> = { gzip: createGunzip, "x-gzip": createGunzip, deflate: createInflate, br: createBrotliDecompress };

/** Sends a request through Node's own http and https modules, which Cloudflare lets through to job boards such as Workday where Node's built-in fetch is turned away. */
export async function nodeFetch(url: string, init: RequestInit = {}): Promise<Response> {
    let target = { url, init };
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
        const response = await send(target.url, target.init);
        const location = response.headers.get("location");
        if (target.init.redirect === "manual" || !REDIRECT_STATUSES.has(response.status) || location === null) return response;
        await response.body?.cancel();
        target = { url: new URL(location, target.url).href, init: redirected(target.init, response.status) };
    }
    throw new TypeError(`${url} was redirected more than ${MAX_REDIRECTS} times`);
}

/** Sends one request and gives its answer as a fetch Response whose body streams as it arrives. */
function send(url: string, init: RequestInit): Promise<Response> {
    const target = new URL(url);
    const body = bodyText(init.body);
    const options = { method: init.method ?? "GET", headers: outgoingHeaders(init.headers, body), signal: init.signal ?? undefined };
    return new Promise((resolve, reject) => {
        const sent = (target.protocol === "http:" ? httpRequest : httpsRequest)(target, options, (answer) => {
            try {
                resolve(toResponse(answer));
            } catch (error) {
                answer.destroy();
                reject(error);
            }
        });
        sent.on("error", reject);
        sent.end(body);
    });
}

/** Gives a request body as text, the only kind this app sends. */
function bodyText(body: RequestInit["body"]): string | undefined {
    if (body === undefined || body === null) return undefined;
    if (typeof body !== "string") throw new TypeError("only text request bodies are supported");
    return body;
}

/** Gives the request's headers with the body's length and the encodings an answer may be compressed with. */
function outgoingHeaders(headers: HeadersInit | undefined, body: string | undefined): Record<string, string> {
    const merged = new Headers(headers);
    if (!merged.has("accept-encoding")) merged.set("accept-encoding", ACCEPTED_ENCODINGS);
    if (body !== undefined) merged.set("content-length", String(Buffer.byteLength(body)));
    return Object.fromEntries(merged);
}

/** Turns Node's answer into a fetch Response, its body decompressed. */
function toResponse(answer: IncomingMessage): Response {
    const init = { status: answer.statusCode ?? 0, statusText: answer.statusMessage ?? "", headers: answerHeaders(answer) };
    if (NULL_BODY_STATUSES.has(init.status)) {
        answer.resume();
        return new Response(null, init);
    }
    return new Response(Readable.toWeb(decoded(answer)) as ReadableStream<Uint8Array>, init);
}

/** Gives an answer's headers, keeping every value of a repeated one. */
function answerHeaders(answer: IncomingMessage): Headers {
    const headers = new Headers();
    for (const [name, value] of Object.entries(answer.headers)) {
        for (const one of [value ?? []].flat()) headers.append(name, one);
    }
    return headers;
}

/** Gives the answer's body decompressed by its content encoding, or as sent when it names none this app asked for. */
function decoded(answer: IncomingMessage): Readable {
    const decoder = DECODERS[String(answer.headers["content-encoding"] ?? "").trim().toLowerCase()];
    if (decoder === undefined) return answer;
    return pipeline(answer, decoder(), () => undefined);
}
