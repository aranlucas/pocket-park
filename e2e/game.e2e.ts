import { test } from "@e2e-dev/web";
import { expect } from "e2e";
import { makeParks } from "../src/parks";
import { simulate } from "../src/physics";
import type { Progress } from "../src/progress";
import vercel from "../vercel.json" with { type: "json" };

test("preview serves the deployed Content-Security-Policy", async ({ app, browser }) => {
  await app.open("/");

  const policy = await browser.evaluate(async () =>
    (await fetch("/")).headers.get("Content-Security-Policy"),
  );

  expect(policy).toBe(
    vercel.headers[0].headers.find(({ key }) => key === "Content-Security-Policy")?.value ?? "",
  );
});

test("hint, pause, landing and reload preserve a real best score", async ({
  app,
  browser,
  screen,
}) => {
  await app.open("/");
  await screen.getByRole("button", { name: "Show a hint" }).click();
  await screen.getByRole("button", { name: "Take the line" }).click();
  await screen.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(browser.locator(".result")).toContainText("Your line is paused.");
  await expect(screen.getByRole("button", { name: "Take the line" })).toBeDisabled();
  await screen.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(browser.locator(".result")).toContainText("Lovely line.", { timeout: 15_000 });
  await expect(screen.getByRole("img", { name: "3 of 3 rings collected" })).toBeVisible();
  const firstRun = await browser.locator(".run-times strong").textContent();
  const best = (await browser.locator(".best").textContent()) ?? "";
  expect(best).toMatch(/^Best: \d+\.\d{2}s$/);
  await app.open("/");
  await expect(browser.locator(".best")).toHaveText(best);
  await expect(
    screen.getByRole("button", { name: "Park 1: First light" }).getByLabel("Completed"),
  ).toBeVisible();
  await screen.getByRole("button", { name: "Show a hint" }).click();
  await screen.getByRole("button", { name: "Undo tweak" }).click();
  await expect(screen.getByRole("slider", { name: "Push strength" })).toHaveValue("12");
  const angle = screen.getByRole("slider", { name: "Launch angle" });
  await angle.focus();
  await browser.keyboard.press("ArrowRight");
  await expect(angle).toHaveValue("25");
  await screen.getByRole("button", { name: "Restore best line" }).click();
  await expect(angle).toHaveValue("24");
  await expect(screen.getByRole("slider", { name: "Push strength" })).toHaveValue("14");
  await screen.getByRole("button", { name: "Take the line" }).click();
  await expect(browser.locator(".run-times strong")).toHaveText(firstRun ?? "", {
    timeout: 15_000,
  });
  await screen.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(browser.locator(".result")).toContainText("Collect every ring");
});

test("the landed puck stands on the slope with both wheels", async ({ app, browser, screen }) => {
  await app.open("/");
  await screen.getByRole("button", { name: "Show a hint" }).click();
  await screen.getByRole("button", { name: "Take the line" }).click();
  await expect(browser.locator(".result")).toContainText("Lovely line.", { timeout: 15_000 });

  // Park 1's reference line comes to rest on the 45° slope behind the bowl.
  const [park] = makeParks();
  const { pose } = simulate(park, park.solution.angle, park.solution.strength);
  const slope = { x: 25, y: 0.4 };
  const along = (pose.x - slope.x + (pose.y - slope.y)) / 2;
  const contact = { x: (slope.x + along + 1) * 30, y: 365 - (slope.y + along) * 30 };

  /** The canvas colour, in pixels uphill from the wheels' midpoint and above the slope. */
  const colour = (uphill: number, above: number) =>
    browser.evaluate(
      ([px, py]) => {
        const canvas = document.querySelector("canvas");
        const [r, g, b] = canvas?.getContext("2d")?.getImageData(px, py, 1, 1).data ?? [];

        return `${r},${g},${b}`;
      },
      [
        Math.floor(contact.x + (uphill - above) * Math.SQRT1_2),
        Math.floor(contact.y - (uphill + above) * Math.SQRT1_2),
      ],
    );

  const coral = "245,147,131";
  const hub = "184,168,209";
  expect(await colour(-6, 3.5)).toBe(hub);
  expect(await colour(6, 3.5)).toBe(hub);
  expect(await colour(25, -3)).toBe(coral);
  expect(await colour(25, 3)).not.toBe(coral);
});

test("direct final-park landing celebrates only that park", async ({ app, browser, screen }) => {
  await app.open("/");
  await screen.getByRole("button", { name: "Park 5: Last little leap" }).click();
  await screen.getByRole("button", { name: "Show a hint" }).click();
  await screen.getByRole("button", { name: "Take the line" }).click();
  await expect(browser.locator(".complete")).toHaveText("Last little adventure, complete.", {
    timeout: 15_000,
  });
  await expect(screen.getByRole("img", { name: "3 of 3 rings collected" })).toBeVisible();
  await expect(screen.getByRole("button", { name: "Next park" })).toHaveCount(0);
});

test("malformed storage recovers and allows a fresh attempt", async ({ app, browser, screen }) => {
  await app.open("/");
  await browser.evaluate(() => {
    localStorage.setItem("pocket-park.best.v1", "bad");

    return null;
  });
  await app.open("/");
  await expect(browser.locator(".notice")).toContainText("Saved records were unreadable.");
  await expect(browser.locator(".best")).toHaveText("Best: —");
  await screen.getByRole("button", { name: "Dismiss message" }).click();
  await screen.getByRole("button", { name: "Take the line" }).click();
  await screen.getByRole("button", { name: "Restart", exact: true }).click();
  await expect(browser.locator(".result")).toContainText("Collect every ring");
  await expect(screen.getByRole("button", { name: "Take the line" })).toBeEnabled();
});

test("held Space preserves playback until a new press and Escape resets", async ({
  app,
  browser,
  screen,
}) => {
  await app.open("/");
  await browser.locator('[role="application"]').focus();
  await browser.keyboard.down("Space");
  await browser.keyboard.down("Space");
  await expect(browser.locator(".result")).toContainText("Let it roll.");
  await browser.keyboard.up("Space");
  await browser.keyboard.down("Space");
  await browser.keyboard.down("Space");
  await expect(browser.locator(".result")).toContainText("Your line is paused.");
  await browser.keyboard.up("Space");
  await screen.getByRole("button", { name: "Resume", exact: true }).focus();
  await browser.keyboard.press("Escape");
  await expect(browser.locator(".result")).toContainText("Collect every ring");
});

test("Space and Escape work on a fresh page and after using the controls", async ({
  app,
  browser,
  screen,
}) => {
  await app.open("/");
  await browser.keyboard.press("Space");
  await expect(browser.locator(".result")).toContainText("Let it roll.");
  await browser.keyboard.press("Escape");
  await expect(browser.locator(".result")).toContainText("Collect every ring");

  // The clicked button becomes disabled, which takes keyboard focus out of the game.
  await screen.getByRole("button", { name: "Take the line" }).click();
  await browser.keyboard.press("Space");
  await expect(browser.locator(".result")).toContainText("Your line is paused.");
  await browser.keyboard.press("Escape");
  await expect(browser.locator(".result")).toContainText("Collect every ring");

  await screen.getByRole("slider", { name: "Launch angle" }).focus();
  await browser.keyboard.press("ArrowRight");
  await browser.keyboard.press("Space");
  await expect(browser.locator(".result")).toContainText("Let it roll.");
  await browser.keyboard.press("Escape");

  // A focused button keeps its own Space action.
  await screen.getByRole("button", { name: "Show a hint" }).focus();
  await browser.keyboard.press("Space");
  await expect(browser.locator(".notice")).toContainText("Reference line loaded.");
  await expect(browser.locator(".result")).toContainText("Collect every ring");
});

test("an older tab respects faster times and cleared records when landing", async ({
  app,
  browser,
  screen,
}) => {
  await app.open("/");
  await expect(browser.locator(".best")).toHaveText("Best: —");

  const saveInAnotherTab = (best: Progress) =>
    browser.evaluate((records) => {
      const tab = window.open();

      if (!tab) {
        throw new Error("Could not open the second tab");
      }

      tab.localStorage.setItem(
        "pocket-park.best.v1",
        JSON.stringify({ version: 1, best: records }),
      );
      tab.close();

      return null;
    }, best);

  const faster = { angle: 30, strength: 15, time: 1 };
  const otherPark = { angle: 24, strength: 12, time: 3 };
  await saveInAnotherTab({ 0: faster, 4: otherPark });
  await screen.getByRole("button", { name: "Show a hint" }).click();
  const launch = screen.getByRole("button", { name: "Take the line" });
  await launch.click();
  await screen.getByRole("button", { name: "Restart", exact: true }).click();
  await launch.click();
  await expect(browser.locator(".result")).toContainText("Lovely line.", { timeout: 15_000 });
  await expect(browser.locator(".best")).toHaveText("Best: 1.00s");
  await browser.reload();
  await expect(browser.locator(".best")).toHaveText("Best: 1.00s");
  const lastPark = screen.getByRole("button", { name: "Park 5: Last little leap" });
  await expect(lastPark.getByLabel("Completed")).toBeVisible();

  await saveInAnotherTab({ 1: otherPark });
  await screen.getByRole("button", { name: "Show a hint" }).click();
  await launch.click();
  await expect(browser.locator(".result")).toContainText("Lovely line.", { timeout: 15_000 });
  const run = await browser.locator(".run-times strong").textContent();
  await browser.reload();
  await expect(browser.locator(".best")).toHaveText((run ?? "").replace("This run", "Best"));
  await expect(lastPark.getByLabel("Completed")).toHaveCount(0);
  await expect(
    screen.getByRole("button", { name: /Park 2:/ }).getByLabel("Completed"),
  ).toBeVisible();
});

test("offline installation caches only the preferred Fraunces font", async ({ app, browser }) => {
  await app.open("/");

  const fonts = await browser.evaluate(async () => {
    await navigator.serviceWorker.ready;

    const requests = await Promise.all(
      (await caches.keys()).map(async (name) => (await caches.open(name)).keys()),
    );

    return requests
      .flat()
      .map((request) => new URL(request.url).pathname)
      .filter((path) => path.includes("fraunces"));
  });

  expect(fonts).toHaveLength(1);
  expect(fonts[0]).toMatch(/\.woff2$/);
});
