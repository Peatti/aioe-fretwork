// The music theory in theory.js. Run with `npm test` (Node 22 or later, nothing to install).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const T = require("../theory.js");

const names = (notes) => notes.map((n) => n.name).join(" ");

test("each scale is spelled with one letter per degree", () => {
  assert.equal(names(T.scale(0, "major")), "C D E F G A B");
  assert.equal(names(T.scale(6, "major")), "F♯ G♯ A♯ B C♯ D♯ E♯");
  assert.equal(names(T.scale(1, "major")), "D♭ E♭ F G♭ A♭ B♭ C");
  assert.equal(names(T.scale(3, "minor")), "E♭ F G♭ A♭ B♭ C♭ D♭");
  assert.equal(names(T.scale(8, "harmonic")), "G♯ A♯ B C♯ D♯ E F♯♯");
  assert.equal(names(T.scale(2, "dorian")), "D E F G A B C");
  assert.equal(names(T.scale(5, "lydian")), "F G A B C D E");
});

test("pentatonic and blues scales skip degrees but keep their letters", () => {
  assert.equal(names(T.scale(9, "minpent")), "A C D E G");
  assert.equal(names(T.scale(7, "majpent")), "G A B D E");
  assert.equal(names(T.scale(9, "blues")), "A C D E♭ E G");
});

test("a scale's notes carry their interval from the root", () => {
  assert.deepEqual(T.scale(9, "blues").map((n) => n.interval), ["R", "♭3", "4", "♭5", "5", "♭7"]);
  assert.deepEqual(T.scale(0, "locrian").map((n) => n.interval), ["R", "♭2", "♭3", "4", "♭5", "♭6", "♭7"]);
});

test("the root is spelled as a major or minor key would spell it", () => {
  assert.equal(T.scale(1, "major")[0].name, "D♭");
  assert.equal(T.scale(1, "minor")[0].name, "C♯");
  assert.equal(T.scale(8, "minpent")[0].name, "G♯");
  assert.equal(T.scale(8, "mixolydian")[0].name, "A♭");
  assert.equal(T.keyName(1, "major"), "D♭");
  assert.equal(T.keyName(1, "minor"), "C♯");
});

test("the blues scale marks its blue note", () => {
  assert.deepEqual(T.scale(9, "blues").filter((n) => n.blue).map((n) => n.name), ["E♭"]);
});

test("triads of a major key", () => {
  const chords = T.triads(0, "major");
  assert.deepEqual(chords.map((c) => c.name), ["C", "Dm", "Em", "F", "G", "Am", "B°"]);
  assert.deepEqual(chords.map((c) => c.roman), ["I", "ii", "iii", "IV", "V", "vi", "vii°"]);
  assert.deepEqual(chords.map((c) => c.quality), ["major", "minor", "minor", "major", "major", "minor", "diminished"]);
});

test("triads of a minor key", () => {
  const chords = T.triads(9, "minor");
  assert.deepEqual(chords.map((c) => c.name), ["Am", "B°", "C", "Dm", "Em", "F", "G"]);
  assert.deepEqual(chords.map((c) => c.roman), ["i", "ii°", "III", "iv", "v", "VI", "VII"]);
});

test("a triad's tones are root, third and fifth, spelled and labelled", () => {
  const [, , , , , vi, vii] = T.triads(6, "major");
  assert.deepEqual(vi.tones.map((t) => [t.name, t.role, t.interval]), [["D♯", "R", "R"], ["F♯", "3", "♭3"], ["A♯", "5", "5"]]);
  assert.deepEqual(vii.tones.map((t) => [t.name, t.interval]), [["E♯", "R"], ["G♯", "♭3"], ["B", "♭5"]]);
});

test("the neck: standard tuning, string 1 is high e", () => {
  assert.equal(T.STRINGS.length, 6);
  assert.equal(T.pitchAt(0, 0), 4); // open high e
  assert.equal(T.pitchAt(5, 0), 4); // open low E
  assert.equal(T.pitchAt(5, 3), 7); // G on the low E string
  assert.equal(T.pitchAt(1, 1), 0); // C on the B string
  assert.equal(T.pitchAt(2, 12), 7); // G an octave up
});

test("a note off the scale is spelled with flats in a flat key, else sharps", () => {
  assert.equal(T.noteName(6, T.scale(0, "major")), "F♯");
  assert.equal(T.noteName(6, T.scale(5, "major")), "G♭");
  assert.equal(T.noteName(0, T.scale(0, "major")), "C");
});

test("every scale in every key has one note per step and its root first", () => {
  for (const s of T.SCALES) for (let pc = 0; pc < 12; pc++) {
    const notes = T.scale(pc, s.id);
    assert.equal(notes.length, s.steps.length, `${s.id} in ${pc}`);
    assert.equal(notes[0].pitch, pc);
    assert.equal(new Set(notes.map((n) => n.pitch)).size, notes.length);
  }
});

test("each triad has its Nashville number", () => {
  assert.deepEqual(T.triads(0, "major").map((c) => c.nashville), ["1", "2m", "3m", "4", "5", "6m", "7°"]);
  assert.deepEqual(T.triads(9, "minor").map((c) => c.nashville), ["1m", "2°", "♭3", "4m", "5m", "♭6", "♭7"]);
});

test("common progressions, by degree, for major and minor keys", () => {
  const chords = (mode, pitch, id) => T.PROGRESSIONS[mode].find((p) => p.id === id).degrees.map((d) => T.triads(pitch, mode)[d].name).join(" ");
  assert.equal(chords("major", 0, "three-chord"), "C F G");
  assert.equal(chords("major", 7, "pop"), "G D Em C");
  assert.equal(chords("major", 2, "jazz"), "Em A D");
  assert.equal(chords("major", 9, "blues").split(" ").length, 12);
  assert.equal(chords("minor", 9, "minor-pop"), "Am F C G");
  for (const mode of ["major", "minor"]) for (const p of T.PROGRESSIONS[mode]) {
    assert.ok(p.name && p.use, `${p.id} has a name and a use`);
    assert.ok(p.degrees.every((d) => Number.isInteger(d) && d >= 0 && d < 7), `${p.id} names only degrees 0–6`);
  }
});

test("intervals have their full names, in order up the octave", () => {
  assert.deepEqual(T.INTERVALS.map((i) => i.short), ["♭2", "2", "♭3", "3", "4", "♭5", "5", "♭6", "6", "♭7", "7", "8"]);
  assert.deepEqual(T.INTERVALS.map((i) => i.name), [
    "minor 2nd", "major 2nd", "minor 3rd", "major 3rd", "perfect 4th", "tritone",
    "perfect 5th", "minor 6th", "major 6th", "minor 7th", "major 7th", "octave",
  ]);
  assert.deepEqual(T.INTERVALS.map((i) => i.semis), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test("intervals are spelled from their starting note, one letter per step", () => {
  const notes = (pitch) => T.intervals(pitch).map((i) => i.note).join(" ");
  assert.equal(notes(0), "D♭ D E♭ E F G♭ G A♭ A B♭ B C");
  assert.equal(notes(6), "G G♯ A A♯ B C C♯ D D♯ E E♯ F♯");
  assert.equal(notes(1), "E♭♭ E♭ F♭ F G♭ A♭♭ A♭ B♭♭ B♭ C♭ C D♭");
  assert.equal(T.intervals(1).find((i) => i.id === "b3").note, "F♭", "the ♭3 of D♭ is F♭");
});

test("the interval between two pitches, within the octave", () => {
  assert.equal(T.intervalBetween(0, 0).short, "R");
  assert.equal(T.intervalBetween(0, 7).name, "perfect 5th");
  assert.equal(T.intervalBetween(9, 0).short, "♭3");
  assert.equal(T.intervalBetween(6, 0).name, "tritone");
});

test("the exact interval is told from the same note in another octave", () => {
  const places = (id) => T.intervalPlaces(4, 3, id).map((p) => `${p.string}:${p.fret}${p.exact ? "!" : ""}`).sort();
  // From the C on the A string, fret 3: the G just above it on three strings, and other Gs an octave away.
  assert.deepEqual(places("5"), ["0:3", "1:8", "2:0!", "2:12", "3:5!", "4:10!", "5:3"].sort());
  // The octave: the C twelve frets up, never the starting place itself.
  assert.deepEqual(places("8"), ["0:8", "1:1!", "2:5!", "3:10!", "5:8"].sort());
  assert.equal(T.midiAt(4, 3) + 12, T.midiAt(1, 1));
});

test("the next-string offset for every interval, on 4th pairs and on G to B", () => {
  const offsets = (string) => T.INTERVALS.map((i) => T.nextStringOffset(string, i.semis));
  const fourth = [-4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7];
  for (const string of [5, 4, 3, 1]) assert.deepEqual(offsets(string), fourth, `string ${string} to the next is a 4th`);
  assert.deepEqual(offsets(2), [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8], "G to B is a major 3rd");
  assert.equal(T.nextStringOffset(0, 7), null, "nothing above the high e");
  // Wherever the offset lands, it is exactly the interval above.
  for (let s = 1; s < 6; s++) for (const i of T.INTERVALS) {
    assert.equal(T.midiAt(s - 1, 5 + T.nextStringOffset(s, i.semis)), T.midiAt(s, 5) + i.semis);
  }
});

test("an interval's shape: the same string and the next string up, and when it's off the neck", () => {
  assert.deepEqual(T.intervalShape(4, 3, "5"), { same: { string: 4, fret: 10, onNeck: true }, next: { string: 3, offset: 2, fret: 5, onNeck: true, third: false } });
  assert.deepEqual(T.intervalShape(2, 5, "5").next, { string: 1, offset: 3, fret: 8, onNeck: true, third: true }, "G to B is a major 3rd");
  assert.equal(T.intervalShape(5, 8, "5").same.onNeck, false);
  assert.equal(T.intervalShape(5, 1, "b2").next.onNeck, false);
  assert.equal(T.intervalShape(0, 3, "5").next, null);
});

test("a note's lowest fret on a string", () => {
  assert.equal(T.lowestFret(5, 0), 8, "C on the low E string");
  assert.equal(T.lowestFret(5, 4), 0, "E is the open low E");
  assert.equal(T.lowestFret(5, 3), 11, "E♭ is a fret below the octave");
  assert.equal(T.lowestFret(1, 0), 1, "C on the B string");
});
