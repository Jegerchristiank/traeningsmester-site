import { expect, test } from "@playwright/test";

test.use({ reducedMotion: "reduce", serviceWorkers: "block" });

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route("**/*", (route) => {
    const request = new URL(route.request().url());
    return request.origin === origin && !request.pathname.startsWith("/api/")
      ? route.continue()
      : route.abort();
  });
});

test("the film's example separates the photographs without filling the screen", async ({
  page,
}, info) => {
  const sizes = [page.viewportSize()!];
  if (info.project.name === "mobile") sizes.push({ width: 320, height: 568 });

  for (const size of sizes) {
    await page.setViewportSize(size);
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);

    const hero = page.locator(".story-hero");
    const transition = page.locator(".film-transition");
    const film = page.locator("#traeningsforloeb");
    await expect(transition).toBeAttached();
    await hero.evaluate((element) => {
      const bottom = scrollY + element.getBoundingClientRect().bottom;
      window.scrollTo(0, bottom - innerHeight * 0.32);
    });

    await expect(hero).toBeInViewport();
    await expect(transition).toBeInViewport({ ratio: 1 });
    await expect(film).toBeInViewport();
    await expect(transition.getByRole("heading", { name: "Bænkpres i filmen" }))
      .toBeInViewport({ ratio: 1 });
    await expect(transition.getByText("60 kg × 8", { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(transition.getByText("62,5 kg × 8", { exact: true })).toBeInViewport({ ratio: 1 });
    const link = transition.getByRole("link", { name: "Prøv sættet selv" });
    await expect(link).toBeInViewport({ ratio: 1 });
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const [cover, filmSection] = await Promise.all([
      hero.boundingBox(),
      film.boundingBox(),
    ]);
    const gap = filmSection!.y - (cover!.y + cover!.height);
    expect(gap).toBeGreaterThanOrEqual(112);
    expect(gap).toBeLessThan(size.height * 0.45);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(size.width);
  }
});

test("the shortcut reopens the same set and keeps browser history and saved values", async ({
  page,
  browserName,
  isMobile,
}) => {
  await page.goto("/");
  const link = page.locator(".film-transition").getByRole("link", { name: "Prøv sættet selv" });
  const disclosure = page.locator(".bench-disclosure");
  const desk = page.locator("#dit-saet");
  const heading = desk.getByRole("heading", { name: "Arbejdssæt" });
  const weight = desk.getByRole("textbox", { name: "Vægt for sæt 1", exact: true });
  const reps = desk.getByRole("textbox", { name: "Gentagelser for sæt 1", exact: true });
  await expect(link).toHaveAttribute("href", "#dit-saet");
  await expect(disclosure).toHaveJSProperty("open", false);
  if (isMobile) {
    await link.tap();
  } else {
    await page.locator(".bench-link").focus();
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(page).toHaveURL(/#dit-saet$/);
  await expect(heading).toBeInViewport();
  await expect(heading).toBeFocused();
  await expect(page.locator("#workout-film")).toBeHidden();

  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(link).toBeInViewport();
  await expect(link).toBeFocused();
  await page.goForward();
  await expect(page).toHaveURL(/#dit-saet$/);
  await expect(heading).toBeInViewport();
  await expect(heading).toBeFocused();

  const summary = disclosure.locator(":scope > summary");
  if (isMobile) await summary.tap();
  else await summary.press("Enter");
  await expect(disclosure).toHaveJSProperty("open", false);
  const historyLength = await page.evaluate(() => history.length);
  if (isMobile) await link.tap();
  else await link.press("Enter");
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  expect(await page.evaluate(() => history.length)).toBe(historyLength);

  await expect(weight).toHaveValue("62,5");
  await weight.fill("64,5");
  await reps.fill("9");
  const save = desk.getByRole("button", { name: "Marker sæt 1 som udført", exact: true });
  if (isMobile) await save.tap();
  else await save.press("Enter");
  await expect(desk.getByRole("timer")).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const saved = sessionStorage.getItem("tm:bench-example:v1");
    return saved && JSON.parse(saved).rows[0].saved;
  })).toEqual({ weight: 64.5, reps: 9 });
  await page.reload();
  await expect(desk.getByRole("button", { name: "Fjern udført for sæt 1", exact: true }))
    .toHaveAttribute("aria-pressed", "true");
  await expect(weight).toHaveValue("64,5");
  await expect(reps).toHaveValue("9");
  await link.scrollIntoViewIfNeeded();
  const example = page.getByRole("region", { name: "Bænkpres i filmen" });
  await expect(example.getByText("60 kg × 8", { exact: true })).toBeVisible();
  await expect(example.getByText("62,5 kg × 8", { exact: true })).toBeVisible();
});

test("direct entry keeps the exercise and example status beside the editable set", async ({ page, isMobile }) => {
  const context = "Bænkpres med stang · Eksempeltræning";
  const desk = page.locator("#dit-saet");
  for (const entry of ["shortcut", "fragment"]) {
    await page.goto(entry === "shortcut" ? "/" : "/#dit-saet");
    if (entry === "shortcut") {
      const link = page.locator(".film-transition").getByRole("link", { name: "Prøv sættet selv" });
      if (isMobile) await link.tap();
      else await link.press("Enter");
    }
    await expect(desk.getByRole("heading", { name: "Arbejdssæt" })).toHaveAccessibleDescription(context);
    const label = isMobile
      ? desk.getByText(context, { exact: true })
      : page.locator(".bench-plate").getByText("Eksempeltræning", { exact: true });
    await expect(label).toBeInViewport({ ratio: 1 });
    await expect(desk.getByRole("textbox", { name: "Vægt for sæt 1", exact: true })).toBeInViewport({ ratio: 1 });
    const labelBox = await label.boundingBox();
    const header = await page.locator(".cover-header").boundingBox();
    expect(labelBox!.y).toBeGreaterThanOrEqual(header!.y + header!.height - 1);
  }
});

test("browser history restores the shortcut after closing the example", async ({
  page,
}) => {
  await page.goto("/");
  const link = page.locator(".film-transition").getByRole("link", { name: "Prøv sættet selv" });
  const disclosure = page.locator(".bench-disclosure");
  const summary = disclosure.locator(":scope > summary");
  const heading = page.locator("#dit-saet").getByRole("heading", { name: "Arbejdssæt" });

  await link.press("Enter");
  await expect(heading).toBeFocused();
  await summary.press("Enter");
  await expect(disclosure).toHaveJSProperty("open", false);
  await expect(summary).toBeFocused();

  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(link).toBeInViewport();
  await expect(link).toBeFocused();

  await page.goForward();
  await expect(page).toHaveURL(/#dit-saet$/);
  await expect(disclosure).toHaveJSProperty("open", true);
  await expect(heading).toBeInViewport();
  await expect(heading).toBeFocused();
});

test("reload preserves the shortcut origin and the identity of a non-first set", async ({ page }) => {
  await page.goto("/");
  const link = page.locator(".film-transition-link");
  const desk = page.locator("#dit-saet");
  const heading = desk.getByRole("heading", { name: "Arbejdssæt" });
  await expect(page.locator(".bench-history-link")).toBeAttached();
  await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>(".bench-history-link")?.disabled);
  await link.press("Enter");
  await expect(heading).toBeFocused();
  await desk.getByRole("textbox", { name: "Vægt for sæt 3" }).fill("68,25");
  await desk.getByRole("textbox", { name: "Gentagelser for sæt 3" }).fill("6");
  await desk.getByRole("button", { name: "Marker sæt 3 som udført" }).click();
  await expect(desk.getByRole("timer")).toBeVisible();

  await page.reload();
  await expect(desk.getByRole("button", { name: "Fjern udført for sæt 3" })).toBeVisible();
  const summary = page.locator(".bench-disclosure > summary");
  await summary.press("Enter");
  await expect(page.locator(".bench-disclosure")).toHaveJSProperty("open", false);
  await page.goBack();
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport();
  await page.goForward();
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();

  await desk.getByRole("button", { name: "Afslut træning" }).click();
  await page.getByRole("dialog", { name: "Afslut træning?" })
    .getByRole("button", { name: "Afslut træning", exact: true }).click();
  const result = desk.getByRole("listitem").filter({ hasText: "68,25 kg × 6" });
  await expect(result).toContainText("Sæt 3");
  await desk.getByRole("button", { name: "Start næste træning" }).click();
  await desk.getByRole("button", { name: "Tidligere" }).click();
  const history = page.getByRole("dialog", { name: "Seneste registreringer" });
  await expect(history.getByRole("listitem").filter({ hasText: "68,25 kg × 6" }))
    .toContainText("Sæt 3");
});

test("the static example remains usable when the JavaScript bundle fails", async ({ page }) => {
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.goto("/#dit-saet");
  const fallback = page.locator(".bench-static");
  for (const value of ["60 kg × 8", "62,5 kg × 8", "2:00"]) {
    await expect(fallback.getByText(value, { exact: true })).toBeVisible();
  }
  await expect(fallback.getByText(/genindlæse siden/)).toBeVisible();
  await expect(page.locator(".bench-interactive")).toBeHidden();
  await expect(page.locator(".bench-motion-button")).toHaveCount(0);
});

test.describe("before JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the ordinary fragment link reaches the static set example", async ({ page, isMobile }) => {
    await page.goto("/");
    const link = page.locator(".film-transition").getByRole("link", { name: "Prøv sættet selv" });
    await expect(link).toHaveAttribute("href", "#dit-saet");
    if (isMobile) await link.tap();
    else await link.press("Enter");
    await expect(page).toHaveURL(/#dit-saet$/);
    const desk = page.locator("#dit-saet");
    await expect(desk.locator("dd").filter({ hasText: /62,5\s*kg/ })).toBeInViewport();
  });
});
