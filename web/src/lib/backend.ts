import "server-only";
import { headers } from "next/headers";
import { ApiError, toApiError } from "@/lib/errors";
import type { AuthResult } from "@/types/api";

const API_URL = process.env.API_URL ?? "http://127.0.0.1:8000";

export function backendUrl(path: string): string {
  return `${API_URL}/api/v1${path}`;
}

/** Headers that tell the API who the real client is. */
export function clientHeaders(incoming: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  for (const name of ["user-agent", "x-forwarded-for"]) {
    const value = incoming.get(name);
    if (value) result[name] = value;
  }
  return result;
}

/** Call the API from the server. Throws ApiError with a message that is safe to show. */
export async function backend<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string } = {},
): Promise<T> {
  const init: RequestInit = {
    method: options.method ?? (options.body === undefined ? "GET" : "POST"),
    headers: {
      ...clientHeaders(await headers()),
      ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: "no-store",
  };
  let response: Response;
  try {
    response = await fetch(backendUrl(path), init);
  } catch {
    throw new ApiError(503, "The server is not reachable. Please try again in a moment.");
  }
  if (!response.ok) throw await toApiError(response);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

type CachedToken = { token: string; expiresAt: number };

// Access tokens stay in server memory: the browser only holds an encrypted cookie.
const cache = new Map<string, Promise<CachedToken>>();
const REFRESH_EARLY_MS = 30_000;

/** Exchange the session's refresh token for a short-lived access token. */
export async function accessTokenFor(refreshToken: string): Promise<string> {
  const known = cache.get(refreshToken);
  if (known) {
    const entry = await known.catch(() => null);
    if (entry && entry.expiresAt - REFRESH_EARLY_MS > Date.now()) return entry.token;
    // Another request may have started a refresh while this one was waiting.
    if (cache.get(refreshToken) === known) cache.delete(refreshToken);
  }
  let pending = cache.get(refreshToken);
  if (!pending) {
    if (cache.size > 5_000) cache.clear();
    pending = backend<AuthResult>("/auth/refresh", { body: { refresh_token: refreshToken } }).then(
      (result) => ({
        token: result.access_token,
        expiresAt: Date.parse(result.access_token_expires_at),
      }),
    );
    cache.set(refreshToken, pending);
    pending.catch(() => cache.delete(refreshToken));
  }
  return (await pending).token;
}

export function forgetAccessToken(refreshToken: string): void {
  cache.delete(refreshToken);
}
