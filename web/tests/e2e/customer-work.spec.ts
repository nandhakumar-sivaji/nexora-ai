import {
  choose,
  createCustomer,
  expect,
  inDays,
  newAccount,
  pick,
  register,
  test,
} from "./helpers";

test("a customer goes from first contact to finished work", async ({ page }) => {
  await register(page, newAccount("Asha Rao", "Northwind Demo"));
  await createCustomer(page, "Blue Harbor");

  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Company").fill("Blue Harbor Ltd");
  await choose(page, "Status", "Active");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Customer saved")).toBeVisible();

  await page.getByRole("tab", { name: "Projects" }).click();
  await page.getByRole("button", { name: "New project" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill("Website relaunch");
  await dialog.getByLabel(/^Deadline/).fill(inDays(30));
  await dialog.getByRole("checkbox", { name: "Asha Rao" }).check();
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("link", { name: "Website relaunch" }).click();
  await expect(page.getByRole("heading", { name: "Website relaunch", level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "New commitment" }).click();
  await dialog.getByLabel("What was agreed").fill("Send the first draft");
  await dialog.getByLabel(/^Due date/).fill(inDays(-2));
  await choose(page, "Priority", "High");
  await dialog.getByRole("button", { name: "Create commitment" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Send the first draft" })).toBeVisible();

  await page.getByRole("tab", { name: "Documents" }).click();
  await page.getByRole("button", { name: "Upload" }).click();
  await dialog.getByLabel("File", { exact: true }).setInputFiles({
    name: "virus.exe",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("MZ"),
  });
  await expect(dialog.getByText("Choose a PDF, DOCX, TXT or MD file.")).toBeVisible();
  await dialog.getByLabel("File", { exact: true }).setInputFiles({
    name: "brief.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Brief\n\nRelaunch the website."),
  });
  await dialog.getByRole("button", { name: "Upload" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "brief", exact: true }).click();
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  expect((await download).suggestedFilename()).toBe("brief.md");
  await page.keyboard.press("Escape");

  await page.goto("/overview");
  await expect(page.getByRole("definition").first()).toHaveText("1");
  await page.getByRole("checkbox", { name: "Complete Send the first draft" }).click();
  await expect(page.getByText("Commitment completed")).toBeVisible();
  await expect(page.getByRole("definition").first()).toHaveText("0");
  await expect(page.getByText("Nothing due")).toBeVisible();

  await page.keyboard.press("Control+k");
  await page.getByPlaceholder(/^Search customers/).fill("blue");
  await page.getByRole("option", { name: /Blue Harbor/ }).click();
  await expect(page).toHaveURL(/\/customers\//);
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText("Customer archived")).toBeVisible();
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Restore" }).click();
  await expect(page.getByText("Customer restored")).toBeVisible();
});

test("a commitment can be linked, edited and deleted from its own page", async ({ page }) => {
  await register(page, newAccount("Ravi Shah", "Linking Demo"));
  await createCustomer(page, "Green Field");
  await page.goto("/commitments");
  await page.getByRole("button", { name: "New commitment" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New commitment" });
  await dialog.getByRole("button", { name: "Create commitment" }).click();
  await expect(dialog.getByText("Enter what was agreed.")).toBeVisible();
  await dialog.getByLabel("What was agreed").fill("Share the price list");
  await pick(page, "Customer", "Green Field");
  await dialog.getByRole("button", { name: "Create commitment" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Share the price list" }).click();
  const panel = page.getByRole("dialog", { name: "Share the price list" });
  await expect(panel.getByRole("link", { name: "Green Field" })).toBeVisible();
  await panel.getByRole("button", { name: "Edit" }).click();
  const edit = page.getByRole("dialog", { name: "Edit commitment" });
  await edit.getByLabel("What was agreed").fill("Share the new price list");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Commitment saved")).toBeVisible();
  const renamed = page.getByRole("dialog", { name: "Share the new price list" });
  await renamed.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Nothing open")).toBeVisible();
});
