import { expect, type Page, test } from "@playwright/test";

import { REMINDERS_MOCK_SCENARIO_KEY, type RemindersMockScenario } from "../lib/api/mock-reminders";

/** Synthetic data only — mirrors lib/api/mock-reminders.ts and i18n `reminders.*`. */

async function useScenario(page: Page, scenario: RemindersMockScenario) {
  await page.addInitScript(
    ([key, value]) => {
      window.sessionStorage.setItem(key, value);
    },
    [REMINDERS_MOCK_SCENARIO_KEY, scenario] as const,
  );
}

/** `YYYY-MM-DDTHH:mm` for a `datetime-local` input, `days` from today at `hours:minutes`. */
function localInputValue(days: number, hours: number, minutes: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hours, minutes, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(hours)}:${pad(minutes)}`;
}

function regions(page: Page) {
  return {
    upNext: page.getByRole("region", { name: "Up next" }),
    today: page.getByRole("region", { name: "Today", exact: true }),
    schedule: page.getByRole("region", { name: "Today’s schedule" }),
  };
}

test.describe("Reminders (en, US024)", () => {
  test("renders up next, today's progress and the schedule", async ({ page }) => {
    await page.goto("/en/reminders");
    const { upNext, today, schedule } = regions(page);

    await expect(page.getByRole("heading", { level: 1, name: "Reminders" })).toBeVisible();
    await expect(page.getByText("6 reminders today · next at 21:00")).toBeVisible();

    await expect(upNext.getByText("Atorvastatin 20 mg")).toBeVisible();
    await expect(upNext.getByText("Today · 21:00 · Evening dose")).toBeVisible();
    await expect(upNext.getByRole("button", { name: "Mark taken" })).toBeVisible();
    await expect(upNext.getByRole("button", { name: "Snooze" })).toBeVisible();

    await expect(today.getByText("4/6")).toBeVisible();
    await expect(today.getByText("12 days")).toBeVisible();
    await expect(today.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "67");

    const rows = schedule.getByRole("listitem");
    await expect(rows).toHaveCount(6);
    await expect(rows.nth(0)).toContainText("08:00");
    await expect(rows.nth(0)).toContainText("Taken 08:02");
    await expect(rows.nth(2)).toContainText("Logged 128/82 mmHg");
    await expect(
      rows.nth(4).getByRole("button", { name: "Mark Atorvastatin 20 mg done" }),
    ).toBeVisible();
    await expect(
      rows.nth(5).getByRole("button", { name: "Log reading: Evening blood pressure" }),
    ).toBeVisible();
  });

  test("Mark taken completes the reminder and moves up next along", async ({ page }) => {
    await page.goto("/en/reminders");
    const { upNext, today, schedule } = regions(page);

    await upNext.getByRole("button", { name: "Mark taken" }).click();

    await expect(page.getByRole("status").filter({ hasText: "Marked as done" })).toContainText(
      "Atorvastatin 20 mg",
    );
    await expect(today.getByText("5/6")).toBeVisible();
    await expect(schedule.getByRole("listitem").nth(4)).toContainText(/Taken \d\d:\d\d/);
    await expect(upNext.getByText("Evening blood pressure")).toBeVisible();
    await expect(upNext.getByRole("button", { name: "Log reading" })).toBeVisible();
    await expect(page.getByText("6 reminders today · next at 21:30")).toBeVisible();
  });

  test("Log reading on a blood-pressure row opens the reading dialog and completes it", async ({
    page,
  }) => {
    await page.goto("/en/reminders");
    const { schedule } = regions(page);
    const row = schedule.getByRole("listitem").nth(5);
    const trigger = row.getByRole("button", { name: "Log reading: Evening blood pressure" });

    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Log a reading" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Systolic (mmHg)").fill("122");
    await dialog.getByLabel("Diastolic (mmHg)").fill("78");
    await dialog.getByRole("button", { name: "Save reading" }).click();

    await expect(dialog).toBeHidden();
    await expect(row).toContainText("Logged 122/78 mmHg");
    await expect(row).toContainText(/Done \d\d:\d\d/);
    await expect(regions(page).today.getByText("5/6")).toBeVisible();
  });

  test("Snooze pushes the reminder back, then Unsnooze restores it", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 11, 20, 0));
    await page.goto("/en/reminders");
    const { upNext } = regions(page);

    await upNext.getByRole("button", { name: "Snooze" }).click();

    await expect(page.getByRole("status").filter({ hasText: "Snoozed" })).toContainText(
      /Atorvastatin 20 mg · we’ll remind you again at \d\d:\d\d\./,
    );
    await expect(upNext.getByText("Atorvastatin 20 mg")).toBeVisible();
    await expect(upNext.getByText("Today · 21:00 · Evening dose")).toHaveCount(0);
    await expect(upNext.getByText("Snoozed from 21:00")).toBeVisible();

    const unsnooze = upNext.getByRole("button", { name: "Unsnooze" });
    await expect(unsnooze).toBeVisible();
    await unsnooze.click();

    await expect(page.getByRole("status").filter({ hasText: "Snooze cancelled" })).toContainText(
      "Atorvastatin 20 mg · back to 21:00.",
    );
    await expect(upNext.getByText("Today · 21:00 · Evening dose")).toBeVisible();
    await expect(upNext.getByText("Snoozed from 21:00")).toHaveCount(0);
    await expect(upNext.getByRole("button", { name: "Snooze" })).toBeVisible();
  });

  test("can unsnooze from the schedule when another reminder moves up next", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 11, 21, 25));
    await page.goto("/en/reminders");
    const { upNext, schedule } = regions(page);

    await upNext.getByRole("button", { name: "Snooze", exact: true }).click();
    await expect(upNext.getByText("Evening blood pressure")).toBeVisible();
    const row = schedule.getByRole("listitem").filter({ hasText: "Atorvastatin 20 mg" });
    await expect(row).toContainText("21:35");
    await row.getByRole("button", { name: "Unsnooze Atorvastatin 20 mg" }).click();
    await expect(row).toContainText("21:00");
    await expect(upNext.getByText("Atorvastatin 20 mg")).toBeVisible();
  });

  test("shows a toast and changes nothing when an action fails", async ({ page }) => {
    await useScenario(page, "saveError");
    await page.goto("/en/reminders");
    const { upNext, today } = regions(page);

    await upNext.getByRole("button", { name: "Mark taken" }).click();
    await expect(page.getByRole("status").filter({ hasText: "That didn’t save" })).toBeVisible();
    await expect(today.getByText("4/6")).toBeVisible();
  });
});

test.describe("Reminders — Custom reminder (en, US024)", () => {
  async function openDialog(page: Page) {
    await page.goto("/en/reminders");
    await page.getByRole("button", { name: "New reminder" }).click();
    const dialog = page.getByRole("dialog", { name: "Custom reminder" });
    await expect(dialog).toBeVisible();
    return dialog;
  }

  test("validates, then creates a one-off reminder and confirms", async ({ page }) => {
    const dialog = await openDialog(page);
    await expect(dialog.getByText("One time, then it clears.")).toBeVisible();

    await dialog.getByRole("button", { name: "Create reminder" }).click();
    await expect(dialog.getByText("Describe what to remind you of.")).toBeVisible();
    await expect(dialog.getByText("Choose a date and time.")).toBeVisible();

    await dialog.getByLabel("What should it remind you of?").fill("Take the morning walk");
    await dialog.getByLabel("When?").fill(localInputValue(-1, 10, 30));
    await dialog.getByRole("button", { name: "Create reminder" }).click();
    await expect(dialog.getByText("Choose a time in the future.")).toBeVisible();

    await dialog.getByLabel("When?").fill(localInputValue(1, 10, 30));
    await dialog.getByRole("button", { name: "Create reminder" }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "Reminder created" })).toContainText(
      /Take the morning walk · .*10:30/,
    );
  });

  test("Esc closes without saving and returns focus to New reminder", async ({ page }) => {
    const dialog = await openDialog(page);
    await dialog.getByLabel("What should it remind you of?").fill("Call the pharmacy");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "New reminder" })).toBeFocused();
    await expect(page.getByRole("status")).toHaveCount(0);
  });

  test("keeps the dialog open with an error when saving fails", async ({ page }) => {
    await useScenario(page, "saveError");
    const dialog = await openDialog(page);
    await dialog.getByLabel("What should it remind you of?").fill("Call the pharmacy");
    await dialog.getByLabel("When?").fill(localInputValue(1, 9, 0));
    await dialog.getByRole("button", { name: "Create reminder" }).click();
    await expect(dialog.getByText("Your reminder wasn’t created")).toBeVisible();
    await expect(dialog).toBeVisible();
  });
});

test.describe("Reminders — states (en)", () => {
  test("shows the empty state when there are no reminders today", async ({ page }) => {
    await useScenario(page, "empty");
    await page.goto("/en/reminders");
    await expect(page.getByText("No reminders today").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "New reminder" })).toBeVisible();
  });

  test("shows a recoverable error state", async ({ page }) => {
    await useScenario(page, "error");
    await page.goto("/en/reminders");
    await expect(page.getByText("We couldn’t load your reminders")).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });
});

test("Reminders render in Greek", async ({ page }) => {
  await page.goto("/el/reminders");
  await expect(page.getByRole("heading", { level: 1, name: "Υπενθυμίσεις" })).toBeVisible();
  await expect(page.getByText("6 υπενθυμίσεις σήμερα · επόμενη στις 21:00")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Σημερινό πρόγραμμα" })).toBeVisible();
  await expect(page.getByText("Ατορβαστατίνη 20 mg").first()).toBeVisible();
  await page.getByRole("button", { name: "Νέα υπενθύμιση" }).click();
  const dialog = page.getByRole("dialog", { name: "Προσαρμοσμένη υπενθύμιση" });
  await expect(dialog.getByLabel("Τι να σας υπενθυμίσει;")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Δημιουργία υπενθύμισης" })).toBeVisible();
});

// Readings live in one shared record (the Health mock), so both screens must agree. Move
// between them with the sidebar: a full reload would clear the in-tab mock data.
test.describe("Reminders ↔ Health dashboard share readings (en)", () => {
  test("a reading logged from a reminder shows on the Health dashboard", async ({ page }) => {
    await page.goto("/en/reminders");
    const row = regions(page).schedule.getByRole("listitem").nth(5);
    await row.getByRole("button", { name: "Log reading: Evening blood pressure" }).click();
    const dialog = page.getByRole("dialog", { name: "Log a reading" });
    await dialog.getByLabel("Systolic (mmHg)").fill("122");
    await dialog.getByLabel("Diastolic (mmHg)").fill("78");
    await dialog.getByRole("button", { name: "Save reading" }).click();
    await expect(row).toContainText("Logged 122/78 mmHg");

    await page.getByRole("navigation").getByRole("link", { name: "Health" }).click();
    await expect(page).toHaveURL(/\/en\/dashboard$/);
    await expect(page.getByRole("main").getByText("122/78", { exact: true })).toBeVisible();
  });

  test("a reading logged on the Health dashboard ticks off the due reminder", async ({ page }) => {
    await page.goto("/en/dashboard");
    await expect(page.getByRole("main").getByText("128/82", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Log a reading" }).click();
    const dialog = page.getByRole("dialog", { name: "Log a reading" });
    await dialog.getByLabel("Systolic (mmHg)").fill("119");
    await dialog.getByLabel("Diastolic (mmHg)").fill("77");
    await dialog.getByRole("button", { name: "Save reading" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("navigation").getByRole("link", { name: "Reminders" }).click();
    await expect(page).toHaveURL(/\/en\/reminders$/);
    const rows = regions(page).schedule.getByRole("listitem");
    // Morning reminder: today's dashboard reading. Evening: the one just logged.
    await expect(rows.nth(2)).toContainText("Logged 128/82 mmHg");
    await expect(rows.nth(5)).toContainText("Logged 119/77 mmHg");
    await expect(rows.nth(5)).toContainText(/Done \d\d:\d\d/);
    await expect(regions(page).today.getByText("5/6")).toBeVisible();
  });
});
