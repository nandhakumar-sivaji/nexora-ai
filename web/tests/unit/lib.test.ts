import { describe, expect, it } from "vitest";
import { describeChanges } from "@/features/activity/activity-feed";
import { fileProblem } from "@/features/documents/upload-dialog";
import { describeDevice } from "@/features/settings/device";
import {
  formatBytes,
  formatDate,
  formatDue,
  initials,
  percent,
  timeAgo,
  todayIn,
} from "@/lib/format";
import { assignableRoles } from "@/lib/labels";
import { safeNext } from "@/lib/org-cookie";

describe("dates", () => {
  it("names a due date by its distance from today", () => {
    const due = (value: string) => formatDue(value, "2026-03-10");
    expect(due("2026-03-10")).toBe("Today");
    expect(due("2026-03-11")).toBe("Tomorrow");
    expect(due("2026-03-09")).toBe("1 day late");
    expect(due("2026-03-01")).toBe("9 days late");
    expect(due("2026-03-14")).toBe("in 4 days");
    expect(due("2026-05-01")).toBe("1 May 2026");
  });

  it("uses the organization's time zone for today", () => {
    const now = new Date("2026-03-10T20:00:00Z");
    expect(todayIn("UTC", now)).toBe("2026-03-10");
    expect(todayIn("Asia/Kolkata", now)).toBe("2026-03-11");
  });

  it("does not shift a calendar date", () => {
    expect(formatDate("2026-01-01")).toBe("1 Jan 2026");
    expect(formatDate(null)).toBe("No date");
  });

  it("shows recent times as an age", () => {
    const now = Date.parse("2026-03-10T12:00:00Z");
    expect(timeAgo("2026-03-10T11:59:50Z", now)).toBe("just now");
    expect(timeAgo("2026-03-10T11:15:00Z", now)).toBe("45m ago");
    expect(timeAgo("2026-03-08T12:00:00Z", now)).toBe("2d ago");
  });
});

it("formats sizes, initials and percentages", () => {
  expect([formatBytes(900), formatBytes(2048), formatBytes(3 * 1024 * 1024)]).toEqual([
    "900 B",
    "2 KB",
    "3.0 MB",
  ]);
  expect([initials("asha maria rao"), initials("Cher"), initials("")]).toEqual(["AR", "C", ""]);
  expect([percent(1, 3), percent(0, 0)]).toEqual([33, 0]);
});

it("only returns to pages on this site after signing in", () => {
  expect(safeNext("/projects?page=2")).toBe("/projects?page=2");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "", null]) {
    expect(safeNext(bad)).toBe("/overview");
  }
});

it("lets only owners give the owner role", () => {
  const roles = (role: "owner" | "admin") => assignableRoles(role).map((item) => item.value);
  expect(roles("owner")).toContain("owner");
  expect(roles("admin")).not.toContain("owner");
});

it("checks a file before it is uploaded", () => {
  const file = (name: string, size = 1) => {
    const result = new File(["x"], name);
    Object.defineProperty(result, "size", { value: size });
    return result;
  };
  expect(fileProblem(undefined)).toBe("Choose a file.");
  expect(fileProblem(file("a.exe"))).toMatch(/Choose a PDF/);
  expect(fileProblem(file("a.pdf", 0))).toMatch(/empty/);
  expect(fileProblem(file("a.pdf", 26 * 1024 * 1024))).toMatch(/up to 25 MB/);
  expect(fileProblem(file("Report.PDF"))).toBeUndefined();
});

it("describes changes and devices in plain words", () => {
  expect(
    describeChanges({
      status: { from: "pending", to: "completed" },
      due_date: { from: null, to: "2026-03-01" },
      assigned_user_id: { from: null, to: "x" },
    }),
  ).toBe("status to Completed, due date to 2026-03-01, assignee");
  const chrome = "Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";
  expect(describeDevice(chrome)).toBe("Chrome on Windows");
  expect(describeDevice(null)).toBe("Unknown device");
});
