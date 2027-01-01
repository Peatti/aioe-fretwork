// The Progressions tab in the AIOE apps test kit's fake host, which runs the page in headless Chromium as the shell would.
// Playing is timed by Playwright's clock, installed on the page, so the test moves time on itself. The kit comes from a
// local AIOE checkout, by path: AIOE_HOME, else ../AIOE beside this repository, with its packages installed (npm install)
// and its Chromium (npx playwright install chromium). Without a checkout, or on a Node that can't run TypeScript, this
// test is skipped. Run with `npm test`.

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

/** The labels of the solid dots on the neck, those marked as staying, and the outlined ones of the next chord, sorted. */
const marks = (frame) =>
  frame.$eval("#neck svg", (svg) => {
    const labels = (selector) => [...svg.querySelectorAll(selector)].map((g) => g.textContent.trim()).sort();
    return { now: [...new Set(labels("g.note"))], stays: [...new Set(labels("g.note.stays"))], next: [...new Set(labels("g.next-note"))], count: labels("g.note").length };
  });

/** Where the neck sits on the page. */
const neckBox = (frame) =>
  frame.$eval("#neck", (el) => {
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top + scrollY), height: Math.round(r.height), width: Math.round(r.width) };
  });

/** Each tab's controls at their own height, not the shared cell's: the tallest sets where the neck sits. */
const controlHeights = (frame) =>
  frame.$$eval(".layer", (layers) => layers.map((layer) => {
    layer.style.alignSelf = "start";
    const h = layer.getBoundingClientRect().height;
    layer.style.alignSelf = "";
    return Math.round(h);
  }));

/** The step marked as current: its index and chord. */
const current = (frame) =>
  frame.$eval('#below [aria-current="step"]', (b) => ({ step: Number(b.dataset.val), chord: b.querySelector(".name").textContent }));

const focused = (frame) => frame.evaluate(() => document.activeElement?.dataset?.act ?? null);
const click = (frame, act, val) => frame.locator(`[data-act="${act}"]${val === undefined ? "" : `[data-val="${val}"]`}:visible`).first().click();
const text = (locator) => locator.innerText().then((t) => t.replace(/\s+/g, " ").trim());

test("the Progressions tab: step and play through the changes", { skip, timeout: 60_000 }, async () => {
  const { startFakeHost } = await import(pathToFileURL(KIT).href);
  const host = await startFakeHost({ app: APP, record: true });
  const { frame, page } = host;
  try {
    await frame.getByText("Triads in C major").waitFor({ timeout: 10_000 });
    await page.clock.install();

    // The same frame as the other tabs, wide and on a phone.
    for (const size of [{ width: 1200, height: 900 }, { width: 900, height: 900 }, { width: 600, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await click(frame, "tab", "triads");
      const triadsNeck = await neckBox(frame);
      await click(frame, "tab", "progressions");
      assert.deepEqual(await neckBox(frame), triadsNeck, `the neck stays put at ${size.width}px`);
      for (const showNext of [false, true]) {
        if (showNext) await click(frame, "showNext");
        const [triads, scales, , , , progressions] = await controlHeights(frame);
        assert.ok(progressions <= Math.max(triads, scales), `Progressions' controls (${progressions}px) are no taller than the tallest tab's at ${size.width}px`);
      }
      await click(frame, "showNext");
    }
    await page.setViewportSize({ width: 1200, height: 900 });

    const tab = frame.locator('[data-act="tab"][data-val="progressions"]');
    assert.equal(await tab.getAttribute("aria-selected"), "true");
    assert.equal(await tab.locator(".soon").count(), 0, "no soon badge");
    assert.equal(await tab.getAttribute("aria-label"), null, "not marked as coming soon");
    const layer = frame.locator(".layer:not([hidden])");
    await frame.getByRole("heading", { name: "Three-chord trick in C major" }).waitFor();
    assert.deepEqual(
      await layer.locator('select[data-act="progression"] option').allTextContents(),
      ["Three-chord trick: Rock, folk and country", "Pop progression: Countless pop songs", "'50s progression: Doo-wop and ballads",
        "Minor-feel pop: The pop progression starting on the 6m", "2–5–1: The jazz turnaround", "Rock: Classic rock: down from the 5 to the 4",
        "Slow-change 12-bar blues: Blues and rock 'n' roll, one chord a bar", "Quick-change 12-bar blues: The 12-bar blues with the 4 in bar 2"],
    );
    const steps = frame.locator('#below [data-act="step"]');
    assert.deepEqual(await steps.evaluateAll((bs) => bs.map((b) => b.innerText.replace(/\s+/g, " ").trim())), ["1 C", "4 F", "5 G"]);
    assert.deepEqual(await current(frame), { step: 0, chord: "C" });
    assert.deepEqual((await marks(frame)).now, ["C", "E", "G"], "the current chord, solid, on the whole neck");
    assert.match(await text(frame.locator("#prog-now")), /^C = C \(R\) · E \(3\) · G \(5\) Next: F\. C stays\.$/);

    // Next and Previous go round at the ends, and a screen reader hears each chord.
    const announce = frame.locator("#announce");
    await click(frame, "next");
    assert.deepEqual(await current(frame), { step: 1, chord: "F" });
    assert.equal(await announce.textContent(), "F, step 2 of 3");
    assert.equal(await focused(frame), "next", "the focus stays on Next");
    await click(frame, "next");
    await click(frame, "next");
    assert.deepEqual(await current(frame), { step: 0, chord: "C" }, "Next goes round from the last step to the first");
    await click(frame, "prev");
    assert.deepEqual(await current(frame), { step: 2, chord: "G" }, "Previous goes round from the first to the last");
    assert.equal(await announce.textContent(), "G, step 3 of 3");
    await steps.nth(1).click();
    assert.deepEqual(await current(frame), { step: 1, chord: "F" }, "tapping a step goes to it");
    assert.equal(await steps.nth(1).getAttribute("aria-label"), "Step 2 of 3: 4, F");
    const said = await announce.textContent();
    await steps.nth(1).click();
    assert.notEqual(await announce.textContent(), said, "the same chord again is heard again");
    assert.equal((await announce.textContent()).trim(), "F, step 2 of 3");
    assert.deepEqual((await marks(frame)).now, ["A", "C", "F"]);

    // Show next chord: the notes of the chord after it outlined, a note in both marked as staying.
    await click(frame, "showNext");
    assert.deepEqual(await marks(frame), { ...(await marks(frame)), now: ["A", "C", "F"], stays: [], next: ["B", "D", "G"] }, "F to G: nothing stays");
    await click(frame, "step", 0);
    assert.deepEqual(await marks(frame), { ...(await marks(frame)), now: ["C", "E", "G"], stays: ["C"], next: ["A", "F"] }, "C to F: C stays");
    assert.equal(await layer.locator(".legend").innerText().then((t) => /Next chord/.test(t) && /Stays/.test(t)), true, "the legend says so");

    // Close shapes on strings 1–3: one shape per chord, the same whether reached by playing or by a jump.
    await click(frame, "shapeSet", "1-3");
    let m = await marks(frame);
    assert.equal(m.count, 3, "one three-note shape");
    assert.deepEqual(m.now, ["C", "E", "G"]);
    assert.match(await text(frame.locator("#prog-now")), /Frets e 0 · B 1 · G 0/);
    assert.deepEqual(m.stays, ["C"], "in a close shape, the finger that stays put is ringed");
    assert.match(await text(frame.locator("#prog-now")), /Next: F\. C stays\./, "and named");
    await click(frame, "step", 1);
    assert.deepEqual((await marks(frame)).stays, []);
    assert.match(await text(frame.locator("#prog-now")), /Next: G\. No finger stays put\./);
    await click(frame, "step", 2);
    assert.match(await text(frame.locator("#prog-now")), /Frets e 3 · B 3 · G 4/, "jumping to G gives the shape playing to it would");
    await click(frame, "step", 0);

    // Play, with a controlled clock: 80 beats a minute and 4 beats a chord to start, so a beat every 750 ms.
    assert.equal(await layer.locator('[data-act="tempo"]').inputValue(), "80");
    assert.equal(await layer.locator('[data-act="beats"][data-val="4"]').getAttribute("aria-pressed"), "true");
    const beat = frame.locator("#prog-beat");
    assert.equal(await text(beat), "Beat 1 of 4");
    await page.setViewportSize({ width: 390, height: 844 });
    await frame.locator("#neck").evaluate((el) => { el.scrollLeft = 200; });
    const scrollY = await frame.evaluate(() => scrollY);
    await layer.locator('[data-act="play"]').focus();
    await page.keyboard.press("Enter");
    assert.equal(await text(layer.locator('[data-act="play"]')), "❚❚ Pause");
    assert.equal(await focused(frame), "play", "Pause has the focus");
    const heard = await announce.textContent();
    await page.clock.runFor(750);
    assert.equal(await text(beat), "Beat 2 of 4");
    assert.deepEqual(await current(frame), { step: 0, chord: "C" });
    await page.clock.runFor(750 * 3);
    assert.deepEqual(await current(frame), { step: 1, chord: "F" }, "on to the next chord after four beats");
    assert.equal(await text(beat), "Beat 1 of 4");
    assert.match(await text(frame.locator("#prog-now")), /^F = /);
    assert.equal(await focused(frame), "play", "a beat doesn't take the focus from Pause");
    assert.equal(await frame.locator("#neck").evaluate((el) => el.scrollLeft), 200, "or scroll the neck back");
    assert.equal(await frame.evaluate(() => scrollY), scrollY, "or the page");
    assert.equal(await announce.textContent(), heard, "a screen reader doesn't hear every chord while playing");
    await page.setViewportSize({ width: 1200, height: 900 });

    // Tempo: 120 beats a minute is a beat every 500 ms.
    await layer.locator('[data-act="tempo"]').fill("120");
    assert.equal(await text(layer.locator("#prog-tempo")), "120");
    assert.equal(await layer.locator('[data-act="tempo"]').getAttribute("aria-valuetext"), "120 beats a minute");
    await page.clock.runFor(500);
    assert.equal(await text(beat), "Beat 2 of 4");
    await page.clock.runFor(500);
    assert.equal(await text(beat), "Beat 3 of 4");

    // 2 beats a chord, and going round at the end.
    await click(frame, "beats", "2");
    assert.equal(await text(beat), "Beat 2 of 2");
    await page.clock.runFor(500);
    assert.deepEqual(await current(frame), { step: 2, chord: "G" });
    await page.clock.runFor(500 * 2);
    assert.deepEqual(await current(frame), { step: 0, chord: "C" }, "from the last chord round to the first");
    assert.match(await text(frame.locator("#prog-now")), /Frets e 0 · B 1 · G 0/, "with its first shape again");

    // Pause: time goes on, the chord doesn't.
    await click(frame, "play");
    assert.equal(await text(layer.locator('[data-act="play"]')), "▶ Play");
    await page.clock.runFor(5000);
    assert.deepEqual(await current(frame), { step: 0, chord: "C" });
    assert.equal(await text(beat), "Beat 1 of 2");

    // Leaving the tab stops it, and so do changing the key, the mode or the progression, and hiding the app.
    const stopsOn = async (what, act) => {
      await click(frame, "play");
      const before = await text(beat);
      await page.clock.runFor(500);
      assert.notEqual(await text(beat), before, `playing before ${what}`);
      await act();
      const at = await current(frame);
      await page.clock.runFor(5000);
      assert.deepEqual(await current(frame), at, `${what} stops it`);
      assert.equal(await text(layer.locator('[data-act="play"]')), "▶ Play", `${what} shows Play`);
    };
    await stopsOn("leaving the tab", async () => {
      await click(frame, "tab", "scales");
      await page.clock.runFor(5000);
      await click(frame, "tab", "progressions");
    });
    await stopsOn("changing the key", () => click(frame, "key", 7));
    await frame.getByRole("heading", { name: "Three-chord trick in G major" }).waitFor();
    await stopsOn("changing the mode", () => click(frame, "mode", "minor"));
    await frame.getByRole("heading", { name: "Minor three-chord in G minor" }).waitFor();
    await stopsOn("changing the progression", () => layer.locator('[data-act="progression"]').selectOption("minor-blues"));
    await frame.getByRole("heading", { name: "Minor 12-bar blues in G minor" }).waitFor();
    assert.equal(await steps.count(), 12);
    assert.deepEqual((await steps.evaluateAll((bs) => bs.map((b) => b.querySelector(".name").textContent))).join(" "),
      "Gm Gm Gm Gm Cm Cm Gm Gm E♭ Dm Gm Dm", "the minor blues keeps its minor chords");
    assert.equal(await frame.locator("#below .steps").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length), 4, "four bars to a line");
    await stopsOn("hiding the app", () => frame.evaluate(() => {
      Object.defineProperty(document, "hidden", { value: true, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
      delete document.hidden;
    }));

    // Notes spelled as theory.js spells them, and the labels switch carries across tabs.
    await click(frame, "mode", "major");
    await click(frame, "key", 6);
    await click(frame, "shapeSet", "all");
    await click(frame, "step", 0);
    await frame.getByRole("heading", { name: "Three-chord trick in F♯ major" }).waitFor();
    assert.deepEqual((await marks(frame)).now, ["A♯", "C♯", "F♯"]);
    assert.match(await text(frame.locator("#prog-now")), /Next: B\. F♯ stays\./);
    await click(frame, "labels", "intervals");
    await click(frame, "tab", "triads");
    assert.equal(await frame.locator('.layer:not([hidden]) [data-act="labels"][data-val="intervals"]').getAttribute("aria-pressed"), "true");
    await click(frame, "tab", "progressions");
    assert.deepEqual((await marks(frame)).now, ["3", "5", "R"]);

    // The major blues forms name their chords as dominant 7ths.
    await layer.locator('[data-act="progression"]').selectOption("quick-change");
    await frame.getByRole("heading", { name: "Quick-change 12-bar blues in F♯ major" }).waitFor();
    assert.deepEqual((await steps.evaluateAll((bs) => bs.map((b) => b.innerText.replace(/\s+/g, " ").trim()))).slice(0, 4),
      ["1⁷ F♯7", "4⁷ B7", "1⁷ F♯7", "1⁷ F♯7"]);
    assert.equal(await steps.count(), 12);

    // Chords fade in, unless the user asked for less motion.
    const animation = () => frame.$eval("#neck svg .note", (g) => getComputedStyle(g).animationName);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    assert.equal(await animation(), "chord-in");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await click(frame, "next");
    assert.equal(await animation(), "none", "with reduced motion on, chords change with no animation");

    // Dark theme: still drawn.
    await page.evaluate(() => window.__aioeHostSend({ jsonrpc: "2.0", method: "ui/notifications/host-context-changed", params: { theme: "dark" } }));
    assert.ok((await marks(frame)).count > 0);

    assert.deepEqual(host.record.uncaught, []);
    assert.deepEqual(host.record.refused, []);
    assert.deepEqual(host.record.blocked, []);

    // Closing the app stops it too.
    await click(frame, "play");
    const at = await current(frame);
    await page.evaluate(() => window.__aioeHostSend({ jsonrpc: "2.0", id: "close-1", method: "ui/resource-teardown", params: {} }));
    await page.clock.runFor(5000);
    assert.deepEqual(await current(frame), at, "closing stops it");
  } finally {
    const teardown = await host.teardown();
    assert.equal(teardown.answered, true, "it answered ui/resource-teardown");
  }
});
