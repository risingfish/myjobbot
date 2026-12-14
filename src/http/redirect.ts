/** Gives the request a followed redirect makes, which is a GET without a body after a 303, or after a 301 or 302 answering a POST, as fetch does. */
export function redirected(init: RequestInit, status: number): RequestInit {
    const toGet = status === 303 || ((status === 301 || status === 302) && init.method === "POST");
    return toGet ? { ...init, method: "GET", body: undefined } : init;
}
