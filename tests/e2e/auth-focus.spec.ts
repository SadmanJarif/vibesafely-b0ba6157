import { test, expect, type Page } from "@playwright/test";

// These tests verify that after repeated sign-in / sign-up failures the
// Retry button re-receives focus, and that when Retry is not present the
// first invalid field is focused instead. The Supabase auth endpoints are
// mocked so the tests run offline against the local dev server.

const SUPABASE_TOKEN_RE = /\/auth\/v1\/token(\?|$)/;
const SUPABASE_SIGNUP_RE = /\/auth\/v1\/signup(\?|$)/;

async function stubAuthFailure(page: Page) {
  await page.route(SUPABASE_TOKEN_RE, (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({
        error: "invalid_grant",
        error_description: "Invalid login credentials",
        msg: "Invalid login credentials",
      }),
    }),
  );
  await page.route(SUPABASE_SIGNUP_RE, (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({
        error: "invalid_request",
        msg: "Signup failed",
        error_description: "Signup failed",
      }),
    }),
  );
  // Ensure the initial getSession() call resolves to "no session" fast so
  // the checking skeleton clears.
  await page.route(/\/auth\/v1\/user(\?|$)/, (route) =>
    route.fulfill({ status: 401, contentType: "application/json", body: "{}" }),
  );
}

async function fillCredentials(page: Page, email = "user@example.com", password = "correcthorse1") {
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel("password", { exact: true }).fill(password);
}

function submitButton(page: Page) {
  return page.locator("#auth-form").getByRole("button", { name: /sign in|create account/i });
}

async function submitAndWaitForRetry(page: Page) {
  await submitButton(page).click();
  const retry = page.getByRole("button", { name: /retry/i });
  await expect(retry).toBeVisible();
  return retry;
}

async function focusedTestId(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return "none";
    if (el.id) return `#${el.id}`;
    const label = el.getAttribute("aria-label");
    if (label) return `aria:${label}`;
    const text = (el.textContent || "").trim().slice(0, 40);
    return `${el.tagName.toLowerCase()}:${text}`;
  });
}

test.describe("auth focus recovery", () => {
  test.beforeEach(async ({ page }) => {
    await stubAuthFailure(page);
  });

  test("sign in: focus lands on Retry after the first failure", async ({ page }) => {
    await page.goto("/auth?mode=signin");
    await fillCredentials(page);
    const retry = await submitAndWaitForRetry(page);
    await expect(retry).toBeFocused();
  });

  test("sign in: focus returns to Retry after a repeated failure", async ({ page }) => {
    await page.goto("/auth?mode=signin");
    await fillCredentials(page);

    const retry = await submitAndWaitForRetry(page);
    await expect(retry).toBeFocused();

    // Move focus somewhere else so we can prove focus is restored.
    await page.getByLabel(/email/i).focus();
    await expect(page.getByLabel(/email/i)).toBeFocused();

    // Trigger another failure via the Retry button itself.
    await retry.click();
    await expect(retry).toBeVisible();
    await expect(retry).toBeFocused();

    // And a third failure — the same-message case is the regression path.
    await page.getByLabel(/email/i).focus();
    await retry.click();
    await expect(retry).toBeFocused();
  });

  test("sign up: focus returns to Retry after a repeated failure", async ({ page }) => {
    await page.goto("/auth?mode=signup");
    await fillCredentials(page);

    const retry = await submitAndWaitForRetry(page);
    await expect(retry).toBeFocused();

    await page.getByLabel("password", { exact: true }).focus();
    await retry.click();
    await expect(retry).toBeFocused();
  });

  test("client validation: focus falls back to the first invalid field (email)", async ({ page }) => {
    await page.goto("/auth?mode=signin");
    // Fill an invalid email + valid password so browser-native `required`
    // passes, but our zod validation rejects. Client-side validation
    // short-circuits and no Retry is rendered, so focus should go to the
    // first invalid field (email).
    await page.getByLabel(/email/i).fill("not-an-email");
    await page.getByLabel("password", { exact: true }).fill("correcthorse1");
    await submitButton(page).click();
    await expect(page.getByRole("button", { name: /retry/i })).toHaveCount(0);
    await expect(page.getByLabel(/email/i)).toBeFocused();
    expect(await focusedTestId(page)).toBe("#email");
  });

  test("client validation: focus falls back to password when email is valid", async ({ page }) => {
    await page.goto("/auth?mode=signin");
    await page.getByLabel(/email/i).fill("user@example.com");
    // Password over the 72-char zod max — passes native required/minLength
    // but fails our client-side validator. First invalid field is password.
    await page.getByLabel("password", { exact: true }).fill("a".repeat(80));
    // Submit programmatically so click focus on the button doesn't compete
    // with the intended focus target under test.
    await page.evaluate(() =>
      (document.getElementById("auth-form") as HTMLFormElement)?.requestSubmit(),
    );
    await expect(page.getByRole("button", { name: /retry/i })).toHaveCount(0);
    await expect(page.getByLabel("password", { exact: true })).toBeFocused();
  });
});