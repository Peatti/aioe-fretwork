// The CAGED tab in the AIOE apps test kit's fake host, which runs the page in headless Chromium as the shell would. The
// kit comes from a local AIOE checkout, by path: AIOE_HOME, else ../AIOE beside this repository, with its packages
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

/** Each dot on the neck: what it says, whether it is faint, and whether it is ringed as shared with a neighbour. */
const dots = (frame) =>
  frame.$$eval("#neck svg g.note", (gs) => gs.map((g) => ({
    place: g.dataset.place, label: g.textContent.trim(), faint: g.getAttribute("opacity") !== "1", shared: !!g.querySelector(".shared"),
  })));

/** The places ringed as shared, sorted. */
const sharedPlaces = async (frame) => (await dots(frame)).filter((d) => d.shared).map((d) => d.place).sort();

/** The shapes outlined on the neck: each one's letter, colour and dash pattern. */
const outlines = (frame) =>
  frame.$$eval("#neck .shape-outline", (ps) =>
    ps.map((p) => ({ letter: p.dataset.shape, colour: getComputedStyle(p).stroke, dash: p.getAttribute("stroke-dasharray") })));

/** The key under the neck: each dot's letter, whether it is pressed and faint, and the fret number it sits under. */
const key = (frame) =>
  frame.$$eval("#neck .shape-key", (gs) => {
    const numbers = [...document.querySelectorAll("#neck .fret-num")];
    return gs.map((g) => {
      const x = Number(g.querySelector("circle").getAttribute("cx"));
      const under = numbers.find((t) => Math.abs(Number(t.getAttribute("x")) - x) < 0.5);
      return { letter: g.textContent.trim(), pressed: g.getAttribute("aria-pressed") === "true", faint: g.getAttribute("opacity") !== "1", fret: under ? Number(under.textContent) : null };
    });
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

const click = (frame, act, val) => frame.locator(`[data-act="${act}"]${val === undefined ? "" : `[data-val="${val}"]`}:visible`).first().click();
const text = (locator) => locator.innerText().then((t) => t.replace(/\s+/g, " ").trim());

test("the CAGED tab shows the key's five chord shapes and how they link up the neck", { skip, timeout: 60_000 }, async () => {
  const { startFakeHost } = await import(pathToFileURL(KIT).href);
  const host = await startFakeHost({ app: APP, record: true });
  const { frame } = host;
  try {
    await frame.getByText("Triads in C major").waitFor({ timeout: 10_000 });
    for (const size of [{ width: 1200, height: 900 }, { width: 390, height: 844 }]) {
      await host.page.setViewportSize(size);
      await click(frame, "tab", "triads");
      const triadsNeck = await neckBox(frame);
      await click(frame, "tab", "caged");
      assert.deepEqual(await neckBox(frame), triadsNeck, `the neck stays put at ${size.width}px`);
      for (const shape of ["all", "C"]) {
        await click(frame, "shape", shape);
        const [triads, scales, , caged] = await controlHeights(frame);
        assert.ok(caged <= Math.max(triads, scales), `CAGED's controls (${caged}px) are no taller than the tallest tab's at ${size.width}px`);
      }
    }
    await host.page.setViewportSize({ width: 1200, height: 900 });
    await click(frame, "shape", "all");

    const tab = frame.locator('[data-act="tab"][data-val="caged"]');
    assert.equal(await tab.getAttribute("aria-selected"), "true");
    assert.equal(await tab.locator(".soon").count(), 0, "no soon badge");
    await frame.getByRole("heading", { name: "CAGED shapes of C major" }).waitFor();
    const layer = frame.locator(".layer:not([hidden])");
    const picker = await layer.locator(".shapes .chord").allInnerTexts();
    assert.deepEqual(picker.map((t) => t.split("\n").slice(0, 2).join(" ")), [
      "from fret 0 C shape", "from fret 3 A shape", "from fret 5 G shape", "from fret 8 E shape", "from fret 10 D shape", "C major All five",
    ]);

    // All five: every shape outlined in its own colour and dashed its own way too, so none relies on colour.
    const all = await outlines(frame);
    assert.deepEqual(all.map((o) => o.letter), ["C", "A", "G", "E", "D"]);
    assert.equal(new Set(all.map((o) => o.colour)).size, 5, "each shape has its own colour");
    assert.equal(new Set(all.map((o) => o.dash)).size, 5, "each shape has its own dash");
    // The notes neighbouring shapes share are ringed: C–A, A–G, G–E and E–D, as "string,fret" (0 the high e).
    assert.deepEqual(await sharedPlaces(frame), ["0,8", "1,5", "2,5", "3,10", "3,5", "4,3", "5,8"]);
    const below = frame.locator("#below");
    assert.match(await text(below), /The C shape and the A shape share the C on the A string, fret 3\./);
    assert.match(await text(below), /The D shape runs past the 12th fret: the C on the B string, fret 13 isn't drawn\./);

    // In every key the key under the neck has the five shapes, each under the fret it starts on, as the picker says.
    for (let pitch = 0; pitch < 12; pitch++) {
      await click(frame, "key", pitch);
      const starts = (await layer.locator(".shapes .chord").allInnerTexts()).slice(0, 5)
        .map((t) => ({ letter: t.split("\n")[1].replace(" shape", ""), fret: Number(t.split("\n")[0].replace("from fret ", "")) }));
      assert.deepEqual((await key(frame)).map(({ letter, fret }) => ({ letter, fret })), starts, `the key in key ${pitch}`);
    }
    await click(frame, "key", 0);
    assert.ok((await key(frame)).every((k) => !k.pressed && !k.faint), "with All five no dot is pressed or faint");

    // A dot in the key picks its shape, by tap and by keyboard.
    await frame.locator('#neck .shape-key[data-val="E"]').click();
    assert.equal(await layer.locator('.shapes .chord[aria-pressed="true"] b').innerText(), "E shape");
    assert.deepEqual((await key(frame)).map((k) => `${k.letter}${k.pressed ? "!" : ""}${k.faint ? "~" : ""}`), ["C~", "A~", "G~", "E!", "D~"]);
    await frame.getByRole("button", { name: "The G shape, from fret 5" }).focus();
    await host.page.keyboard.press("Enter");
    assert.equal(await layer.locator('.shapes .chord[aria-pressed="true"] b').innerText(), "G shape");
    assert.equal(await frame.evaluate(() => document.activeElement.dataset.val), "G", "the focus stays on the dot");
    // One shape rings what it shares with the shapes either side: the G shape with the A shape and the E shape.
    assert.deepEqual(await sharedPlaces(frame), ["0,8", "1,5", "2,5", "3,5", "5,8"]);
    await click(frame, "shape", "C");
    assert.deepEqual(await sharedPlaces(frame), ["4,3"], "the lowest shape shares only with the one above");

    // One shape: its notes solid, the chord's other notes faint, each with its label.
    await click(frame, "shape", "A");
    assert.deepEqual((await outlines(frame)).map((o) => o.letter), ["A"]);
    assert.deepEqual(await sharedPlaces(frame), ["1,5", "2,5", "3,5", "4,3"]);
    const a = await dots(frame);
    assert.deepEqual(a.filter((d) => !d.faint).map((d) => d.label).sort(), ["C", "C", "E", "G", "G"]);
    assert.ok(a.some((d) => d.faint), "the chord's other notes are faint");
    assert.ok(a.every((d) => ["C", "E", "G"].includes(d.label)), "every dot keeps its label");
    assert.equal(await text(below), "The A shape and the G shape share three notes: the G on the D string, fret 5; the C on the G string, fret 5; and the E on the B string, fret 5.");

    // Previous and Next walk up the neck, by keyboard too.
    await frame.getByRole("button", { name: "Next: the G shape" }).focus();
    await host.page.keyboard.press("Enter");
    await frame.getByRole("heading", { name: "CAGED shapes of C major" }).waitFor();
    assert.equal(await layer.locator('.shapes .chord[aria-pressed="true"] b').innerText(), "G shape");
    assert.equal(await text(below), "The G shape and the E shape share two notes: the C on the low E string, fret 8; and the C on the high e string, fret 8.");
    await click(frame, "shape", "D");
    assert.equal(await layer.getByRole("button", { name: "Next" }).isDisabled(), true, "nothing above the highest shape");
    assert.match(await text(below), /The D shape is the highest of the five/);
    assert.match(await text(below), /fret 13 isn't drawn/);
    await layer.getByRole("button", { name: "Previous: the E shape" }).click();
    assert.equal(await layer.locator('.shapes .chord[aria-pressed="true"] b').innerText(), "E shape");

    // The key carries across tabs, spelled as theory.js spells it, and intervals label the dots.
    await click(frame, "labels", "intervals");
    await click(frame, "key", 6);
    await frame.getByRole("heading", { name: "CAGED shapes of F♯ major" }).waitFor();
    assert.deepEqual([...new Set((await dots(frame)).map((d) => d.label))].sort(), ["3", "5", "R"]);
    await click(frame, "labels", "notes");
    assert.deepEqual([...new Set((await dots(frame)).map((d) => d.label))].sort(), ["A♯", "C♯", "F♯"]);
    await click(frame, "tab", "scales");
    await frame.getByRole("heading", { name: "F♯ major scale" }).waitFor();

    // Dark theme: still drawn, outlines and all.
    await click(frame, "tab", "caged");
    await host.page.evaluate(() => window.__aioeHostSend({ jsonrpc: "2.0", method: "ui/notifications/host-context-changed", params: { theme: "dark" } }));
    await click(frame, "shape", "all");
    assert.equal((await outlines(frame)).length, 5);

    assert.deepEqual(host.record.uncaught, []);
    assert.deepEqual(host.record.refused, []);
    assert.deepEqual(host.record.blocked, []);
  } finally {
    const teardown = await host.teardown();
    assert.equal(teardown.answered, true, "it answered ui/resource-teardown");
  }
});
