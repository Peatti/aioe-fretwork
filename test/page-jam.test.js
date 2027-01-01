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

test("the Jam tab's playback: a count-in, the bars and beats moving on and looping, Stop, Space and leaving the tab", { skip, timeout: 60_000 }, async () => {
  const { startFakeHost } = await import(pathToFileURL(KIT).href);
  const host = await startFakeHost({ app: APP, record: true });
  const { frame } = host;
  try {
    await frame.getByText("Triads in C major").waitFor({ timeout: 10_000 });
    await click(frame, "tab", "jam");
    const layer = frame.locator(".layer:not([hidden])");
    const play = layer.locator('[data-act="jamPlay"]');

    // The metronome on a clock of the test's own, in seconds, moved only by `at`. At 60 bpm a beat is a second; the
    // first click of the count-in comes 0.05 s after Play.
    await frame.evaluate(() => { window.__fretworkJamClock = { t: 0, now() { return this.t; } }; });
    const box = layer.locator('[data-act="jamTempo"]');
    await box.fill("60");
    await box.press("Tab");
    const at = (beats) => frame.evaluate((t) => { window.__fretworkJamClock.t = t; }, 0.05 + beats + 0.001);

    /** What the position display shows: the lit bar (1 up, or null), the lit beat dot (1 up, or null), whether
     *  "Count-in" shows and the Now / Next line. */
    const shown = () => frame.evaluate(() => {
      const lit = [...document.querySelectorAll("#below .bar")].findIndex((b) => b.getAttribute("aria-current") === "true");
      const dot = [...document.querySelectorAll("#jam-beats .beat-dot")].findIndex((d) => d.classList.contains("on"));
      return { bar: lit < 0 ? null : lit + 1, beat: dot < 0 ? null : dot + 1,
        countIn: !document.getElementById("jam-count-in").hidden, line: document.getElementById("jam-now").innerText };
    });
    /** Waits for the display to show `want` (its fields), as the metronome's timer runs on its own. */
    const showing = async (want, message) => {
      let last;
      for (let i = 0; i < 100; i++) {
        last = await shown();
        if (Object.entries(want).every(([k, v]) => last[k] === v)) return last;
        await new Promise((r) => setTimeout(r, 20));
      }
      assert.deepEqual(last, { ...last, ...want }, message);
    };

    // Stopped: nothing lit, bar 1's Now / Next. The pop progression in C: 4 bars, C G Am F.
    await layer.locator('[data-act="jamProgression"]').selectOption("pop");
    assert.equal((await play.innerText()).trim(), "▶ Play");
    await showing({ bar: null, beat: null, countIn: false, line: "Now C · Next G in 1 bar" });
    assert.equal(await frame.locator("#jam-beats .beat-dot.accent").count(), 1, "beat 1 is the accent");
    assert.equal(await frame.locator("#jam-beats .beat-dot").first().getAttribute("class"), "beat-dot accent");

    // Play: the count-in, its beats counted, no bar lit.
    await play.click();
    assert.equal((await play.innerText()).trim(), "■ Stop");
    await showing({ bar: null, beat: null, countIn: true }, "Count-in before the first click");
    for (let b = 0; b < 4; b++) {
      await at(b);
      await showing({ bar: null, beat: b + 1, countIn: true, line: "Count-in · Next C in 1 bar" }, `count-in beat ${b + 1}`);
    }
    // Then bar 1 beat 1, and on through the bars and beats.
    await at(4);
    await showing({ bar: 1, beat: 1, countIn: false, line: "Now C · Next G in 1 bar" });
    await at(5);
    await showing({ bar: 1, beat: 2 });
    await at(8);
    await showing({ bar: 2, beat: 1, line: "Now G · Next Am in 1 bar" });
    await at(19);
    await showing({ bar: 4, beat: 4, line: "Now F · Next C in 1 bar" });
    // The form loops.
    await at(20);
    await showing({ bar: 1, beat: 1, countIn: false, line: "Now C · Next G in 1 bar" }, "back to the top");
    assert.equal(await frame.locator('#below .bar[aria-current="true"]').count(), 1);

    // A 12-bar blues while playing: the bar goes on within the new form; a bar past its end goes on from the top.
    await at(26);
    await showing({ bar: 2, beat: 3 });
    await layer.locator('[data-act="jamProgression"]').selectOption("blues");
    await showing({ bar: 2, beat: 3, line: "Now C7 · Next F7 in 3 bars" }, "the new form, the same bar");
    await at(24 + 4 * 8);
    await showing({ bar: 10, beat: 1, line: "Now F7 · Next C7 in 1 bar" });
    await layer.locator('[data-act="jamProgression"]').selectOption("pop");
    await showing({ bar: 1, beat: 1, line: "Now C · Next G in 1 bar" }, "past the end of the new form: from the top");

    // Stop goes back to bar 1, nothing lit.
    await play.click();
    assert.equal((await play.innerText()).trim(), "▶ Play");
    await showing({ bar: null, beat: null, countIn: false, line: "Now C · Next G in 1 bar" });
    await at(60);
    await new Promise((r) => setTimeout(r, 100));
    assert.deepEqual(await shown(), { bar: null, beat: null, countIn: false, line: "Now C · Next G in 1 bar" }, "stopped stays stopped");

    // Space toggles, with the focus on the Play button (clicked once, not twice) or elsewhere, but not in the tempo box.
    await frame.evaluate(() => { window.__fretworkJamClock.t = 0; });
    await play.focus();
    await play.press("Space");
    assert.equal((await play.innerText()).trim(), "■ Stop", "Space plays");
    await at(0);
    await showing({ beat: 1, countIn: true });
    await layer.locator('[data-act="jamTap"]').focus();
    await frame.locator("body").press("Space");
    assert.equal((await play.innerText()).trim(), "▶ Play", "Space stops");
    await box.focus();
    await box.press("Space");
    assert.equal((await play.innerText()).trim(), "▶ Play", "not from the tempo box");

    // Leaving the tab stops playback.
    await frame.evaluate(() => { window.__fretworkJamClock.t = 0; });
    await play.click();
    await at(4);
    await showing({ bar: 1, beat: 1 });
    await click(frame, "tab", "scales");
    await click(frame, "tab", "jam");
    assert.equal((await play.innerText()).trim(), "▶ Play", "stopped on leaving");
    await showing({ bar: null, beat: null, countIn: false });
    // And Space does nothing on another tab.
    await click(frame, "tab", "scales");
    await frame.locator("body").press("Space");
    await click(frame, "tab", "jam");
    assert.equal((await play.innerText()).trim(), "▶ Play");

    assert.deepEqual(host.record.uncaught, []);
    assert.deepEqual(host.record.refused, []);
    assert.deepEqual(host.record.blocked, []);
  } finally {
    await host.teardown();
  }
});

test("the Jam tab plays on the real Web Audio clock: at 220 bpm, the count-in and then bar 1", { skip, timeout: 60_000 }, async () => {
  const { startFakeHost } = await import(pathToFileURL(KIT).href);
  const host = await startFakeHost({ app: APP, record: true });
  const { frame } = host;
  try {
    await frame.getByText("Triads in C major").waitFor({ timeout: 10_000 });
    await click(frame, "tab", "jam");
    const layer = frame.locator(".layer:not([hidden])");
    const box = layer.locator('[data-act="jamTempo"]');
    await box.fill("220");
    await box.press("Tab");
    await layer.locator('[data-act="jamPlay"]').click();
    await frame.locator("#jam-count-in:not([hidden])").waitFor({ timeout: 2_000 });
    await frame.locator('#below .bar[aria-current="true"]').first().waitFor({ timeout: 5_000 });
    assert.equal(await frame.locator("#jam-count-in").isHidden(), true, "the count-in is over");
    assert.equal(await frame.evaluate(() => typeof AudioContext), "function");
    await layer.locator('[data-act="jamPlay"]').click();
    assert.equal(await frame.locator('#below .bar[aria-current="true"]').count(), 0);

    assert.deepEqual(host.record.uncaught, []);
    assert.deepEqual(host.record.refused, []);
    assert.deepEqual(host.record.blocked, []);
  } finally {
    await host.teardown();
  }
});

test("the Jam tab's change cue: the next chord's roots ringed in the bar before a change, and gone after", { skip, timeout: 60_000 }, async () => {
  const T = require("../theory.js");
  const { startFakeHost } = await import(pathToFileURL(KIT).href);
  const host = await startFakeHost({ app: APP, record: true });
  const { frame, page } = host;
  try {
    await frame.getByText("Triads in C major").waitFor({ timeout: 10_000 });
    await click(frame, "tab", "jam");
    const layer = frame.locator(".layer:not([hidden])");
    // The slow-change blues in A, with the A major pentatonic (A B C♯ E F♯), which has no D: bar 4's cue is extra notes.
    await click(frame, "key", 9);
    await layer.locator('[data-act="jamProgression"]').selectOption("blues");
    await layer.locator('[data-act="jamScale"]').selectOption("majpent");
    await frame.evaluate(() => { window.__fretworkJamClock = { t: 0, now() { return this.t; } }; });
    const box = layer.locator('[data-act="jamTempo"]');
    await box.fill("60");
    await box.press("Tab");
    const at = (beats) => frame.evaluate((t) => { window.__fretworkJamClock.t = t; }, 0.05 + beats + 0.001);
    const bar = (n) => at(4 + (n - 1) * 4); // beat 1 of bar n, after the count-in

    /** The cued places, as "string,fret", sorted, each with its role and label; and whether the cue ring comes before
     *  (under) the note's own mark and label. */
    const cued = () => frame.$eval("#neck svg", (svg) => [...svg.querySelectorAll("g.note.cue")].map((g) => {
      const ring = g.querySelector(".cue-ring");
      const under = [...g.children].indexOf(ring) < [...g.children].indexOf(g.querySelector("text"));
      return { place: g.dataset.place, role: g.dataset.role, label: g.querySelector("text").textContent.trim(), under,
        thick: Number(ring.getAttribute("stroke-width")) >= 4, square: ring.tagName === "rect" };
    }));
    const placesOf = (pitch) => {
      const out = [];
      T.STRINGS.forEach((_, s) => { for (let f = 0; f <= T.FRETS; f++) if (T.pitchAt(s, f) === pitch) out.push(`${s},${f}`); });
      return out.sort();
    };
    const waitCued = async (places, message) => {
      let last;
      for (let i = 0; i < 100; i++) {
        last = (await cued()).map((c) => c.place).sort();
        if (JSON.stringify(last) === JSON.stringify(places)) return cued();
        await new Promise((r) => setTimeout(r, 20));
      }
      assert.deepEqual(last, places, message);
    };

    // Stopped: no cue. The legend names it.
    await waitCued([], "no cue when stopped");
    await frame.locator(".legend .dot.ring-cue").waitFor();

    await layer.locator('[data-act="jamPlay"]').click();
    // The count-in: no cue, though bar 1 follows.
    await at(0);
    await waitCued([], "no cue during the count-in");
    await bar(1);
    await frame.locator('#below .bar[aria-current="true"]').waitFor();
    await waitCued([], "bar 1: the next bar is the same chord");

    // Bar 4, before D7: every D from the open strings to fret 12, drawn as extra notes, ringed thick.
    await bar(4);
    const d = await waitCued(placesOf(2), "bar 4 rings every D");
    assert.ok(d.every((c) => c.role === "extra" && c.label === "D" && c.thick && c.under), "extra notes named D, the ring under the label");
    assert.equal(d.length, placesOf(2).length);
    // With intervals as the labels, the extra notes are labelled as the key's 4.
    await click(frame, "labels", "intervals");
    const d4 = await waitCued(placesOf(2), "the cue stays through a redraw");
    assert.ok(d4.every((c) => c.role === "extra" && c.label === "4"), "extra notes labelled 4");
    await click(frame, "labels", "notes");

    // Bar 5: gone, and the D places are off the neck again.
    await bar(5);
    await waitCued([], "bar 5: no cue");
    assert.equal(await frame.locator('#neck g.note[data-role="extra"]').count(), 0, "the extra notes are gone");

    // Bar 6, before A7: the roots ringed, still the red squares, the ring a square round them.
    await bar(6);
    const a = await waitCued(placesOf(9), "bar 6 rings every A");
    assert.ok(a.every((c) => c.role === "R" && c.square && c.under), "the root square keeps its ring outside it");
    assert.ok((await frame.locator('#neck g.note.cue[data-role="R"] rect:not(.cue-ring)').count()) > 0, "the red square is still drawn");

    // Bar 12 loops to bar 1's A7: ringed.
    await bar(12);
    await waitCued(placesOf(9), "bar 12 cues bar 1's chord");

    // Stop: gone.
    await layer.locator('[data-act="jamPlay"]').click();
    await waitCued([], "no cue after Stop");

    // The cue colour follows the theme: a colour of its own in light and in dark.
    const nextColour = () => frame.$eval(".legend .dot.ring-cue", (el) => getComputedStyle(el).boxShadow);
    const light = await nextColour();
    await page.evaluate(() => window.__aioeHostSend({ jsonrpc: "2.0", method: "ui/notifications/host-context-changed", params: { theme: "dark" } }));
    await frame.waitForFunction(() => getComputedStyle(document.documentElement).colorScheme === "dark");
    const dark = await nextColour();
    assert.ok(/rgb|oklch|color/.test(light) && /rgb|oklch|color/.test(dark), `a colour in both themes: ${light} / ${dark}`);
    assert.notEqual(light, dark, "lighter in the dark theme");

    assert.deepEqual(host.record.uncaught, []);
    assert.deepEqual(host.record.refused, []);
    assert.deepEqual(host.record.blocked, []);
  } finally {
    await host.teardown();
  }
});

test("the Jam tab's scales per chord: the 4's own scale on its root in its bars, the main scale elsewhere", { skip, timeout: 60_000 }, async () => {
  const T = require("../theory.js");
  const { startFakeHost } = await import(pathToFileURL(KIT).href);
  const host = await startFakeHost({ app: APP, record: true });
  const { frame } = host;
  try {
    await frame.getByText("Triads in C major").waitFor({ timeout: 10_000 });
    await click(frame, "tab", "jam");
    const layer = frame.locator(".layer:not([hidden])");
    // The slow-change blues in A, the A minor pentatonic as the main scale.
    await click(frame, "key", 9);
    await layer.locator('[data-act="jamProgression"]').selectOption("blues");
    await layer.locator('[data-act="jamScale"]').selectOption("minpent");

    // Shut to start; open, it lists each different chord once, each on Main scale.
    const section = layer.locator("details.per-chord");
    assert.equal(await section.getAttribute("open"), null, "shut to start");
    await section.locator("summary").click();
    const pickers = section.locator('select[data-act="jamChordScale"]');
    assert.deepEqual(await pickers.evaluateAll((els) => els.map((el) => el.dataset.val)), ["1⁷", "4⁷", "5⁷"]);
    assert.deepEqual(await pickers.evaluateAll((els) => els.map((el) => el.selectedOptions[0].textContent)), ["Main scale", "Main scale", "Main scale"]);
    assert.equal(await pickers.nth(1).getAttribute("aria-label"), "Scale over 4⁷, D7");

    // D mixolydian over the 4. Stopped, the neck shows bar 1's scale: still A minor pentatonic.
    await pickers.nth(1).selectOption("mixolydian");
    assert.notEqual(await section.getAttribute("open"), null, "stays open through the redraw");
    assert.equal(await pickers.nth(1).inputValue(), "mixolydian");
    const stopped = await marks(frame);
    assert.deepEqual([stopped.notes, stopped.roots], [["A", "C", "D", "E", "G"], ["A"]]);

    await frame.evaluate(() => { window.__fretworkJamClock = { t: 0, now() { return this.t; } }; });
    const box = layer.locator('[data-act="jamTempo"]');
    await box.fill("60");
    await box.press("Tab");
    const at = (beats) => frame.evaluate((t) => { window.__fretworkJamClock.t = t; }, 0.05 + beats + 0.001);
    const bar = (n) => at(4 + (n - 1) * 4);
    const placesOf = (pitch) => {
      const out = [];
      T.STRINGS.forEach((_, s) => { for (let f = 0; f <= T.FRETS; f++) if (T.pitchAt(s, f) === pitch) out.push(`${s},${f}`); });
      return out.sort();
    };
    /** The neck's notes, roots and root-square places, once its roots are `roots`. */
    const waitRoots = async (roots, message) => {
      let last;
      for (let i = 0; i < 100; i++) {
        last = await marks(frame);
        if (JSON.stringify(last.roots) === JSON.stringify(roots)) {
          const squares = await frame.$$eval('#neck g.note[data-role="R"]', (gs) => gs.filter((g) => g.querySelector("rect")).map((g) => g.dataset.place).sort());
          return { ...last, squares };
        }
        await new Promise((r) => setTimeout(r, 20));
      }
      assert.deepEqual(last.roots, roots, message);
    };

    await layer.locator('[data-act="jamPlay"]').click();
    await bar(1);
    await frame.locator('#below .bar[aria-current="true"]').waitFor();
    assert.deepEqual((await waitRoots(["A"], "bar 1")).notes, ["A", "C", "D", "E", "G"]);

    // Bar 5, the 4 chord: D mixolydian, its root square on every D.
    await bar(5);
    const d = await waitRoots(["D"], "bar 5 roots the neck on D");
    assert.deepEqual(d.notes, ["A", "B", "C", "D", "E", "F♯", "G"]);
    assert.deepEqual(d.squares, placesOf(2));
    // With intervals, labelled from D.
    await click(frame, "labels", "intervals");
    assert.deepEqual((await waitRoots(["R"], "intervals from D")).notes, ["2", "3", "4", "5", "6", "R", "♭7"]);
    await click(frame, "labels", "notes");

    // Bar 6, before A7: the cue rings the As on D mixolydian.
    await bar(6);
    await waitRoots(["D"], "bar 6 is still the 4");
    let cued;
    for (let i = 0; i < 100; i++) {
      cued = await frame.$$eval("#neck g.note.cue", (gs) => gs.map((g) => `${g.dataset.place} ${g.dataset.role}`).sort());
      if (cued.length) break;
      await new Promise((r) => setTimeout(r, 20));
    }
    assert.deepEqual(cued, placesOf(9).map((p) => `${p} other`).sort(), "the cue on top of the chord's scale");

    // Bar 7, the 1: back to the main scale on A.
    await bar(7);
    assert.deepEqual((await waitRoots(["A"], "bar 7 back on A")).notes, ["A", "C", "D", "E", "G"]);

    // Overrides are kept per progression: the pop progression has none, and the blues keeps its own.
    await layer.locator('[data-act="jamPlay"]').click();
    await layer.locator('[data-act="jamProgression"]').selectOption("pop");
    assert.deepEqual(await pickers.evaluateAll((els) => els.map((el) => `${el.dataset.val} ${el.value}`)), ["1 ", "5 ", "6m ", "4 "]);
    await layer.locator('[data-act="jamProgression"]').selectOption("blues");
    assert.deepEqual(await pickers.evaluateAll((els) => els.map((el) => `${el.dataset.val} ${el.value}`)), ["1⁷ ", "4⁷ mixolydian", "5⁷ "]);
    // Back to Main scale clears it.
    await pickers.nth(1).selectOption("");
    assert.equal(await pickers.nth(1).inputValue(), "");

    assert.deepEqual(host.record.uncaught, []);
    assert.deepEqual(host.record.refused, []);
    assert.deepEqual(host.record.blocked, []);
  } finally {
    await host.teardown();
  }
});
