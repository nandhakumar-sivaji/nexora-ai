/** Remembers the last organization. It is a preference: the API checks membership itself. */
export const ORG_COOKIE = "nexora_org";

export function rememberOrganization(id: string) {
  document.cookie = `${ORG_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
}

/** Accept only paths on this site as a place to go after signing in. */
export function safeNext(value: string | null | undefined): string {
  return value && /^\/(?![/\\])/.test(value) ? value : "/overview";
}
