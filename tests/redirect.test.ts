import { expect, test } from "vitest";
import { redirected } from "../src/http/redirect.js";

test("a followed redirect turns into a GET without a body after a 303, or after a 301 or 302 answering a POST, and otherwise repeats the request", () => {
    const post = { method: "POST", body: "{}" };
    expect([303, 301, 302].map((status) => redirected(post, status))).toEqual(Array(3).fill({ method: "GET", body: undefined }));
    expect([307, 308].map((status) => redirected(post, status))).toEqual([post, post]);
    expect(redirected({ method: "GET" }, 301)).toEqual({ method: "GET" });
});
