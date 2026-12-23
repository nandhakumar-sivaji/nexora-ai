import { accessTokenFor, backendUrl, clientHeaders, forgetAccessToken } from "@/lib/backend";
import { ApiError } from "@/lib/errors";
import { readRefreshToken } from "@/lib/session";

/**
 * Forwards browser requests to the API and adds the access token on the server,
 * so no token is ever available to JavaScript in the browser.
 */

// These return tokens or belong to our server actions.
const NOT_FORWARDED = /^\/auth\/(login|register|refresh|oidc|logout)$/;
const FORWARDED_RESPONSE_HEADERS = [
  "content-type",
  "content-disposition",
  "content-length",
  "x-request-id",
];

function failure(status: number, code: string, message: string) {
  return Response.json({ error: { code, message, fields: {} } }, { status });
}

async function forward(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/backend/, "");
  if (NOT_FORWARDED.test(path) || path.includes("..")) {
    return failure(404, "not_found", "Not found.");
  }
  const changesData = request.method !== "GET";
  if (changesData) {
    // Defense against cross-site requests, on top of the SameSite cookie.
    const origin = request.headers.get("origin");
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    if (!origin || new URL(origin).host !== host) {
      return failure(403, "bad_origin", "This request came from another site.");
    }
  }

  const refreshToken = await readRefreshToken(request.headers);
  if (!refreshToken) return failure(401, "unauthorized", "Please log in.");

  try {
    const headers = new Headers(clientHeaders(request.headers));
    headers.set("Authorization", `Bearer ${await accessTokenFor(refreshToken)}`);
    for (const name of ["content-type", "x-organization-id"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const response = await fetch(backendUrl(path) + url.search, {
      method: request.method,
      headers,
      body: changesData ? request.body : undefined,
      cache: "no-store",
      redirect: "manual",
      signal: request.signal,
      // Required by Node.js to stream uploads instead of buffering them.
      ...(changesData ? { duplex: "half" } : {}),
    } as RequestInit);
    if (response.status === 401) forgetAccessToken(refreshToken);

    const responseHeaders = new Headers({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    for (const name of FORWARDED_RESPONSE_HEADERS) {
      const value = response.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  } catch (error) {
    if (error instanceof ApiError) return failure(error.status, error.code, error.message);
    return failure(
      502,
      "unreachable",
      "The server is not reachable. Please try again in a moment.",
    );
  }
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
