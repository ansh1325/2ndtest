import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("ConsentPulse Live Production E2E & Accessibility", () => {
  test("passes WCAG AA, unique titles, zero console errors & zero 5xx across core and pSEO pages", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const serverErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("response", (res) => {
      if (res.status() >= 500) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    const routes = [
      "/",
      "/pricing",
      "/integrations",
      "/compare/cookiebot-alternative",
      "/tools/consent-mode-v2-checker",
      "/for/ppc-agencies",
      "/login",
      "/signup",
    ];

    const seenTitles = new Set<string>();
    for (const route of routes) {
      await page.goto(route, { waitUntil: "load" });
      const title = await page.title();
      expect(title.length).toBeGreaterThan(5);
      seenTitles.add(title);

      const axeResults = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();
      expect(axeResults.violations, `WCAG violations on ${route}`).toEqual([]);
    }

    expect(seenTitles.size).toBe(routes.length);
    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("blocks SSRF localhost input cleanly in UI and completes signup -> dashboard -> site quota -> logout flow", async ({
    page,
  }) => {
    const serverErrors: string[] = [];
    page.on("response", (res) => {
      if (res.status() >= 500) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Test SSRF block via public scanner UI
    await page.goto("/", { waitUntil: "load" });
    await page.fill("#scanner-url-input", "http://127.0.0.1:3000/");
    await page.click('button:has-text("Run Live Audit")');
    await expect(page.locator('#scanner [role="alert"]')).toContainText(/blocked|Private|loopback|Non-standard/i);

    // 1b. Test real live diagnostic -> shareable /r/[slug] report + WCAG AA on report route
    await page.fill("#scanner-url-input", "https://example.com");
    await page.click('button:has-text("Run Live Audit")');
    await expect(page.locator("text=Shareable Report")).toBeVisible({ timeout: 15000 });
    await page.click('a:has-text("Shareable Report")');
    await page.waitForURL("**/r/**");
    await expect(page.locator("h1")).toContainText("example.com");
    const reportAxe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(reportAxe.violations).toEqual([]);

    // 2. Test full signup -> dashboard -> site creation -> quota check -> sign out -> accessibility on dashboard
    const uniqueEmail = `e2e-${Date.now()}@consentpulse-test.example`;
    await page.goto("/signup", { waitUntil: "load" });
    await page.fill("#auth-name", "E2E Agency Lead");
    await page.fill("#auth-workspace", "E2E Test Studio");
    await page.fill("#auth-email", uniqueEmail);
    await page.fill("#auth-password", "StrongPassw0rd!2026");
    await page.click('button:has-text("Create Workspace")');

    await page.waitForURL("**/dashboard");
    await expect(page.locator("h1")).toContainText("E2E Test Studio");
    await expect(page.locator("text=14-DAY FREE TRIAL")).toBeVisible();

    const dashAxe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(dashAxe.violations).toEqual([]);

    // Verify 14-day trial permits 5 monitored domains and blocks the 6th atomically
    for (let i = 1; i <= 5; i++) {
      await page.fill("#site-name", `Client ${i}`);
      await page.fill("#site-url", `https://client${i}.example.com`);
      await page.click('button:has-text("Add Domain")');
      await expect(page.locator("table")).toContainText(`client${i}.example.com`);
    }

    await page.fill("#site-name", "Client Overflow");
    await page.fill("#site-url", "https://overflow.example.com");
    await page.click('button:has-text("Add Domain")');
    await expect(page.locator('main [role="alert"]:not(#__next-route-announcer__)')).toContainText(/quota reached/i);

    // Replace Client 1 URL with reachable example.com via create/delete? Or scan Client 1 and check interactive showcase on /
    await page.click('button[aria-label="Remove client1.example.com"]');
    await expect(page.locator("table")).not.toContainText("client1.example.com");

    await page.fill("#site-name", "Client Live Example");
    await page.fill("#site-url", "https://example.com");
    await page.click('button:has-text("Add Domain")');
    await expect(page.locator("table")).toContainText("example.com");

    // Run live Scan Now on monitored example.com row
    await page.locator('tr:has-text("Client Live Example") button:has-text("Scan Now")').click();
    await expect(page.locator('main [role="status"]')).toContainText(/Completed live audit/i, { timeout: 15000 });

    // Sign out redirects to /login
    await page.click('button:has-text("Sign out")');
    await page.waitForURL("**/login");

    // Verify visual showcase tabs & ROI calculator interaction on homepage
    await page.goto("/", { waitUntil: "load" });
    await page.click('button[role="tab"]:has-text("Pixel Leak Visual")');
    await expect(page.locator("text=Cold-Visit First 500ms Timeline")).toBeVisible();
    await page.click('button[role="tab"]:has-text("Product Deck")');
    await expect(page.locator("text=1 / 5")).toBeVisible();

    expect(serverErrors).toEqual([]);
  });
});
