// The Jam tab's metronome: a count-in bar, then the form's bars, 4 beats each, looping until stopped. No screen and no
// sound here: it is given a clock (`now`, in seconds; the app gives it the Web Audio clock) and calls `onClick` with
// the time each click is to sound, ahead of that time, so the sound can be scheduled on the same clock and stays
// steady. The screen follows the scheduled beats: `onBeat` is called once a beat's time has come, with its position.
// Tested on its own with a fake clock and timer (test/metronome.test.js).
(function (root) {
  /** Always 4/4: beats to a bar, and the count-in is one bar. */
  const BEATS = 4;

  /** A metronome. `tempo` and `bars` are read as it goes, so a new tempo takes effect from the next beat scheduled, and a
   *  new form from the next bar (see `reform` for a form shorter than the bar playing). `lookahead` is how far ahead, in
   *  seconds, clicks are scheduled, `interval` how often, in ms, the timer looks, and `lead` how long after `start` the
   *  first click sounds. */
  function createMetronome({
    now, tempo, bars, onClick = () => {}, onBeat = () => {},
    setTimer = (fn, ms) => setInterval(fn, ms), clearTimer = (id) => clearInterval(id),
    lookahead = 0.1, interval = 25, lead = 0.05,
  }) {
    let timer = null;
    let first = null; // when the first click of the count-in sounds
    let next = null; // the next beat to schedule: { countIn, bar, beat }
    let last = null; // when the last beat scheduled sounds, or null before the first
    let queue = []; // beats scheduled whose time hasn't come yet, oldest first: { time, countIn, bar, beat }
    let shown = null; // the beat whose time came last

    /** The beat after `p`: the next beat of its bar, or the first of the next bar, bar 1 after the count-in and after
     *  the form's last bar. */
    function after(p) {
      if (p.beat < BEATS - 1) return { countIn: p.countIn, bar: p.bar, beat: p.beat + 1 };
      if (p.countIn || p.bar + 1 >= bars()) return { countIn: false, bar: 0, beat: 0 };
      return { countIn: false, bar: p.bar + 1, beat: 0 };
    }

    /** Schedules every click due within the lookahead, then shows the newest beat whose time has come. The gap before
     *  a beat is taken at the tempo when it is scheduled, so a new tempo counts from the next beat. */
    function tick() {
      if (next === null) return;
      const t = now();
      for (;;) {
        const time = last === null ? first : last + 60 / tempo();
        if (time >= t + lookahead) break;
        const beat = { ...next, time };
        onClick(time, beat.beat === 0);
        queue.push(beat);
        last = time;
        next = after(next);
      }
      let latest = null;
      while (queue.length && queue[0].time <= t) latest = queue.shift();
      if (latest) {
        shown = latest;
        onBeat(position());
      }
    }

    function start() {
      stop();
      first = now() + lead;
      next = { countIn: true, bar: 0, beat: 0 };
      last = null;
      timer = setTimer(tick, interval);
      tick();
    }

    function stop() {
      if (timer !== null) clearTimer(timer);
      timer = null;
      first = next = last = shown = null;
      queue = [];
    }

    /** After the form changes while playing: a bar past the end of the new form goes on from the top. */
    function reform() {
      const n = bars();
      for (const p of [shown, next, ...queue]) if (p && !p.countIn && p.bar >= n) p.bar = 0;
    }

    /** Where it is: null when stopped; else counting in ({ countIn: true, beat }, beat null before the first click) or
     *  in the form ({ countIn: false, bar, beat }), bars and beats from 0. */
    function position() {
      if (next === null) return null;
      if (shown === null) return { countIn: true, bar: 0, beat: null };
      return { countIn: shown.countIn, bar: shown.bar, beat: shown.beat };
    }

    return { start, stop, reform, position, playing: () => next !== null, startsAt: () => first };
  }

  const FretworkMetronome = { BEATS, createMetronome };
  if (typeof module === "object" && module.exports) module.exports = FretworkMetronome;
  else root.FretworkMetronome = FretworkMetronome;
})(typeof globalThis === "object" ? globalThis : this);
