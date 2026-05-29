import { expect, test, type Page, type APIRequestContext } from "@playwright/test";

const adminUsername = process.env.MANAGER_ADMIN_USERNAME || "admin";
const adminPassword = process.env.MANAGER_ADMIN_PASSWORD || "password";

async function loginViaApi(request: APIRequestContext): Promise<string> {
  const response = await request.post("/api/auth/login", {
    data: {
      username: adminUsername,
      password: adminPassword,
    },
  });

  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  const token = body?.data?.access_token;
  expect(token).toEqual(expect.any(String));
  return token;
}

async function deleteHealthCheckIfPresent(request: APIRequestContext, id: string): Promise<void> {
  const token = await loginViaApi(request);
  const response = await request.delete(`/api/health-checks/${id}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  expect([200, 204, 404]).toContain(response.status());
}

function collectBrowserErrors(page: Page): string[] {
  const errors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });

  page.on("pageerror", (error) => {
    errors.push(error.message);
  });

  return errors;
}

async function loginThroughUi(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();

  await page.getByPlaceholder("Username").fill(adminUsername);
  await page.getByPlaceholder("Password").fill(adminPassword);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("heading", { name: /Welcome,/ })).toBeVisible();
}

test.describe("Manager browser workflows", () => {
  test("admin can sign in and navigate authenticated pages", async ({ page }) => {
    const browserErrors = collectBrowserErrors(page);

    await loginThroughUi(page);

    await page.goto("/missions");
    await expect(page.getByRole("heading", { name: "Your Missions" })).toBeVisible();

    await page.goto("/settings?section=health-checks");
    await expect(page.getByRole("heading", { name: "User Settings" })).toBeVisible();
    await expect(page.getByText("Health Check Repository").first()).toBeVisible();

    await page.goto("/active-mission");
    await expect(page).toHaveURL(/\/active-mission/);
    expect(browserErrors).toEqual([]);
  });

  test("admin can create and delete a rules-based health check through the UI", async ({ page, request }) => {
    const id = `pw_health_${Date.now()}`;
    const prettyName = `Playwright Health ${Date.now()}`;

    await deleteHealthCheckIfPresent(request, id);
    const browserErrors = collectBrowserErrors(page);
    await loginThroughUi(page);

    await page.goto("/settings?section=health-checks");
    await expect(page.getByText("Health Check Repository").first()).toBeVisible();

    await page
      .getByRole("button", { name: /Add Health Check/ })
      .first()
      .click();
    await expect(page.getByRole("heading", { name: "Add Health Check" })).toBeVisible();

    await page.getByPlaceholder("health_check_id").fill(id);
    await page.getByPlaceholder("Display name for the health check").fill(prettyName);
    await page
      .getByPlaceholder("Detailed description of what this health check monitors")
      .fill("Created by Playwright.");
    await page.getByPlaceholder("sensor_id").fill("sensor_alpha");
    await page.getByPlaceholder("field_id").fill("temperature");
    await page.getByPlaceholder("Comparison value").fill("100");
    await page.getByRole("button", { name: "Create Health Check" }).click();

    await expect(page.getByText(prettyName)).toBeVisible();
    await expect(page.getByText(`ID: ${id}`)).toBeVisible();

    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("delete this health check");
      await dialog.accept();
    });

    await page
      .locator("div", { hasText: `ID: ${id}` })
      .getByTitle("Delete health check")
      .click();
    await expect(page.getByText(prettyName)).toBeHidden();

    await deleteHealthCheckIfPresent(request, id);
    expect(browserErrors).toEqual([]);
  });
});
