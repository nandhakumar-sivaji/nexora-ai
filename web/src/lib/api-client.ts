import { ApiError, toApiError } from "@/lib/errors";

type Params = Record<string, string | number | boolean | null | undefined>;

/** Browser client for the API. Every request names the organization it belongs to. */
export function createApiClient(organizationId: string | null) {
  async function send<T>(method: string, path: string, body?: unknown, params?: Params) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params ?? {})) {
      if (value !== undefined && value !== null && value !== "" && value !== false) {
        query.set(key, String(value));
      }
    }
    const isForm = body instanceof FormData;
    let response: Response;
    try {
      response = await fetch(`/api/backend${path}${query.size ? `?${query}` : ""}`, {
        method,
        headers: {
          ...(organizationId ? { "X-Organization-Id": organizationId } : {}),
          ...(body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
        },
        body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, "You appear to be offline. Check your connection and try again.");
    }
    if (response.status === 401) {
      const next = window.location.pathname + window.location.search;
      window.location.assign(`/login?expired=1&next=${encodeURIComponent(next)}`);
    }
    if (!response.ok) throw await toApiError(response);
    return (response.status === 204 ? undefined : await response.json()) as T;
  }

  return {
    get: <T>(path: string, params?: Params) => send<T>("GET", path, undefined, params),
    post: <T = void>(path: string, body?: unknown) => send<T>("POST", path, body),
    put: <T = void>(path: string, body?: unknown) => send<T>("PUT", path, body),
    patch: <T = void>(path: string, body?: unknown) => send<T>("PATCH", path, body),
    delete: <T = void>(path: string) => send<T>("DELETE", path),
    download: async (path: string, filename: string) => {
      const response = await fetch(`/api/backend${path}`, {
        headers: organizationId ? { "X-Organization-Id": organizationId } : {},
      });
      if (!response.ok) throw await toApiError(response);
      const url = URL.createObjectURL(await response.blob());
      const link = Object.assign(document.createElement("a"), { href: url, download: filename });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
