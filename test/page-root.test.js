// The root as a rounded square on every tab, in the AIOE apps test kit's fake host, which runs the page in headless
// Chromium as the shell would. The kit comes from a local AIOE checkout, by path: AIOE_HOME, else ../AIOE beside this
// repository, with its packages installed (npm install) and its Chromium (npx playwright install chromium). Without a
// checkout, or on a Node that can't run TypeScript, this test is skipped. Run with `npm test`.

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

/** The notes on the neck by kind: roots drawn as squares and not, other notes drawn as squares and not; then the
 *  rings, the next chord's outlined notes, and the legend's swatches, each by whether it is square. */
const shapes = (frame) =>
  frame.$eval("body", () => {
    const square = (el) => el.tagName === "rect";
    const notes = [...document.querySelectorAll("#neck g.note")].map((g) => ({ root: g.dataset.role === "R", mark: g.lastElementChild.previousElementSibling }));
    return {
      roots: notes.filter((n) => n.root).length,
      rootsSquare: notes.filter((n) => n.root && square(n.mark)).length,
      othersSquare: notes.filter((n) => !n.root && square(n.mark)).length,
      others: notes.filter((n) => !n.root).length,
      legend: [...document.querySelectorAll(".layer:not([hidden]) .legend .dot")].map((d) => ({ text: d.parentNode.textContent.trim(), square: d.classList.contains("square") })),
    };
  });

const click = (frame, act, val) => frame.locator(`[data-act="${act}"]${val === undefined ? "" : `[data-val="${val}"]`}:visible`).first().click();

test("the root is a rounded square on every tab, and every other note a circle", { skip, timeout: 60_000 }, async () => {
  const { startFakeHost } = await import(pathToFileURL(KIT).href);
  const host = await startFakeHost({ app: APP, record: true });
  const { frame } = host;
  try {
    await frame.getByText("Triads in C major").waitFor({ timeout: 10_000 });
    for (const tab of ["triads", "scales", "arpeggios", "caged", "intervals", "progressions"]) {
      await click(frame, "tab", tab);
      const s = await shapes(frame);
      assert.ok(s.roots > 0 && s.others > 0, `${tab} shows roots and other notes`);
      assert.equal(s.rootsSquare, s.roots, `on ${tab} every root is a square`);
      assert.equal(s.othersSquare, 0, `on ${tab} no other note is a square`);
      for (const swatch of s.legend) assert.equal(swatch.square, swatch.text === "Root", `on ${tab} the legend's ${swatch.text} swatch`);
    }

    // The next chord's outlined notes and the rings follow the same rule.
    await click(frame, "showNext");
    const next = await frame.$$eval("#neck g.next-note", (gs) => gs.map((g) => ({ label: g.textContent.trim(), tag: g.firstElementChild.tagName })));
    assert.ok(next.length > 0);
    for (const n of next) assert.equal(n.tag, n.label === "F" ? "rect" : "circle", `the next chord's ${n.label}`);
    await click(frame, "tab", "intervals");
    assert.equal(await frame.$eval("#neck .ring", (el) => el.tagName), "rect", "the starting note's ring is square");

    assert.deepEqual(host.record.uncaught, []);
  } finally {
    await host.teardown();
  }
});
