import { expect, test } from "@playwright/test";

// App pages still have placeholder bodies; these tests cover the shell and routing.

const locales = ["en", "el"] as const;

const COPY = {
  en: {
    nav: { chat: "Chat", health: "Health", reminders: "Reminders" },
    cta: "New conversation",
    healthTitle: "Health",
    chatTitle: "CardioGuard Assistant",
    chatSubtitle: "Online · evidence-based guidance",
    settings: "Settings",
    language: "Language",
  },
  el: {
    nav: { chat: "Συνομιλία", health: "Υγεία", reminders: "Υπενθυμίσεις" },
    cta: "Νέα συνομιλία",
    healthTitle: "Υγεία",
    chatTitle: "Βοηθός CardioGuard",
    chatSubtitle: "Σε σύνδεση · τεκμηριωμένη καθοδήγηση",
    settings: "Ρυθμίσεις",
    language: "Γλώσσα",
  },
} as const;

for (const locale of locales) {
  const copy = COPY[locale];

  test.describe(`app shell (${locale})`, () => {
    test("renders the sidebar, the nav and the page header", async ({ page }) => {
      await page.goto(`/${locale}/dashboard`);

      const nav = page.getByRole("navigation");
      await expect(nav.getByRole("link", { name: copy.nav.chat })).toBeVisible();
      await expect(nav.getByRole("link", { name: copy.nav.health })).toBeVisible();
      await expect(nav.getByRole("link", { name: copy.nav.reminders })).toBeVisible();

      await expect(page.getByRole("button", { name: copy.cta })).toBeVisible();
      await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText(
        copy.healthTitle,
      );
    });

    test("the current route is marked as the active nav item", async ({ page }) => {
      await page.goto(`/${locale}/dashboard`);
      const nav = page.getByRole("navigation");
      await expect(nav.getByRole("link", { name: copy.nav.health })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(nav.getByRole("link", { name: copy.nav.chat })).not.toHaveAttribute(
        "aria-current",
        "page",
      );
    });

    test("nav links keep the locale and swap the screen", async ({ page }) => {
      await page.goto(`/${locale}/dashboard`);
      await page.getByRole("navigation").getByRole("link", { name: copy.nav.reminders }).click();

      await expect(page).toHaveURL(new RegExp(`/${locale}/reminders$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.nav.reminders);
    });

    test("chat header carries its meta line", async ({ page }) => {
      await page.goto(`/${locale}/chat`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.chatTitle);
      await expect(page.getByText(copy.chatSubtitle)).toBeVisible();
    });

    test("the settings link opens settings", async ({ page }) => {
      await page.goto(`/${locale}/dashboard`);
      await page.getByRole("link", { name: copy.settings }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/settings$`));
    });

    test("the language pill switches locale without leaving the screen", async ({ page }) => {
      await page.goto(`/${locale}/dashboard`);
      const other = locale === "en" ? "el" : "en";

      await page.getByRole("combobox", { name: copy.language }).selectOption(other);

      await expect(page).toHaveURL(new RegExp(`/${other}/dashboard$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(COPY[other].healthTitle);
    });
  });
}

test.describe("sidebar open/close", () => {
  test("desktop: collapses to an icon rail and reopens", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/en/dashboard");
    const nav = page.getByRole("navigation");

    const close = page.getByRole("button", { name: "Close menu" });
    await expect(close).toHaveAttribute("aria-expanded", "true");
    await close.click();

    const open = page.getByRole("button", { name: "Open menu" });
    await expect(open).toHaveAttribute("aria-expanded", "false");
    // Icons stay reachable and keep their names in the rail.
    await expect(nav.getByRole("link", { name: "Health" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Reminders" })).toBeVisible();
    await expect(page.getByRole("button", { name: "New conversation" })).toBeVisible();
    await expect(page.getByText("Eleni Papadopoulou")).toBeHidden();
    // Hovering a rail icon shows its name in a pill.
    await page.getByRole("button", { name: "New conversation" }).hover();
    const pill = (name: string) =>
      page.locator('span[aria-hidden="true"]', { hasText: new RegExp(`^${name}$`) });
    await expect(pill("New conversation")).toBeVisible();
    await nav.getByRole("link", { name: "Reminders" }).hover();
    await expect(pill("Reminders")).toBeVisible();
    await expect(pill("New conversation")).toHaveCount(0);
    await expect(page.locator("main")).toHaveJSProperty("inert", false);

    await nav.getByRole("link", { name: "Reminders" }).click();
    await expect(page).toHaveURL(/\/en\/reminders$/);
    await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();

    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByText("Eleni Papadopoulou")).toBeVisible();
  });

  test("phone: starts as a rail, opens as a drawer, Esc and links close it", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/en/dashboard");

    await expect(page.getByText("Eleni Papadopoulou")).toBeHidden();
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByText("Eleni Papadopoulou")).toBeVisible();
    // The page behind the drawer is inert: keyboard and screen readers stay in the drawer.
    await expect(page.locator("main")).toHaveJSProperty("inert", true);

    await page.keyboard.press("Escape");
    await expect(page.getByText("Eleni Papadopoulou")).toBeHidden();
    await expect(page.locator("main")).toHaveJSProperty("inert", false);
    await expect(page.getByRole("button", { name: "Open menu" })).toBeFocused();

    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("navigation").getByRole("link", { name: "Chat" }).click();
    await expect(page).toHaveURL(/\/en\/chat$/);
    await expect(page.getByText("Eleni Papadopoulou")).toBeHidden();
  });

  test("Greek toggle label", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/el/dashboard");
    await expect(page.getByRole("button", { name: "Κλείσιμο μενού" })).toBeVisible();
  });
});
