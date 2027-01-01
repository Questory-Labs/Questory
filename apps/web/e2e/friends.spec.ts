import { expect, test } from "@playwright/test";
import { mockAuthedApi } from "./helpers";
import { createSocialMock } from "./social-mock";

test.describe("friends", () => {
  test("adds a friend from a pasted link", async ({ page }) => {
    const social = createSocialMock();
    await mockAuthedApi(page, social.handle);
    await page.goto("/friends");
    await page.getByRole("button", { name: "Add friend" }).click();
    await expect(page.getByText("7KM4X-Q2WRT")).toBeVisible();
    await page
      .getByLabel("Have a friend's code or link?")
      .fill("https://questory.example/u/h9dpa-3vne6");
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText("Request sent.")).toBeVisible();
    expect(social.sent).toEqual([{ code: "H9DPA3VNE6" }]);
  });

  test("accepts a request and opens the new friend's profile", async ({ page }) => {
    const social = createSocialMock();
    await mockAuthedApi(page, social.handle);
    await page.goto("/friends");
    await page.getByRole("button", { name: "Accept Noor" }).click();
    await page.getByRole("link", { name: "Noor's profile" }).click();
    await expect(page).toHaveURL(/\/friends\/profile\/noor$/);
    await expect(page.getByRole("heading", { name: "Noor", level: 1 })).toBeVisible();
    await expect(page.getByText("612 hours in the past year")).toBeVisible();
  });

  test("keeps a privacy choice after a reload", async ({ page }) => {
    const social = createSocialMock();
    await mockAuthedApi(page, social.handle);
    await page.goto("/settings/profile");
    const onlyMe = page.getByRole("radio", { name: "Games: Only me" });
    const saved = page.waitForResponse(
      (res) => res.url().endsWith("/v1/privacy") && res.request().method() === "PATCH",
    );
    await onlyMe.click();
    await saved;
    await page.reload();
    await expect(onlyMe).toBeChecked();
  });
});
