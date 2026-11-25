import { expect, test } from "@playwright/test";

const christmas = "2026-11-24T00:00:00+01:00";
const afterChristmas = "2027-01-07T00:00:00+01:00";

test.use({
  reducedMotion: "reduce",
  serviceWorkers: "block",
  timezoneId: "America/Los_Angeles",
});

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin && !url.pathname.startsWith("/api/")) {
      return route.continue();
    }
    return route.abort("blockedbyclient");
  });
});

test("the Danish Christmas window opens and expires once", async ({ page }) => {
  const season = page.locator("html");
  for (const [date, active] of [
    ["2026-11-23T23:59:59+01:00", false],
    [christmas, true],
    ["2027-01-06T23:59:59+01:00", true],
    [afterChristmas, false],
    ["2027-12-24T12:00:00+01:00", false],
  ] as const) {
    await page.clock.setFixedTime(new Date(date));
    await page.goto("/");
    if (active) {
      await expect(season).toHaveAttribute("data-season", "christmas");
    } else {
      await expect(season).not.toHaveAttribute("data-season");
    }
  }
});

for (const [action, boundary, active] of [
  ["opens", christmas, true],
  ["expires", afterChristmas, false],
] as const) {
  test(`the season ${action} at midnight in the same tab`, async ({ page }) => {
    const midnight = Date.parse(boundary);
    await page.clock.install({ time: midnight - 10_000 });
    await page.clock.pauseAt(midnight - 2_000);
    await page.goto("/");
    const season = page.locator("html");

    await page.clock.runFor(1_999);
    expect(await season.getAttribute("data-season")).toBe(active ? null : "christmas");
    await page.clock.runFor(1);
    expect(await season.getAttribute("data-season")).toBe(active ? "christmas" : null);
  });
}

test("the season refreshes when a page returns across a clock jump", async ({ page }) => {
  const during = Date.parse(christmas) + 60_000;
  await page.clock.install({ time: during - 5_000 });
  await page.clock.pauseAt(during);
  await page.goto("/");
  const season = page.locator("html");
  await expect(season).toHaveAttribute("data-season", "christmas");

  await page.clock.setSystemTime(new Date(afterChristmas));
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
  await expect(season).not.toHaveAttribute("data-season", { timeout: 1_000 });

  await page.clock.setSystemTime(during);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(season).toHaveAttribute("data-season", "christmas", { timeout: 1_000 });

  await page.clock.setSystemTime(new Date(afterChristmas));
  await page.evaluate(() => document.dispatchEvent(new Event("resume")));
  await expect(season).not.toHaveAttribute("data-season", { timeout: 1_000 });
});

test("the printed reading break carries a static paper tab in the Christmas edition", async ({ page }) => {
  const transition = page.locator(".film-transition");
  async function openCover(date: string) {
    await page.clock.setFixedTime(new Date(date));
    await page.goto("/");
    // The coordinated reading-break layout can leave only 20px above its copy.
    await page.addStyleTag({ content: ".film-transition { padding-block-start: 20px; }" });
  }
  const paper = () => transition.evaluate((node) => {
    const section = getComputedStyle(node);
    const tab = getComputedStyle(node, "::before");
    return {
      color: section.backgroundColor,
      ink: section.color,
      inset: parseFloat(section.paddingBlockStart),
      mark: tab.content,
      height: parseFloat(tab.height),
      events: tab.pointerEvents,
      animation: tab.animationName,
    };
  });

  await openCover(afterChristmas);
  const ordinary = await paper();
  expect(ordinary.mark).toBe("none");
  expect(ordinary.inset).toBe(20);

  await openCover(christmas);
  const seasonal = await paper();
  expect(seasonal.mark).toBe('""');
  expect(seasonal.color).not.toBe(ordinary.color);
  expect(seasonal.ink).toBe(ordinary.ink);
  expect(seasonal.height + 8).toBeLessThanOrEqual(seasonal.inset);
  expect(seasonal.events).toBe("none");
  expect(seasonal.animation).toBe("none");

  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  expect((await paper()).mark).toBe("none");
  expect(await page.locator(".hero-copy").evaluate(
    (node) => getComputedStyle(node, "::before").content,
  )).toBe("none");
});

test("the Christmas decoration stays on the home entry route", async ({ page }) => {
  await page.clock.setFixedTime(new Date(christmas));
  await page.goto("/privatliv");
  await expect(page.getByRole("heading", { name: "Privatliv", exact: true })).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-season");
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-season", "christmas");
});

test("narrow landscape covers keep the Christmas heart clear of the motion control", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.setFixedTime(new Date(christmas));
  const toggle = page.locator(".cover-motion-toggle");
  const video = page.locator("#cover-film");
  const cover = page.locator(".hero-copy");

  const clearance = () => cover.evaluate((node) => {
    const mark = getComputedStyle(node, "::before");
    const masthead = document.querySelector(".header-inner")!;
    const mastheadContent = getComputedStyle(masthead, "::before").content;
    if (mark.content !== '""') return { content: mark.content, mastheadContent };

    const secondLine = document.createRange();
    secondLine.selectNodeContents(node.querySelector("h1 span")!);
    const lead = node.querySelector(".hero-lead")!.getBoundingClientRect();
    const control = document.querySelector(".cover-motion-toggle")!.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    const halfSize = parseFloat(mark.width) / 2;
    const matrix = new DOMMatrixReadOnly(mark.transform);
    const halfWidth = halfSize * (Math.abs(matrix.a) + Math.abs(matrix.c));
    const halfHeight = halfSize * (Math.abs(matrix.b) + Math.abs(matrix.d));
    const centerX = box.right - parseFloat(mark.insetInlineEnd) - halfSize;
    const centerY = box.top + parseFloat(mark.insetBlockStart) + halfSize;
    return {
      content: mark.content,
      mastheadContent,
      besideHeadline: centerX - halfWidth - secondLine.getBoundingClientRect().right,
      belowControl: centerY - halfHeight - control.bottom,
      aboveLead: lead.top - (centerY + halfHeight),
      pointerEvents: mark.pointerEvents,
    };
  });

  for (const [width, height] of [[320, 210], [400, 260], [447, 298], [448, 298]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => document.fonts.ready);
    await expect(toggle).toBeVisible();
    if (await video.evaluate((node: HTMLVideoElement) => node.paused)) await toggle.click();
    await expect(toggle).toHaveAttribute("aria-label", "Sæt baggrundsfilmen på pause");

    const playing = await clearance();
    if (width < 448) {
      expect(playing).toMatchObject({ content: '""', mastheadContent: "none", pointerEvents: "none" });
      expect(playing.besideHeadline).toBeGreaterThanOrEqual(4);
      expect(playing.belowControl).toBeGreaterThanOrEqual(8);
      expect(playing.aboveLead).toBeGreaterThanOrEqual(0);
    } else {
      expect(playing).toEqual({ content: "none", mastheadContent: '""' });
    }

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-label", "Afspil baggrundsfilmen");
    await expect(video).toHaveJSProperty("paused", true);
    expect(await clearance()).toEqual(playing);
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-label", "Sæt baggrundsfilmen på pause");
    await expect(video).toHaveJSProperty("paused", false);

    await expect(page.locator(".header-login")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test("the closing repeats the paper weave clear of the signup action", async ({ page }) => {
  const closing = page.locator(".closing");
  const mark = () => closing.evaluate((node) => {
    const ornament = getComputedStyle(node, "::before");
    const inner = node.querySelector(".closing-inner")!;
    return {
      content: ornament.content,
      height: parseFloat(ornament.height),
      clearance: parseFloat(getComputedStyle(inner).paddingBlockStart),
      animation: ornament.animationName,
      events: ornament.pointerEvents,
    };
  });

  await page.clock.setFixedTime(new Date(afterChristmas));
  await page.goto("/");
  expect((await mark()).content).toBe("none");

  await page.clock.setFixedTime(new Date(christmas));
  await page.goto("/");
  const seasonal = await mark();
  expect(seasonal.content).toBe('""');
  expect(seasonal.height + 8).toBeLessThanOrEqual(seasonal.clearance);
  expect(seasonal.animation).toBe("none");
  expect(seasonal.events).toBe("none");

  const action = closing.getByRole("link", { name: "Få besked om adgang" });
  await action.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Din e-mail", { exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(action).toBeFocused();

  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  expect((await mark()).content).toBe("none");
});

test("short covers show the Christmas heart without obstructing navigation", async ({ page }) => {
  const masthead = page.locator(".header-inner");
  const heroCopy = page.locator(".hero-copy");
  const menu = page.locator(".contents-menu");
  const summary = menu.locator("summary");
  const access = page.locator(".hero-access-link");
  const film = page.locator("#workout-film");

  for (const [width, height] of [[667, 375], [480, 270]]) {
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date(afterChristmas));
    await page.goto("/");
    expect(await masthead.evaluate((node) => getComputedStyle(node, "::before").content)).toBe("none");

    await page.clock.setFixedTime(new Date(christmas));
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-season", "christmas");
    expect(await masthead.evaluate((node) => {
      const mark = getComputedStyle(node, "::before");
      return [mark.content, mark.pointerEvents, mark.animationName];
    })).toEqual(['""', "none", "none"]);
    expect(await heroCopy.evaluate((node) => getComputedStyle(node, "::before").content)).toBe("none");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(menu).toHaveJSProperty("open", true);
    await page.keyboard.press("Tab");
    await expect(menu.getByRole("link", { name: "Sådan virker appen" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveJSProperty("open", false);
    await expect(summary).toBeFocused();

    await access.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Din e-mail", { exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(access).toBeFocused();

    await page.locator(".bench-link").click();
    await expect(page).toHaveURL(/#traeningsforloeb$/);
    await expect.poll(() => film.evaluate((video: HTMLVideoElement) =>
      !video.paused && video.currentTime > 0.1,
    )).toBe(true);
  }

  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.goto("/");
  expect(await masthead.evaluate((node) => getComputedStyle(node, "::before").content)).toBe("none");
  expect(await heroCopy.evaluate((node) => getComputedStyle(node, "::before").content)).toBe("none");
});

test("the season keeps the cover readable and signup usable in both states", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const copy = page.locator(".hero-copy");
  const trigger = page.locator(".hero-access-link");
  const footer = page.locator(".story-footer");
  const signup = page.getByRole("dialog");
  const submit = page.getByRole("button", { name: "Få besked om adgang" });
  const error = page.locator("#access-error");
  const email = page.getByLabel("Din e-mail", { exact: true });
  const success = page.getByRole("heading", { name: "Du er skrevet op." });
  const syntheticAddress = "saeson@example.test";

  async function visibleCover() {
    await page.goto("/");
    await expect(page).toHaveTitle("Træningsmester — Træn videre fra sidste gang.");
    await expect(copy.getByRole("heading", { level: 1 })).toBeInViewport();
    await expect(trigger).toBeInViewport();
    await page.locator(".focus-photo").evaluate((image: HTMLImageElement) => image.decode());
    await page.evaluate(() => document.fonts.ready);
    return copy.evaluate((node) => {
      const decoration = getComputedStyle(node, "::before");
      const heading = node.querySelector("h1")!;
      const lead = node.querySelector(".hero-lead")!;
      const photo = document.querySelector(".cover-visual")!;
      return {
        headingColor: getComputedStyle(heading).color,
        leadColor: getComputedStyle(lead).color,
        photoScrim: getComputedStyle(photo, "::after").backgroundImage,
        titleTop: heading.getBoundingClientRect().top,
        ctaTop: document.querySelector(".hero-access-link")!.getBoundingClientRect().top,
        content: decoration.content,
        pointerEvents: decoration.pointerEvents,
        animation: decoration.animationName,
        horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
  }

  let requests = 0;
  await page.route("**/api/waitlist", (route) => {
    requests++;
    if (requests % 2 === 1) return route.abort("internetdisconnected");
    return route.fulfill({ json: { ok: true, confirmation: "accepted" } });
  });

  async function signupAfterConnectionError(capture = false) {
    await expect(signup).toBeHidden();
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(email).toBeFocused();
    await email.fill(syntheticAddress);
    await page.locator("#access-consent").check();
    await submit.click();
    await expect(error).toContainText("kunne ikke få svar");
    await expect(email).toHaveValue(syntheticAddress);
    await expect(success).toHaveCount(0);
    const errorColor = await error.evaluate((node) => getComputedStyle(node).color);
    if (capture) {
      await page.screenshot({ path: info.outputPath("signup-connection-error.png") });
    }
    await submit.click();
    await expect(success).toBeFocused();
    const successMark = await page.locator(".access-success").evaluate((node) => {
      const mark = getComputedStyle(node, "::before");
      return { color: mark.color, fill: mark.backgroundColor, content: mark.content };
    });
    if (capture) {
      await page.screenshot({ path: info.outputPath("signup-confirmed-fixture.png") });
    }
    await signup.getByRole("button", { name: "Luk vinduet" }).click();
    await expect(trigger).toBeFocused();
    return { errorColor, successMark };
  }

  await page.clock.setFixedTime(new Date(afterChristmas));
  const { content: normalContent, pointerEvents: _pointerEvents, ...normalCover } =
    await visibleCover();
  await expect(footer).toHaveCSS("background-color", "rgb(18, 35, 41)");
  expect(normalContent).toBe("none");
  expect(normalCover.horizontalOverflow).toBe(false);
  const normalSignup = await signupAfterConnectionError();

  await page.clock.setFixedTime(new Date(christmas));
  const { content, pointerEvents, ...seasonalCover } = await visibleCover();
  await expect(footer).toHaveCSS("background-color", "rgb(27, 45, 35)");
  expect(content).toBe('""');
  expect(pointerEvents).toBe("none");
  expect(seasonalCover.animation).toBe("none");
  expect(seasonalCover).toEqual(normalCover);
  await expect(page.locator(".cover-motion-toggle")).toBeHidden();
  await page.screenshot({ path: info.outputPath("seasonal-cover.png") });
  expect(await signupAfterConnectionError(true)).toEqual(normalSignup);
  expect(requests).toBe(4);
  expect(errors).toEqual([]);
});
