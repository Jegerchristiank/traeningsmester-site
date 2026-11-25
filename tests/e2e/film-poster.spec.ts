import { expect, test, type Locator, type Page } from "@playwright/test";

test.use({ browserName: "webkit", reducedMotion: "reduce" });

async function isolateFilm(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin;
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.origin === origin && !url.pathname.startsWith("/api/")
      ? route.continue()
      : route.abort();
  });
}

async function touchTarget(control: Locator) {
  const rect = await control.evaluate((el) => {
    const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    return {
      x, y, width, height,
      fullyVisible: left >= 0 && top >= 0 && right <= window.innerWidth && bottom <= window.innerHeight,
      reachable: el.contains(document.elementFromPoint(x, y)),
    };
  });
  expect(rect.width).toBeGreaterThanOrEqual(44);
  expect(rect.height).toBeGreaterThanOrEqual(44);
  expect(rect.fullyVisible).toBe(true);
  expect(rect.reachable).toBe(true);
  return rect;
}

test("the title and play control stay inside the photograph above the credits", async ({ page }, info) => {
  const mobile = info.project.name === "mobile";
  const sizes = mobile
    ? [[393, 644], [393, 730], [667, 309]]
    : [[3440, 900], [1440, 720]];
  const section = page.locator("#traeningsforloeb");
  await page.goto("/#traeningsforloeb");
  await section.locator("picture img").evaluate((image: HTMLImageElement) => image.decode());
  await page.evaluate(() => document.fonts.ready);

  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const play = section.getByRole("link", { name: "Afspil filmen", exact: true });
    await play.scrollIntoViewIfNeeded();
    const [picture, label, title, button, credits, practice] = await Promise.all([
      section.locator("picture").boundingBox(),
      section.locator(".cinema-intro > p").boundingBox(),
      section.getByRole("heading").boundingBox(),
      play.boundingBox(),
      section.locator(".cinema-credits").boundingBox(),
      page.locator(".bench-disclosure > summary").boundingBox(),
    ]);
    expect(label!.y).toBeGreaterThanOrEqual(picture!.y - 1);
    expect(title!.y + title!.height).toBeLessThanOrEqual(button!.y);
    expect(button!.y + button!.height).toBeLessThanOrEqual(picture!.y + picture!.height);
    expect(picture!.y + picture!.height).toBeLessThanOrEqual(credits!.y + 1);
    expect(credits!.y + credits!.height).toBeLessThanOrEqual(practice!.y + 1);
    await play.click({ trial: true });
  }
});

test("the inline player can switch Danish captions off and on during playback", async ({ page, baseURL }, info) => {
  await isolateFilm(page, baseURL!);
  await page.goto("/");
  const play = page.getByRole("link", { name: /^Se bænkpresfilmen/ });
  if (info.project.name === "mobile") await play.tap();
  else await play.click();

  const film = page.locator("#workout-film");
  const toggle = page.getByRole("button", { name: "Danske undertekster", exact: true });
  const captions = () => film.evaluate((el: HTMLVideoElement) => {
    const track = el.textTracks[0];
    return {
      mode: track.mode,
      paused: el.paused,
      text: (track.activeCues?.[0] as VTTCue | undefined)?.text,
    };
  });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(toggle).toHaveText(/\bTil\b/);
  await expect.poll(captions).toEqual({
    mode: "showing",
    paused: false,
    text: "Hvad løftede jeg sidst?",
  });
  await toggle.focus();
  await page.keyboard.press("Space");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect.poll(captions).toEqual({ mode: "disabled", paused: false, text: undefined });

  if (info.project.name === "mobile") await toggle.tap();
  else await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect.poll(captions).toEqual({
    mode: "showing",
    paused: false,
    text: "Jeg åbner mit program.",
  });
});

test("the default captions show the bench values as numbers below the product detail", async ({ page, baseURL }, info) => {
  await isolateFilm(page, baseURL!);
  await page.goto("/");
  const trigger = page.getByRole("link", { name: /^Se bænkpresfilmen/ });
  if (info.project.name === "mobile") await trigger.tap();
  else await trigger.click();

  const film = page.locator("#workout-film");
  await expect.poll(() => film.evaluate((video: HTMLVideoElement) => {
    const track = video.textTracks[0];
    const cues = Array.from(track.cues ?? []) as VTTCue[];
    return {
      duration: video.duration,
      mode: track.mode,
      count: cues.length,
      previous: cues[2]?.text,
      today: cues[3]?.text,
      positions: [2, 3, 4, 6].map((index) => [cues[index]?.line, cues[index]?.snapToLines]),
    };
  })).toEqual({
    duration: 35,
    mode: "showing",
    count: 8,
    previous: "Sidst var det 60 kg.\n8 gentagelser.",
    today: "I dag er det 62,5 kg.",
    positions: [[82, false], [82, false], [82, false], [82, false]],
  });
});

for (const height of [664, 844]) {
  test(`caption and access controls both fit the 390 × ${height} inline player`, async ({ page, baseURL }, info) => {
    test.skip(info.project.name !== "mobile", "Touch viewport regression");
    await page.setViewportSize({ width: 390, height });
    await isolateFilm(page, baseURL!);
    await page.goto("/");
    await page.getByRole("link", { name: /^Se bænkpresfilmen/ }).tap();
    const film = page.locator("#workout-film");
    await expect.poll(() => film.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(0.2);
    const startScroll = await page.evaluate(() => scrollY);
    const toggle = page.getByRole("button", { name: "Danske undertekster", exact: true });
    const off = await touchTarget(toggle);
    await page.touchscreen.tap(off.x, off.y);
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await film.evaluate((el: HTMLVideoElement) => { el.currentTime = el.duration - 0.15; });
    await expect.poll(() => film.evaluate((el: HTMLVideoElement) => el.ended)).toBe(true);
    const endToggle = await touchTarget(toggle);
    await page.touchscreen.tap(endToggle.x, endToggle.y);
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await film.evaluate((el: HTMLVideoElement) => el.ended)).toBe(true);
    const access = page.locator("#traeningsforloeb").getByRole("link", { name: /Få besked om adgang/ });
    await expect(access).toBeVisible();
    const cta = await touchTarget(access);
    expect(await page.evaluate(() => scrollY)).toBeCloseTo(startScroll, 0);
    await page.screenshot({ path: info.outputPath("end-before-tap.png") });
    await page.touchscreen.tap(cta.x, cta.y);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('input[type="email"]')).toBeFocused();
  });
}

test("retrying a failed caption download leaves playback running and captions off by choice", async ({ page, baseURL }, info) => {
  await isolateFilm(page, baseURL!);
  await page.clock.setFixedTime(new Date("2026-12-01T12:00:00+01:00"));
  const captionRequests: string[] = [];
  await page.route(/\/product\/film\/baenkpres-da\.vtt(?:\?|$)/, (route) => {
    captionRequests.push(route.request().url());
    return captionRequests.length <= 2
      ? route.fulfill({ status: 503, body: "Fixture unavailable" })
      : route.continue();
  });
  await page.goto("/");
  const film = page.locator("#workout-film");
  await film.evaluate((el: HTMLVideoElement) => {
    el.dataset.mediaEvents = "";
    for (const name of ["loadstart", "pause", "seeking", "playing"]) {
      el.addEventListener(name, () => { el.dataset.mediaEvents += `${name} `; });
    }
  });
  const play = page.getByRole("link", { name: /^Se bænkpresfilmen/ });
  if (info.project.name === "mobile") await play.tap();
  else await play.click();
  const toggle = page.getByRole("button", { name: "Danske undertekster", exact: true });
  const initialTrack = film.locator("track");
  const section = page.locator("#traeningsforloeb");
  const alert = section.getByRole("alert");
  const snapshot = () => film.evaluate((el: HTMLVideoElement) => {
    const track = el.querySelector("track")!;
    return {
      source: el.currentSrc, time: el.currentTime, paused: el.paused, muted: el.muted,
      mediaEvents: el.dataset.mediaEvents, error: el.error?.code,
      ready: track.readyState, mode: track.track.mode, active: track.track.activeCues?.length ?? 0,
    };
  });
  await expect.poll(() => snapshot().then((media) => media.ready)).toBe(3);
  await expect(alert).toHaveText("Danske undertekster kunne ikke indlæses.");
  await expect(toggle).toHaveText(/\bFejl\b/);
  await expect(initialTrack).toHaveCount(1);
  await expect.poll(() => snapshot().then((media) => media.time)).toBeGreaterThan(0.2);
  const before = await snapshot();

  const retry = section.getByRole("button", { name: /Hent igen/ });
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toBeFocused();
  await expect.poll(() => captionRequests.length).toBe(2);
  await expect(toggle).toHaveText(/\bFejl\b/);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toBeFocused();
  await expect.poll(snapshot).toMatchObject({
    source: before.source, paused: false, muted: false, mediaEvents: before.mediaEvents,
    error: undefined, ready: 2, mode: "disabled", active: 0,
  });
  expect((await snapshot()).time).toBeGreaterThan(before.time);
  expect(new Set(captionRequests).size).toBe(3);
  await expect(alert).toHaveCount(0);
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(toggle).toHaveText(/\bFra\b/);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(toggle).toHaveText(/\bTil\b/);
  await expect.poll(() => film.evaluate((el: HTMLVideoElement) =>
    (el.textTracks[0].activeCues?.[0] as VTTCue | undefined)?.text,
  )).toMatch(/Hvad løftede jeg sidst\?|Jeg åbner mit program\./);
  expect(captionRequests).toHaveLength(3);
});
