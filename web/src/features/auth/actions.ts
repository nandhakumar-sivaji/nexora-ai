"use server";

import { headers } from "next/headers";
import { signIn, signOut } from "@/auth";
import { accessTokenFor, backend, forgetAccessToken } from "@/lib/backend";
import { ApiError } from "@/lib/errors";
import { readRefreshToken } from "@/lib/session";
import type { AuthResult, InvitationPreview } from "@/types/api";

export type ActionError = { message: string; code: string; fields: Record<string, string> };
export type ActionResult<T = undefined> = { data: T; error?: never } | { error: ActionError };

async function attempt<T>(action: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { data: await action() };
  } catch (error) {
    if (error instanceof ApiError) {
      return { error: { message: error.message, code: error.code, fields: error.fields } };
    }
    throw error;
  }
}

async function startSession(result: AuthResult): Promise<undefined> {
  await signIn("credentials", {
    access_token: result.access_token,
    refresh_token: result.refresh_token,
    redirect: false,
  });
}

export async function login(input: { email: string; password: string }) {
  return attempt(async () =>
    startSession(await backend<AuthResult>("/auth/login", { body: input })),
  );
}

export async function register(input: {
  full_name: string;
  email: string;
  password: string;
  organization_name?: string;
  timezone: string;
}) {
  return attempt(async () =>
    startSession(await backend<AuthResult>("/auth/register", { body: input })),
  );
}

export async function loginWithSso(next: string) {
  await signIn("sso", { redirectTo: next.startsWith("/") && !next.startsWith("//") ? next : "/" });
}

export async function logout() {
  const refreshToken = await readRefreshToken(await headers());
  if (refreshToken) {
    try {
      await backend("/auth/logout", { method: "POST", token: await accessTokenFor(refreshToken) });
    } catch (error) {
      // The session is already over, or the API is down: still log out of this browser.
      if (!(error instanceof ApiError)) throw error;
    }
    forgetAccessToken(refreshToken);
  }
  await signOut({ redirectTo: "/login" });
}

export async function requestPasswordReset(input: { email: string }) {
  return attempt(() => backend<{ message: string }>("/auth/forgot-password", { body: input }));
}

export async function resetPassword(input: { token: string; password: string }) {
  return attempt(() => backend<{ message: string }>("/auth/reset-password", { body: input }));
}

export async function verifyEmail(token: string) {
  return attempt(() => backend<{ message: string }>("/auth/verify-email", { body: { token } }));
}

export async function previewInvitation(token: string) {
  return attempt(() => backend<InvitationPreview>("/invitations/preview", { body: { token } }));
}

export async function acceptInvitation(token: string) {
  return attempt(async () => {
    const refreshToken = await readRefreshToken(await headers());
    if (!refreshToken) throw new ApiError(401, "Please log in.", "unauthorized");
    return backend<{ organization_id: string }>("/invitations/accept", {
      body: { token },
      token: await accessTokenFor(refreshToken),
    });
  });
}

export async function createOrganization(input: { name: string; timezone: string }) {
  return attempt(async () => {
    const refreshToken = await readRefreshToken(await headers());
    if (!refreshToken) throw new ApiError(401, "Please log in.", "unauthorized");
    return backend<{ id: string }>("/organizations", {
      body: input,
      token: await accessTokenFor(refreshToken),
    });
  });
}
