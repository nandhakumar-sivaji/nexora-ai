import { expect, it, vi } from "vitest";
import { createApiClient } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";

function respond(status: number, body?: unknown) {
  return vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(body === undefined ? null : JSON.stringify(body), { status }));
}

it("names the organization and leaves out empty filters", async () => {
  const fetch = respond(200, { items: [] });
  await createApiClient("org-1").get("/customers", {
    search: "a b",
    status: undefined,
    archived: false,
  });
  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe("/api/backend/customers?search=a+b");
  expect(init?.headers).toMatchObject({ "X-Organization-Id": "org-1" });
});

it("does not set a content type for uploads, so the browser adds the boundary", async () => {
  const fetch = respond(201, {});
  await createApiClient("org-1").post("/documents", new FormData());
  expect(fetch.mock.calls[0]![1]?.headers).not.toHaveProperty("Content-Type");
});

it("turns failures into readable errors", async () => {
  respond(422, {
    error: { code: "invalid", message: "Check the form.", fields: { name: "Enter a name." } },
  });
  const failure = await createApiClient("org-1")
    .post("/projects", {})
    .catch((error) => error);
  expect(failure).toBeInstanceOf(ApiError);
  expect(failure).toMatchObject({ status: 422, message: "Check the form." });

  vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
  await expect(createApiClient("org-1").get("/projects")).rejects.toThrow(/offline/);
});
