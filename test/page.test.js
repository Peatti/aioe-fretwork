// Fretwork's page in the AIOE apps test kit's fake host, which runs it in headless Chromium as the shell would. The kit
// comes from a local AIOE checkout, by path: AIOE_HOME, else ../AIOE beside this repository, with its packages installed
// (npm install) and its Chromium (npx playwright install chromium). Without a checkout, or on a Node that can't run
// TypeScript, this test is skipped. Run with `npm test`.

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

/** Each dot on the neck, in order: where it is, what it says and whether it is faint. */
const dots = (frame) =>
  frame.$$eval("#neck svg g", (gs) =>
    gs.map((g) => {
      const c = g.querySelector("circle");
      return { x: c.getAttribute("cx"), y: c.getAttribute("cy"), label: g.textContent.trim(), faint: g.getAttribute("opacity") !== "1" };
    }),
  );

/** Where the neck sits on the page. */
const neckBox = (frame) =>
  frame.$eval("#neck", (el) => {
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top + scrollY), height: Math.round(r.height), width: Math.round(r.width) };
  });

const click = (frame, act, val) => frame.locator(`[data-act="${act}"]${val === undefined ? "" : `[data-val="${val}"]`}:visible`).first().click();

test("the Arpeggios tab shows the key's seventh chords on the neck", { skip, timeout: 60_000 }, async () => {
  const { startFakeHost } = await import(pathToFileURL(KIT).href);
  const host = await startFakeHost({ app: APP, record: true });
  const { frame } = host;
  try {
    await frame.getByText("Triads in C major").waitFor({ timeout: 10_000 });
    for (const size of [{ width: 1200, height: 900 }, { width: 390, height: 844 }]) {
      await host.page.setViewportSize(size);
      await click(frame, "tab", "triads");
      const triadsNeck = await neckBox(frame);
      await click(frame, "tab", "arpeggios");
      assert.deepEqual(await neckBox(frame), triadsNeck, `the neck stays put at ${size.width}px`);
    }
    await host.page.setViewportSize({ width: 1200, height: 900 });

    const tab = frame.locator('[data-act="tab"][data-val="arpeggios"]');
    assert.equal(await tab.getAttribute("aria-selected"), "true");
    assert.equal(await tab.locator(".soon").count(), 0, "no soon badge");
    await frame.getByRole("heading", { name: "Arpeggios in C major" }).waitFor();
    const layer = frame.locator(".layer:not([hidden])");
    const chordNames = await layer.locator(".chord b").allInnerTexts();
    assert.deepEqual(chordNames, ["Cmaj7", "Dm7", "Em7", "Fmaj7", "G7", "Am7", "Bm7♭5"]);
    assert.ok(await layer.locator(".legend").innerText().then((t) => t.includes("Seventh")), "the 7th is in the legend");

    await click(frame, "degree", 4);
    assert.equal((await layer.locator(".formula").innerText()).replace(/\s+/g, " "), "G7 = G (R) · B (3) · D (5) · F (♭7)");
    const whole = await dots(frame);
    assert.deepEqual([...new Set(whole.map((d) => d.label))].sort(), ["B", "D", "F", "G"]);
    assert.ok(whole.every((d) => !d.faint), "the whole neck shows every note fully");

    // A position fades the notes outside it, and never hides or moves them.
    await click(frame, "position", "3-7");
    const placed = await dots(frame);
    assert.deepEqual(placed.map(({ x, y, label }) => ({ x, y, label })), whole.map(({ x, y, label }) => ({ x, y, label })));
    assert.ok(placed.some((d) => d.faint) && placed.some((d) => !d.faint));
    assert.deepEqual([...new Set(placed.filter((d) => !d.faint).map((d) => d.label))].sort(), ["B", "D", "F", "G"]);

    // Intervals, and a minor key spelled as theory.js spells it.
    await click(frame, "labels", "intervals");
    await click(frame, "key", 3);
    await click(frame, "mode", "minor");
    await frame.getByRole("heading", { name: "Arpeggios in E♭ minor" }).waitFor();
    assert.deepEqual([...new Set((await dots(frame)).map((d) => d.label))].sort(), ["5", "R", "♭3", "♭7"]);
    assert.equal(await layer.locator(".chord b").nth(4).innerText(), "B♭m7");

    // Triad plus one opens the Triads tab on the same key, mode and chord.
    const plus = frame.locator(".plus");
    assert.equal((await plus.locator(".plus-line span").innerText()).replace(/\s+/g, " "), "B♭m7 is a B♭m triad with A♭ (♭7) on top.");
    await plus.getByRole("button", { name: "Show B♭m on Triads" }).click();
    await frame.getByRole("heading", { name: "Triads in E♭ minor" }).waitFor();
    assert.equal(await frame.locator('[data-act="tab"][data-val="triads"]').getAttribute("aria-selected"), "true");
    assert.equal(await frame.locator('.layer:not([hidden]) .chord[aria-pressed="true"] b').innerText(), "B♭m");

    assert.deepEqual(host.record.uncaught, []);
    assert.deepEqual(host.record.refused, []);
    assert.deepEqual(host.record.blocked, []);
  } finally {
    const teardown = await host.teardown();
    assert.equal(teardown.answered, true, "it answered ui/resource-teardown");
  }
});
