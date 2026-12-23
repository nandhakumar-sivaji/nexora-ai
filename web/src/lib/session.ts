import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getToken } from "next-auth/jwt";
import { accessTokenFor, backend } from "@/lib/backend";
import { ApiError } from "@/lib/errors";
import type { Me } from "@/types/api";

/** Read the refresh token from the encrypted session cookie. */
export async function readRefreshToken(incoming: Headers): Promise<string | null> {
  const token = await getToken({
    req: { headers: incoming },
    secret: process.env.AUTH_SECRET,
    secureCookie: process.env.AUTH_URL?.startsWith("https://"),
  });
  return typeof token?.refreshToken === "string" ? token.refreshToken : null;
}

/** The logged-in user, or null when there is no working session. */
export const getMe = cache(async (): Promise<Me | null> => {
  const refreshToken = await readRefreshToken(await headers());
  if (!refreshToken) return null;
  try {
    return await backend<Me>("/auth/me", { token: await accessTokenFor(refreshToken) });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
});

export async function requireMe(): Promise<Me> {
  return (await getMe()) ?? redirect("/login?expired=1");
}
