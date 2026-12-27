// The Intervals tab in the AIOE apps test kit's fake host, which runs the page in headless Chromium as the shell would.
// The kit comes from a local AIOE checkout, by path: AIOE_HOME, else ../AIOE beside this repository, with its packages
// installed (npm install) and its Chromium (npx playwright install chromium). Without a checkout, or on a Node that
// can't run TypeScript, this test is skipped. Run with `npm test`.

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

/** Each dot on the neck: what it says and whether it is faint. */
const dots = (frame) =>
  frame.$$eval("#neck svg g", (gs) => gs.map((g) => ({ label: g.textContent.trim(), faint: g.getAttribute("opacity") !== "1" })));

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

/** The place on the neck with the keyboard's focus, as "string,fret", or null. */
const focused = (frame) => frame.evaluate(() => document.activeElement?.dataset?.val ?? null);

const click = (frame, act, val) => frame.locator(`[data-act="${act}"]${val === undefined ? "" : `[data-val="${val}"]`}:visible`).first().click();
const text = (locator) => locator.innerText().then((t) => t.replace(/\s+/g, " ").trim());

test("the Intervals tab: tap a note and see every interval from it", { skip, timeout: 60_000 }, async () => {
  const { startFakeHost } = await import(pathToFileURL(KIT).href);
  const host = await startFakeHost({ app: APP, record: true });
  const { frame, page } = host;
  try {
    await frame.getByText("Triads in C major").waitFor({ timeout: 10_000 });
    assert.equal(await frame.locator("#neck .place").count(), 0, "Triads doesn't take taps");

    // The same frame as the other tabs, wide and on a phone.
    for (const size of [{ width: 1200, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await click(frame, "tab", "triads");
      const triadsNeck = await neckBox(frame);
      await click(frame, "tab", "intervals");
      assert.deepEqual(await neckBox(frame), triadsNeck, `the neck stays put at ${size.width}px`);
      for (const interval of ["all", "b6"]) {
        await click(frame, "interval", interval);
        const [triads, scales, , , intervals] = await controlHeights(frame);
        assert.ok(intervals <= Math.max(triads, scales), `Intervals' controls (${intervals}px) are no taller than the tallest tab's at ${size.width}px`);
      }
    }
    await page.setViewportSize({ width: 1200, height: 900 });

    const tab = frame.locator('[data-act="tab"][data-val="intervals"]');
    assert.equal(await tab.getAttribute("aria-selected"), "true");
    assert.equal(await tab.locator(".soon").count(), 0, "no soon badge");
    const layer = frame.locator(".layer:not([hidden])");
    assert.deepEqual(
      await layer.locator(".intervals .chord").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label") ?? b.innerText.split("\n")[0])),
      ["All", "♭2, minor 2nd", "2, major 2nd", "♭3, minor 3rd", "3, major 3rd", "4, perfect 4th", "♭5, tritone", "5, perfect 5th",
        "♭6, minor 6th", "6, major 6th", "♭7, minor 7th", "7, major 7th", "8, octave"],
    );

    // All: from the key's lowest place on the low E string, every place labelled with its interval.
    await click(frame, "interval", "all");
    await frame.getByRole("heading", { name: "Intervals from C" }).waitFor();
    assert.match(await text(layer.locator(".head .sub")), /low E string, fret 8/);
    const all = await dots(frame);
    assert.equal(all.length, 6 * 13, "every place has a dot");
    assert.deepEqual([...new Set(all.map((d) => d.label))].sort(), ["2", "3", "4", "5", "6", "7", "R", "♭2", "♭3", "♭5", "♭6", "♭7"]);
    assert.equal(await layer.locator('[data-act="labels"]').first().isDisabled(), true, "All always shows intervals");
    assert.equal(await layer.locator('[data-act="labels"][data-val="intervals"]').getAttribute("aria-pressed"), "true", "and says so");
    assert.equal(await frame.locator("#below tbody tr").count(), 12, "the shape of every interval");

    // Pick by tap: the C on the A string, fret 3, then the perfect 5th.
    await frame.getByRole("button", { name: /^A string, fret 3, C(,|$)/ }).click();
    await click(frame, "interval", "5");
    await frame.getByRole("heading", { name: "Perfect 5th from C" }).waitFor();
    assert.match(await text(layer.locator(".head .sub")), /A string, fret 3/);
    let marks = await dots(frame);
    assert.deepEqual(marks.filter((d) => !d.faint).map((d) => d.label).sort(), ["C", "G", "G", "G"], "the start and the three Gs a 5th above");
    assert.deepEqual(marks.filter((d) => d.faint).map((d) => d.label), ["G", "G", "G", "G"], "Gs in other octaves are faint");
    await click(frame, "labels", "intervals");
    marks = await dots(frame);
    assert.deepEqual(marks.map((d) => d.label).sort(), ["5", "5", "5", "5", "5", "5", "5", "R"]);
    assert.ok(await frame.getByRole("button", { name: "D string, fret 5, G, perfect 5th above" }).count());
    assert.ok(await frame.getByRole("button", { name: "low E string, fret 3, G, same note, another octave" }).count());
    const below = frame.locator("#below");
    assert.match(await text(below), /The shape/);
    assert.match(await text(below), /7 frets up the same string, to fret 10\./);
    assert.match(await text(below), /One string up, on the D string: 2 frets higher, at fret 5\./);

    // From the G string the next string up is a major 3rd away, so one fret more.
    await frame.getByRole("button", { name: /^G string, fret 5, C(,|$)/ }).click();
    assert.match(await text(below), /on the B string: 3 frets higher, at fret 8 \(G to B is a major 3rd/);
    await click(frame, "interval", "all");
    assert.match(await text(below), /From the G string to the B string: G to B is a major 3rd, not a 4th/);
    await click(frame, "interval", "8");
    assert.match(await text(layer.locator(".toolbar")), /exactly an octave above/);
    await click(frame, "interval", "5");
    // Off the neck, and no higher string.
    await frame.getByRole("button", { name: /^low E string, fret 8, C(,|$)/ }).click();
    assert.match(await text(below), /fret 15 is off the neck/);
    await frame.getByRole("button", { name: /^high e string, fret 3, G(,|$)/ }).click();
    await frame.getByRole("heading", { name: "Perfect 5th from G" }).waitFor();
    assert.match(await text(below), /There is no higher string than the high e\./);

    // A tap sets the key, so it carries across tabs, spelled as theory.js spells it.
    await frame.getByRole("button", { name: /^high e string, fret 2, F♯(,|$)/ }).click();
    await click(frame, "interval", "7");
    await frame.getByRole("heading", { name: "Major 7th from F♯" }).waitFor();
    await click(frame, "labels", "notes");
    assert.ok((await dots(frame)).some((d) => d.label === "E♯"));
    await click(frame, "tab", "scales");
    await frame.getByRole("heading", { name: "F♯ major scale" }).waitFor();
    await click(frame, "tab", "intervals");

    // The Key row starts from the note's lowest place on the low E string; D♭'s ♭3 is F♭.
    await click(frame, "key", 1);
    await click(frame, "interval", "b3");
    await frame.getByRole("heading", { name: "Minor 3rd from D♭" }).waitFor();
    assert.match(await text(layer.locator(".head .sub")), /low E string, fret 9/);
    assert.ok((await dots(frame)).some((d) => d.label === "F♭"));

    // By keyboard: the neck is one Tab stop, the arrow keys move, Enter picks, and the focus stays put after the redraw.
    assert.equal(await frame.locator('#neck .place[tabindex="0"]').count(), 1, "one Tab stop");
    assert.equal(await frame.locator('#neck .place[tabindex="0"]').getAttribute("data-val"), "5,9", "at the starting note the Key row picked");
    await layer.locator('[data-act="interval"][data-val="8"]').focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    assert.ok(await focused(frame), "Tab reaches the neck");
    const from = (await focused(frame)).split(",").map(Number);
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowUp");
    for (let n = 0; n < 6; n++) await page.keyboard.press("ArrowDown");
    for (let n = 0; n < 5; n++) await page.keyboard.press("ArrowRight");
    assert.equal(await focused(frame), "5,5", `from ${from} to the low E string, fret 5`);
    await page.keyboard.press("Enter");
    await frame.getByRole("heading", { name: "Minor 3rd from A" }).waitFor();
    assert.equal(await focused(frame), "5,5", "the focus stays on the place picked");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press(" ");
    await frame.getByRole("heading", { name: "Minor 3rd from D" }).waitFor();
    assert.equal(await focused(frame), "4,5");
    assert.equal(await frame.locator('#neck .place[tabindex="0"]').getAttribute("data-val"), "4,5");

    // On a phone the neck still scrolls sideways, over its places, and a tap still picks.
    await page.setViewportSize({ width: 390, height: 844 });
    const neck = frame.locator("#neck");
    const { scrollWidth, clientWidth } = await neck.evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
    assert.ok(scrollWidth > clientWidth, "the neck is wider than a phone");
    assert.notEqual(await frame.locator("#neck .place").first().evaluate((el) => getComputedStyle(el).touchAction), "none");
    await neck.scrollIntoViewIfNeeded();
    const box = await neck.boundingBox();
    // A finger swiping left across the places, as Chromium gets it from a touchscreen.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    const x = Math.round(box.x + box.width * 0.75), y = Math.round(box.y + box.height / 2);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let n = 1; n <= 10; n++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - n * 25, y }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await frame.waitForFunction(() => document.getElementById("neck").scrollLeft > 0);
    await frame.getByRole("heading", { name: "Minor 3rd from D" }).waitFor();
    assert.equal(await frame.locator('#neck .place[tabindex="0"]').getAttribute("data-val"), "4,5", "a swipe picks nothing");
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await frame.getByRole("button", { name: /^B string, fret 1, C(,|$)/ }).click();
    await frame.getByRole("heading", { name: "Minor 3rd from C" }).waitFor();
    await page.setViewportSize({ width: 1200, height: 900 });

    // Dark theme: still drawn.
    await page.evaluate(() => window.__aioeHostSend({ jsonrpc: "2.0", method: "ui/notifications/host-context-changed", params: { theme: "dark" } }));
    await click(frame, "interval", "all");
    assert.equal((await dots(frame)).length, 6 * 13);

    assert.deepEqual(host.record.uncaught, []);
    assert.deepEqual(host.record.refused, []);
    assert.deepEqual(host.record.blocked, []);
  } finally {
    const teardown = await host.teardown();
    assert.equal(teardown.answered, true, "it answered ui/resource-teardown");
  }
});
