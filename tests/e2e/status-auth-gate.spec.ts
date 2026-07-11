import { test, expect } from "@playwright/test";

// Smoke test: /status is a protected route. Hitting it unauthenticated
// must redirect to /auth and never render the diagnostics UI (which
// would imply the auth gate is broken).

test("unauthenticated /status redirects to /auth", async ({ page }) => {
  // Guarantee no session — force Supabase user lookup to 401.
  await page.route(/\/auth\/v1\/user(\?|$)/, (route) =>
    route.fulfill({ status: 401, contentType: "application/json", body: "{}" }),
  );

  await page.goto("/status");
  await page.waitForURL(/\/auth(\?|$)/, { timeout: 10_000 });

  expect(new URL(page.url()).pathname).toBe("/auth");
  // The diagnostics heading must not appear on the auth screen.
  await expect(page.getByRole("heading", { name: "Scan status" })).toHaveCount(0);
});