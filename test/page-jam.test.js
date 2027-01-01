// The Jam tab's set-up in the AIOE apps test kit's fake host, which runs the page in headless Chromium as the shell
// would. The kit comes from a local AIOE checkout, by path: AIOE_HOME, else ../AIOE beside this repository, with its
// packages installed (npm install) and its Chromium (npx playwright install chromium). Without a checkout, or on a Node
// that can't run TypeScript, this test is skipped. Run with `npm test`.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { pathToFileURL } = require("node:url");

const APP = resolve(__dirname, "..");
const AIOE = resolve(process.env.AIOE_HOME || join(APP, "..", "AIOE"));
const KIT = join(AIOE, "spec", "apps", "test-kit", "index.ts");
const skip = !process.features.typescript
  ? `Node ${process.version} can't run the kit's TypeScript: use Node 24`
  : existsSync(KIT) ? false : `no AIOE checkout at ${AIOE}: set AIOE_HOME`;

/** The notes on the neck: each different label, sorted, and the labels of the roots. */
const marks = (frame) =>
  frame.$eval("#neck svg", (svg) => {
    const labels = (selector) => [...new Set([...svg.querySelectorAll(selector)].map((g) => g.textContent.trim()))].sort();
    return { notes: labels("g.note"), roots: labels('g.note[data-role="R"]'), rootSquares: svg.querySelectorAll('g.note[data-role="R"] rect').length };
  });

/** Where the neck sits on the page. */
const neckBox = (frame) =>
  frame.$eval("#neck", (el) => {
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top + scrollY), height: Math.round(r.height), width: Math.round(r.width) };
  });

/** Each tab's controls at their own height, not the shared cell's, by tab. */
const controlHeights = (frame) =>
  frame.$$eval(".layer", (layers) => layers.map((layer) => {
    layer.style.alignSelf = "start";
    const h = layer.getBoundingClientRect().height;
    layer.style.alignSelf = "";
    return Math.round(h);
  }));

/** The bar grid: each line's bars as "number name". */
const grid = (frame) =>
  frame.$$eval("#below .bars .bar-line", (lines) =>
    lines.map((line) => [...line.querySelectorAll(".bar")].map((b) => b.innerText.replace(/\s+/g, " ").trim())));

const click = (frame, act, val) => frame.locator(`[data-act="${act}"]${val === undefined ? "" : `[data-val="${val}"]`}:visible`).first().click();

test("the Jam tab: key, progression and scale, the scale on the neck and the bars under it", { skip, timeout: 60_000 }, async () => {
  const { startFakeHost } = await import(pathToFileURL(KIT).href);
  const host = await startFakeHost({ app: APP, record: true });
  const { frame, page } = host;
  try {
    await frame.getByText("Triads in C major").waitFor({ timeout: 10_000 });

    // After Progressions, and the neck stays put, wide and on a phone.
    const names = await frame.locator('[data-act="tab"]').allInnerTexts();
    assert.equal(names[names.indexOf("Progressions") + 1], "Jam", "Jam comes after Progressions");
    for (const size of [{ width: 1200, height: 900 }, { width: 900, height: 900 }, { width: 600, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await click(frame, "tab", "triads");
      const triadsNeck = await neckBox(frame);
      await click(frame, "tab", "jam");
      assert.deepEqual(await neckBox(frame), triadsNeck, `the neck stays put at ${size.width}px`);
      const heights = await controlHeights(frame);
      const jam = heights[names.indexOf("Jam")];
      assert.ok(jam <= Math.max(heights[0], heights[1]), `Jam's controls (${jam}px) are no taller than the tallest tab's at ${size.width}px`);
    }
    await page.setViewportSize({ width: 1200, height: 900 });

    const tab = frame.locator('[data-act="tab"][data-val="jam"]');
    assert.equal(await tab.getAttribute("aria-selected"), "true");
    const layer = frame.locator(".layer:not([hidden])");
    await frame.getByRole("heading", { name: "Jam in C major" }).waitFor();

    // The progression list follows the key's mode.
    const progressions = () => layer.locator('select[data-act="jamProgression"] option').allTextContents();
    assert.deepEqual(await progressions(), ["Three-chord trick", "Pop progression", "'50s progression", "Minor-feel pop", "2–5–1", "Rock",
      "Slow-change 12-bar blues", "Quick-change 12-bar blues"]);
    await click(frame, "mode", "minor");
    assert.deepEqual(await progressions(), ["Minor three-chord", "Minor pop", "Aeolian rock", "Down and back", "Minor 2–5–1", "Minor 12-bar blues"]);
    await frame.getByRole("heading", { name: "Jam in C minor" }).waitFor();
    await layer.locator('[data-act="jamProgression"]').selectOption("minor-blues");
    assert.deepEqual(await grid(frame), [
      ["1m Cm", "1m Cm", "1m Cm", "1m Cm"], ["4m Fm", "4m Fm", "1m Cm", "1m Cm"], ["♭6 A♭", "5m Gm", "1m Cm", "5m Gm"],
    ], "12 bars in 3 lines of 4");
    await click(frame, "mode", "major");
    assert.equal(await layer.locator('[data-act="jamProgression"]').inputValue(), "three-chord", "a progression not in the mode's list falls back to its first");

    // A 4-chord progression is one line of 4 bars; the blues names its chords as 7ths. Bar 1 is marked as the start.
    await layer.locator('[data-act="jamProgression"]').selectOption("pop");
    assert.deepEqual(await grid(frame), [["1 C", "5 G", "6m Am", "4 F"]]);
    await click(frame, "key", 9);
    await layer.locator('[data-act="jamProgression"]').selectOption("blues");
    const bars = await grid(frame);
    assert.equal(bars.length, 3);
    assert.ok(bars.every((line) => line.length === 4));
    assert.deepEqual(bars.flat().slice(0, 5), ["1⁷ A7", "1⁷ A7", "1⁷ A7", "1⁷ A7", "4⁷ D7"]);
    const barEls = frame.locator("#below .bar");
    assert.equal(await barEls.first().getAttribute("aria-label"), "Bar 1 of 12, the start: 1⁷, A7");
    assert.equal(await barEls.nth(1).getAttribute("aria-label"), "Bar 2 of 12: 1⁷, A7");
    assert.equal(await frame.locator("#below .bar.start").count(), 1, "bar 1 is marked as the start");
    assert.equal(await frame.locator('#below [aria-current]').count(), 0, "nothing is lit yet");

    // The neck shows the main scale on the key, its root as the rounded square.
    const neck = await marks(frame);
    assert.deepEqual(neck.notes, ["A", "B", "C♯", "D", "E", "F♯", "G♯"]);
    assert.deepEqual(neck.roots, ["A"]);
    assert.ok(neck.rootSquares > 0, "the root is a square");

    // The scale is shared with the Scales tab, both ways.
    await layer.locator('[data-act="jamScale"]').selectOption("minpent");
    assert.deepEqual((await marks(frame)).notes, ["A", "C", "D", "E", "G"]);
    await click(frame, "tab", "scales");
    await frame.getByRole("heading", { name: "A minor pentatonic scale" }).waitFor();
    assert.equal(await frame.locator('.layer:not([hidden]) [data-act="scale"][data-val="minpent"]').getAttribute("aria-pressed"), "true");
    await click(frame, "scale", "mixolydian");
    await click(frame, "tab", "jam");
    assert.equal(await layer.locator('[data-act="jamScale"]').inputValue(), "mixolydian");
    assert.deepEqual((await marks(frame)).notes, ["A", "B", "C♯", "D", "E", "F♯", "G"]);
    assert.equal(await layer.locator('[data-act="jamProgression"]').inputValue(), "blues", "the progression stays");

    // Dark theme: still drawn.
    await page.evaluate(() => window.__aioeHostSend({ jsonrpc: "2.0", method: "ui/notifications/host-context-changed", params: { theme: "dark" } }));
    assert.ok((await marks(frame)).notes.length > 0);

    assert.deepEqual(host.record.uncaught, []);
    assert.deepEqual(host.record.refused, []);
    assert.deepEqual(host.record.blocked, []);
  } finally {
    await host.teardown();
  }
});

test("the Jam tab's tempo: a number box, a slider and tap tempo, kept in step", { skip, timeout: 60_000 }, async () => {
  const { startFakeHost } = await import(pathToFileURL(KIT).href);
  const host = await startFakeHost({ app: APP, record: true });
  const { frame, page } = host;
  try {
    await frame.getByText("Triads in C major").waitFor({ timeout: 10_000 });
    await page.clock.install({ time: new Date("2027-01-01T00:00:00Z") });
    await click(frame, "tab", "jam");
    const layer = frame.locator(".layer:not([hidden])");
    const box = layer.locator('[data-act="jamTempo"]');
    const slider = layer.locator('[data-act="jamTempoSlider"]');
    const tempo = async () => ({ box: await box.inputValue(), slider: await slider.inputValue() });
    assert.deepEqual(await tempo(), { box: "80", slider: "80" }, "80 bpm to start");
    assert.equal(await slider.getAttribute("min"), "40");
    assert.equal(await slider.getAttribute("max"), "220");

    // Typing a tempo moves the slider when it is committed.
    await box.fill("132");
    await box.press("Tab");
    assert.deepEqual(await tempo(), { box: "132", slider: "132" });
    assert.equal(await slider.getAttribute("aria-valuetext"), "132 beats a minute");

    // Moving the slider updates the box.
    await slider.focus();
    await slider.press("ArrowRight");
    assert.deepEqual(await tempo(), { box: "133", slider: "133" });
    await slider.fill("90");
    assert.deepEqual(await tempo(), { box: "90", slider: "90" });

    // Out of range typing is clamped; nothing typed reverts.
    await box.fill("300");
    await box.press("Tab");
    assert.deepEqual(await tempo(), { box: "220", slider: "220" });
    await box.fill("12");
    await box.press("Tab");
    assert.deepEqual(await tempo(), { box: "40", slider: "40" });
    await box.fill("");
    await box.press("Tab");
    assert.deepEqual(await tempo(), { box: "40", slider: "40" }, "a non-number reverts to the last good value");

    // Tapping, on the fake clock, paused so only runFor moves it: one tap changes nothing, steady taps 500 ms apart
    // set 120 bpm.
    await page.clock.pauseAt(new Date("2027-01-01T01:00:00Z"));
    const tap = layer.locator('[data-act="jamTap"]');
    await tap.click();
    assert.deepEqual(await tempo(), { box: "40", slider: "40" }, "one tap is not enough");
    for (let i = 0; i < 3; i++) {
      await page.clock.runFor(500);
      await tap.click();
    }
    assert.deepEqual(await tempo(), { box: "120", slider: "120" });

    // After a gap of over 2 seconds the taps start again: 750 ms apart is 80 bpm.
    await page.clock.runFor(2500);
    await tap.click();
    assert.deepEqual(await tempo(), { box: "120", slider: "120" }, "the first tap after a gap changes nothing");
    await page.clock.runFor(750);
    await tap.click();
    assert.deepEqual(await tempo(), { box: "80", slider: "80" });

    // The tempo stays through a redraw.
    await click(frame, "mode", "minor");
    assert.deepEqual(await tempo(), { box: "80", slider: "80" });

    assert.deepEqual(host.record.uncaught, []);
    assert.deepEqual(host.record.refused, []);
    assert.deepEqual(host.record.blocked, []);
  } finally {
    await host.teardown();
  }
});
