import { expect, type Page, test } from "@playwright/test";

import { HEALTH_MOCK_SCENARIO_KEY, type HealthMockScenario } from "../lib/api/mock-health";

/** Synthetic copy only — mirrors i18n/en.json + i18n/el.json `health.*`. */
const COPY = {
  en: {
    attention: "One reading needs attention",
    insight: "AI insight",
    vitals: "Today's vitals",
    metrics: ["Blood pressure", "Resting heart rate", "LDL cholesterol", "Daily steps"],
    bpValue: "128/82",
    steps: "8,240",
    bpTrend: "Blood pressure trend",
    days7: "7 days",
    days30: "30 days",
    subtitle30: "Morning readings, last 30 days.",
    target: "Target < 130",
    risk: "Cardiovascular risk",
    riskLevel: "Low–Moderate",
    factor: "Family history",
    synced: /Synced .* · Your cardiovascular snapshot/,
    emptyTitle: "No readings yet",
    errorTitle: "We couldn't load your health data",
    retry: "Try again",
  },
  el: {
    attention: "Μία μέτρηση χρειάζεται προσοχή",
    insight: "Πληροφορία AI",
    vitals: "Ζωτικές ενδείξεις σήμερα",
    metrics: ["Αρτηριακή πίεση", "Καρδιακός ρυθμός ηρεμίας", "Χοληστερόλη LDL", "Ημερήσια βήματα"],
    bpValue: "128/82",
    steps: "8.240",
    bpTrend: "Τάση αρτηριακής πίεσης",
    days7: "7 ημέρες",
    days30: "30 ημέρες",
    subtitle30: "Πρωινές μετρήσεις, τελευταίες 30 ημέρες.",
    target: "Στόχος < 130",
    risk: "Καρδιαγγειακός κίνδυνος",
    riskLevel: "Χαμηλός–Μέτριος",
    factor: "Οικογενειακό ιστορικό",
    synced: /Συγχρονίστηκε .* · Η καρδιαγγειακή σας εικόνα/,
    emptyTitle: "Δεν υπάρχουν ακόμη μετρήσεις",
    errorTitle: "Δεν ήταν δυνατή η φόρτωση των δεδομένων υγείας σας",
    retry: "Δοκιμάστε ξανά",
  },
} as const;

async function useScenario(page: Page, scenario: HealthMockScenario) {
  await page.addInitScript(
    ([key, value]) => {
      window.sessionStorage.setItem(key, value);
    },
    [HEALTH_MOCK_SCENARIO_KEY, scenario] as const,
  );
}

for (const locale of ["en", "el"] as const) {
  const copy = COPY[locale];

  test.describe(`Health dashboard (${locale})`, () => {
    test.use({ viewport: { width: 1280, height: 900 } });

    test("renders alert, AI insight, vitals, trend and risk from the mock", async ({ page }) => {
      await page.goto(`/${locale}/dashboard`);
      const main = page.getByRole("main");

      await expect(main.getByText(copy.synced)).toBeVisible();
      await expect(main.getByText(copy.attention)).toBeVisible();
      await expect(main.getByRole("note")).toContainText(copy.insight);

      await expect(main.getByRole("heading", { name: copy.vitals })).toBeVisible();
      for (const label of copy.metrics) {
        await expect(main.getByText(label, { exact: true })).toBeVisible();
      }
      await expect(main.getByText(copy.bpValue, { exact: true })).toBeVisible();
      await expect(main.getByText(copy.steps, { exact: true })).toBeVisible();

      await expect(main.getByRole("heading", { name: copy.bpTrend })).toBeVisible();
      await expect(main.getByText(copy.target)).toBeVisible();
      await expect(main.getByRole("img")).toHaveAccessibleName(/130/);

      await expect(main.getByRole("heading", { name: copy.risk })).toBeVisible();
      await expect(main.getByText(copy.riskLevel, { exact: true })).toBeVisible();
      await expect(main.getByText(copy.factor)).toBeVisible();
      await expect(main.getByRole("meter")).toHaveAttribute("aria-valuenow", "39");
    });

    test("the range toggle switches the trend to 30 days", async ({ page }) => {
      await page.goto(`/${locale}/dashboard`);
      const days7 = page.getByRole("button", { name: copy.days7 });
      const days30 = page.getByRole("button", { name: copy.days30 });

      await expect(days7).toHaveAttribute("aria-pressed", "true");
      await days30.click();
      await expect(days30).toHaveAttribute("aria-pressed", "true");
      await expect(days7).toHaveAttribute("aria-pressed", "false");
      await expect(page.getByText(copy.subtitle30)).toBeVisible();
    });

    test("shows the empty state when there are no readings", async ({ page }) => {
      await useScenario(page, "empty");
      await page.goto(`/${locale}/dashboard`);

      await expect(page.getByText(copy.emptyTitle)).toBeVisible();
      await expect(page.getByText(copy.vitals)).toHaveCount(0);
    });

    test("shows a recoverable error state", async ({ page }) => {
      await useScenario(page, "error");
      await page.goto(`/${locale}/dashboard`);

      await expect(page.getByRole("main").getByRole("alert")).toContainText(copy.errorTitle);
      await expect(page.getByRole("button", { name: copy.retry })).toBeVisible();
    });
  });
}

test.describe("Health dashboard — Log a reading (en)", () => {
  async function openDialog(page: Page) {
    await page.goto("/en/dashboard");
    await expect(page.getByText("128/82")).toBeVisible();
    await page.getByRole("button", { name: "Log a reading" }).click();
    const dialog = page.getByRole("dialog", { name: "Log a reading" });
    await expect(dialog).toBeVisible();
    return dialog;
  }

  test("validates, saves, updates the dashboard and confirms", async ({ page }) => {
    const dialog = await openDialog(page);
    await expect(dialog.getByText("128 / 82 mmHg")).toBeVisible();
    await expect(dialog.getByLabel("Systolic (mmHg)")).toBeFocused();

    await dialog.getByRole("button", { name: "Save reading" }).click();
    await expect(dialog.getByText("Enter a whole number.")).toHaveCount(2);

    await dialog.getByLabel("Systolic (mmHg)").fill("300");
    await dialog.getByLabel("Diastolic (mmHg)").fill("80");
    await dialog.getByRole("button", { name: "Save reading" }).click();
    await expect(dialog.getByText("Enter a value between 70 and 250.")).toBeVisible();

    await dialog.getByLabel("Systolic (mmHg)").fill("118");
    await dialog.getByLabel("Diastolic (mmHg)").fill("120");
    await dialog.getByRole("button", { name: "Save reading" }).click();
    await expect(dialog.getByText("Diastolic must be lower than systolic.")).toBeVisible();

    await dialog.getByLabel("Diastolic (mmHg)").fill("76");
    await dialog.getByRole("button", { name: "Save reading" }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "Reading saved" })).toContainText(
      "118/76 mmHg",
    );
    await expect(page.getByRole("main").getByText("118/76", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Log a reading" })).toBeFocused();
  });

  test("Cancel and Esc close without saving", async ({ page }) => {
    let dialog = await openDialog(page);
    await dialog.getByLabel("Systolic (mmHg)").fill("118");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();

    dialog = await openDialog(page);
    await expect(dialog.getByLabel("Systolic (mmHg)")).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("main").getByText("128/82")).toBeVisible();
  });

  test("shows an error and keeps the dialog open when saving fails", async ({ page }) => {
    await useScenario(page, "saveError");
    const dialog = await openDialog(page);
    await dialog.getByLabel("Systolic (mmHg)").fill("118");
    await dialog.getByLabel("Diastolic (mmHg)").fill("76");
    await dialog.getByRole("button", { name: "Save reading" }).click();
    await expect(dialog.getByText("Your reading wasn’t saved")).toBeVisible();
    await expect(dialog).toBeVisible();
  });
});

test("Health dashboard — Log a reading opens in Greek", async ({ page }) => {
  await page.goto("/el/dashboard");
  await page.getByRole("button", { name: "Καταγραφή μέτρησης" }).click();
  const dialog = page.getByRole("dialog", { name: "Καταγραφή μέτρησης" });
  await expect(dialog.getByLabel("Συστολική (mmHg)")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Αποθήκευση μέτρησης" })).toBeVisible();
});

test.describe("Health dashboard — Correct a reading (en, US023)", () => {
  async function openDialog(page: Page) {
    await page.goto("/en/dashboard");
    await page.getByRole("button", { name: "Correct this reading" }).click();
    const dialog = page.getByRole("dialog", { name: "Correct a reading" });
    await expect(dialog).toBeVisible();
    return dialog;
  }

  test("requires a reason and a change, then saves and clears the alert", async ({ page }) => {
    const dialog = await openDialog(page);
    await expect(dialog.getByText("148 / 94 mmHg")).toBeVisible();
    await expect(dialog.getByLabel("Corrected systolic (mmHg)")).toHaveValue("148");
    await expect(dialog.getByLabel("Corrected diastolic (mmHg)")).toHaveValue("94");
    await expect(dialog.getByRole("checkbox")).toBeChecked();

    await dialog.getByRole("button", { name: "Save correction" }).click();
    const alerts = dialog.getByRole("alert");
    await expect(
      alerts.filter({ hasText: "Choose why you’re correcting this reading." }),
    ).toBeVisible();
    await expect(alerts.filter({ hasText: "Change at least one value, or cancel." })).toBeVisible();

    const wrongValue = dialog.getByRole("button", { name: "Wrong value" });
    await wrongValue.click();
    await expect(wrongValue).toHaveAttribute("aria-pressed", "true");
    await dialog.getByLabel("Corrected systolic (mmHg)").fill("132");
    await dialog.getByLabel("Corrected diastolic (mmHg)").fill("84");
    await dialog.getByRole("button", { name: "Save correction" }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "Reading corrected" })).toContainText(
      "Saved as 132/84 mmHg. The original stays in your history",
    );
    // 132/84 is out of the mock danger band, so the attention callout goes away.
    await expect(page.getByText("One reading needs attention")).toHaveCount(0);
  });

  test("a corrected value that still needs attention updates the alert", async ({ page }) => {
    const dialog = await openDialog(page);
    await dialog.getByRole("button", { name: "Re-measured" }).click();
    await dialog.getByLabel("Corrected systolic (mmHg)").fill("152");
    await dialog.getByRole("checkbox").uncheck();
    await dialog.getByRole("button", { name: "Save correction" }).click();

    await expect(dialog).toBeHidden();
    const toast = page.getByRole("status").filter({ hasText: "Reading corrected" });
    await expect(toast).toContainText("Saved as 152/94 mmHg.");
    await expect(toast).not.toContainText("original");
    await expect(page.getByRole("main").getByText(/reached 152\/94 mmHg/)).toBeVisible();
  });

  test("a very low corrected value switches the alert to the low message", async ({ page }) => {
    const dialog = await openDialog(page);
    await dialog.getByRole("button", { name: "Re-measured" }).click();
    await dialog.getByLabel("Corrected systolic (mmHg)").fill("85");
    await dialog.getByLabel("Corrected diastolic (mmHg)").fill("55");
    await dialog.getByRole("button", { name: "Save correction" }).click();

    await expect(dialog).toBeHidden();
    const alert = page.getByRole("main").getByText(/was 85\/55 mmHg — lower than usual/);
    await expect(alert).toBeVisible();
    await expect(page.getByRole("button", { name: "Correct this reading" })).toBeVisible();
  });

  test("validates ranges, and Esc closes without saving", async ({ page }) => {
    const dialog = await openDialog(page);
    await dialog.getByRole("button", { name: "Device error" }).click();
    await dialog.getByLabel("Corrected systolic (mmHg)").fill("300");
    await dialog.getByRole("button", { name: "Save correction" }).click();
    await expect(dialog.getByText("Enter a value between 70 and 250.")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Correct this reading" })).toBeFocused();
    await expect(page.getByRole("main").getByText(/reached 148\/94 mmHg/)).toBeVisible();
  });

  test("shows an error and keeps the dialog open when saving fails", async ({ page }) => {
    await useScenario(page, "saveError");
    const dialog = await openDialog(page);
    await dialog.getByRole("button", { name: "Other" }).click();
    await dialog.getByLabel("Corrected systolic (mmHg)").fill("132");
    await dialog.getByRole("button", { name: "Save correction" }).click();
    await expect(dialog.getByText("Your correction wasn’t saved")).toBeVisible();
    await expect(dialog).toBeVisible();
  });
});

test("Health dashboard — Correct a reading opens in Greek", async ({ page }) => {
  await page.goto("/el/dashboard");
  await page.getByRole("button", { name: "Διόρθωση μέτρησης" }).click();
  const dialog = page.getByRole("dialog", { name: "Διόρθωση μέτρησης" });
  await expect(dialog.getByRole("button", { name: "Λάθος τιμή" })).toBeVisible();
  await expect(dialog.getByLabel("Διορθωμένη συστολική (mmHg)")).toHaveValue("148");
  await expect(dialog.getByRole("button", { name: "Αποθήκευση διόρθωσης" })).toBeVisible();
});
