// The Jam tab's metronome in metronome.js, on a fake clock and a fake timer. Run with `npm test`.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createMetronome } = require("../metronome.js");

/** A metronome on a clock that only moves when told, with its timer run by hand. */
function rig({ tempo = 60, bars = 2 } = {}) {
  const clock = { t: 0 };
  const clicks = [];
  const beats = [];
  const opts = { tempo, bars };
  let tickFn = null;
  const m = createMetronome({
    now: () => clock.t,
    tempo: () => opts.tempo,
    bars: () => opts.bars,
    onClick: (time, accent) => clicks.push([Math.round(time * 1000) / 1000, accent]),
    onBeat: (p) => beats.push(p),
    setTimer: (fn) => { tickFn = fn; return 1; },
    clearTimer: () => { tickFn = null; },
  });
  const at = (t) => { clock.t = t; tickFn?.(); };
  const label = (p) => (p === null ? "stopped" : p.countIn ? `count-in ${p.beat === null ? "-" : p.beat + 1}` : `bar ${p.bar + 1} beat ${p.beat + 1}`);
  return { m, at, clicks, beats, opts, clock, label, running: () => tickFn !== null };
}

test("a count-in of 4 clicks, then bar 1, looping the form, beat 1 accented", () => {
  const r = rig({ tempo: 60, bars: 2 });
  assert.equal(r.label(r.m.position()), "stopped");
  r.m.start();
  assert.equal(r.label(r.m.position()), "count-in -", "counting in, before the first click");
  const lead = r.m.startsAt();
  const seen = [];
  for (let i = 0; i < 14; i++) {
    r.at(lead + i + 0.001);
    seen.push(r.label(r.m.position()));
  }
  assert.deepEqual(seen, [
    "count-in 1", "count-in 2", "count-in 3", "count-in 4",
    "bar 1 beat 1", "bar 1 beat 2", "bar 1 beat 3", "bar 1 beat 4",
    "bar 2 beat 1", "bar 2 beat 2", "bar 2 beat 3", "bar 2 beat 4",
    "bar 1 beat 1", "bar 1 beat 2",
  ]);
  // Each click was scheduled ahead of its time, a second apart at 60 bpm, the first of every bar accented.
  assert.deepEqual(r.clicks.slice(0, 6).map(([t, a]) => [Math.round((t - lead) * 1000) / 1000, a]),
    [[0, true], [1, false], [2, false], [3, false], [4, true], [5, false]]);
  assert.equal(r.beats.length, 14, "onBeat once per beat shown");
});

test("clicks are scheduled ahead on the clock, and a beat is shown only when its time comes", () => {
  const r = rig({ tempo: 60 });
  r.m.start();
  const lead = r.m.startsAt();
  r.at(lead - 0.01);
  assert.equal(r.clicks.length, 1, "the first click is scheduled before it sounds");
  assert.equal(r.label(r.m.position()), "count-in -", "but not shown yet");
  r.at(lead);
  assert.equal(r.label(r.m.position()), "count-in 1");
});

test("a new tempo takes effect from the next beat, with no restart", () => {
  const r = rig({ tempo: 60 });
  r.m.start();
  const lead = r.m.startsAt();
  r.at(lead + 0.001);
  r.opts.tempo = 120;
  r.at(lead + 0.45);
  r.at(lead + 0.95);
  r.at(lead + 1.45);
  const times = r.clicks.map(([t]) => Math.round((t - lead) * 1000) / 1000);
  assert.deepEqual(times.slice(0, 4), [0, 0.5, 1, 1.5], "the beat after the change comes at the new tempo");
});

test("stop goes back to the top; start counts in again", () => {
  const r = rig({ tempo: 60 });
  r.m.start();
  const lead = r.m.startsAt();
  r.at(lead + 5.5);
  assert.equal(r.label(r.m.position()), "bar 1 beat 2");
  r.m.stop();
  assert.equal(r.m.position(), null);
  assert.equal(r.m.playing(), false);
  assert.equal(r.running(), false, "the timer is cleared");
  r.m.start();
  r.at(r.m.startsAt() + 0.001);
  assert.equal(r.label(r.m.position()), "count-in 1");
});

test("a shorter form while playing goes on from the top if the bar is past its end", () => {
  const r = rig({ tempo: 60, bars: 12 });
  r.m.start();
  const lead = r.m.startsAt();
  r.at(lead + 4 + 4 * 9 + 2.001); // bar 10, beat 3
  assert.equal(r.label(r.m.position()), "bar 10 beat 3");
  r.opts.bars = 4;
  r.m.reform();
  assert.equal(r.label(r.m.position()), "bar 1 beat 3");
  r.at(lead + 4 + 4 * 9 + 4.001);
  assert.equal(r.label(r.m.position()), "bar 2 beat 1");
  // Within the new form, the bar stays.
  r.opts.bars = 12;
  r.m.reform();
  assert.equal(r.label(r.m.position()), "bar 2 beat 1");
});

