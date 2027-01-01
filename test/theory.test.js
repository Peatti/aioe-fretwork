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

test("the 12-bar blues forms, with the major ones named as dominant 7ths", () => {
  const prog = (mode, id) => T.PROGRESSIONS[mode].find((p) => p.id === id);
  // Degrees as numbers, four bars to a line: "1 1 1 1 | 4 4 1 1 | 5 4 1 5".
  const bars = (p) => p.degrees.map((d) => d + 1).join(" ").replace(/(\d \d \d \d) /g, "$1 | ");
  assert.equal(bars(prog("major", "quick-change")), "1 4 1 1 | 4 4 1 1 | 5 4 1 5");
  assert.equal(bars(prog("major", "blues")), "1 1 1 1 | 4 4 1 1 | 5 4 1 5");
  assert.equal(prog("major", "quick-change").name, "Quick-change 12-bar blues");
  assert.equal(prog("major", "blues").name, "Slow-change 12-bar blues");
  assert.equal(prog("major", "quick-change").bars, 4);
  assert.equal(T.PROGRESSIONS.major.filter((p) => p.name.includes("12-bar")).length, 2, "no duplicate form");

  const chords = (pitch, mode, id) => T.progressionChords(pitch, mode, prog(mode, id));
  const names = (pitch, mode, id) => chords(pitch, mode, id).map((c) => c.name).join(" ");
  assert.equal(names(9, "major", "quick-change"), "A7 D7 A7 A7 D7 D7 A7 A7 E7 D7 A7 E7");
  assert.equal(names(3, "major", "blues"), "E♭7 E♭7 E♭7 E♭7 A♭7 A♭7 E♭7 E♭7 B♭7 A♭7 E♭7 B♭7");
  assert.equal(names(6, "major", "quick-change"), "F♯7 B7 F♯7 F♯7 B7 B7 F♯7 F♯7 C♯7 B7 F♯7 C♯7");
  assert.deepEqual([...new Set(chords(9, "major", "quick-change").map((c) => c.nashville))], ["1⁷", "4⁷", "5⁷"]);
  assert.deepEqual(chords(9, "major", "blues")[0].tones.map((t) => t.name), ["A", "C♯", "E"], "still played as the triad");
  assert.ok(chords(9, "major", "blues").every((c) => c.quality === "7"));
  assert.throws(() => T.progressionChords(9, "minor", { ...prog("minor", "minor-blues"), dominant7: true }), /isn't major/);

  // The minor blues keeps its minor chords, and other forms their triads.
  assert.equal(names(9, "minor", "minor-blues"), "Am Am Am Am Dm Dm Am Am F Em Am Em");
  assert.deepEqual(chords(9, "minor", "minor-blues").map((c) => c.nashville).slice(8), ["♭6", "5m", "1m", "5m"]);
  assert.equal(names(7, "major", "pop"), "G D Em C");
  assert.deepEqual(chords(7, "major", "pop"), prog("major", "pop").degrees.map((d) => T.triads(7, "major")[d]));
});

test("seventh chords of a major key", () => {
  const chords = T.sevenths(0, "major");
  assert.deepEqual(chords.map((c) => c.name), ["Cmaj7", "Dm7", "Em7", "Fmaj7", "G7", "Am7", "Bm7♭5"]);
  assert.deepEqual(chords.map((c) => c.quality), ["maj7", "m7", "m7", "maj7", "7", "m7", "m7♭5"]);
  assert.deepEqual(chords.map((c) => c.roman), ["Imaj7", "ii7", "iii7", "IVmaj7", "V7", "vi7", "viiø7"]);
  assert.deepEqual(chords.map((c) => c.label), ["major 7th", "minor 7th", "minor 7th", "major 7th", "dominant 7th", "minor 7th", "half-diminished"]);
});

test("seventh chords of a natural minor key", () => {
  const chords = T.sevenths(0, "minor");
  assert.deepEqual(chords.map((c) => c.name), ["Cm7", "Dm7♭5", "E♭maj7", "Fm7", "Gm7", "A♭maj7", "B♭7"]);
  assert.deepEqual(chords.map((c) => c.quality), ["m7", "m7♭5", "maj7", "m7", "m7", "maj7", "7"]);
  assert.deepEqual(chords.map((c) => c.roman), ["i7", "iiø7", "IIImaj7", "iv7", "v7", "VImaj7", "VII7"]);
});

test("a seventh chord's tones are root, 3rd, 5th and 7th, spelled and labelled", () => {
  const tones = (c) => c.tones.map((t) => `${t.name} ${t.role} ${t.interval}`);
  const fsharp = T.sevenths(6, "major");
  assert.deepEqual(tones(fsharp[0]), ["F♯ R R", "A♯ 3 3", "C♯ 5 5", "E♯ 7 7"]);
  assert.deepEqual(tones(fsharp[4]), ["C♯ R R", "E♯ 3 3", "G♯ 5 5", "B 7 ♭7"]);
  assert.deepEqual(tones(fsharp[6]), ["E♯ R R", "G♯ 3 ♭3", "B 5 ♭5", "D♯ 7 ♭7"]);
  const eflat = T.sevenths(3, "minor");
  assert.deepEqual(eflat.map((c) => c.name), ["E♭m7", "Fm7♭5", "G♭maj7", "A♭m7", "B♭m7", "C♭maj7", "D♭7"]);
  assert.deepEqual(tones(eflat[5]), ["C♭ R R", "E♭ 3 3", "G♭ 5 5", "B♭ 7 7"]);
  assert.deepEqual(tones(eflat[1]), ["F R R", "A♭ 3 ♭3", "C♭ 5 ♭5", "E♭ 7 ♭7"]);
});

test("the 7th is labelled 7 when major and ♭7 when minor, in every key", () => {
  for (const mode of ["major", "minor"]) for (let pc = 0; pc < 12; pc++) for (const c of T.sevenths(pc, mode)) {
    const seventh = c.tones.find((t) => t.role === "7");
    assert.equal(seventh.role, "7");
    assert.equal(seventh.interval, c.quality === "maj7" ? "7" : "♭7", `${c.name}`);
  }
});

test("a seventh chord grows from the key's triad on the same degree", () => {
  for (const mode of ["major", "minor"]) for (let pc = 0; pc < 12; pc++) {
    const triads = T.triads(pc, mode);
    for (const c of T.sevenths(pc, mode)) {
      assert.equal(c.triad.name, triads[c.degree].name);
      assert.deepEqual(c.tones.slice(0, 3), triads[c.degree].tones);
    }
  }
  assert.equal(T.sevenths(0, "major")[4].triad.name, "G");
  assert.equal(T.sevenths(0, "major")[6].triad.name, "B°");
});

test("every position holds all four notes of every seventh chord", () => {
  assert.deepEqual(T.POSITIONS.map((p) => p.id), ["0-4", "3-7", "5-9", "8-12"]);
  for (const pos of T.POSITIONS) {
    const pitches = new Set();
    for (let s = 0; s < T.STRINGS.length; s++) for (let f = pos.from; f <= pos.to; f++) pitches.add(T.pitchAt(s, f));
    for (const mode of ["major", "minor"]) for (let pc = 0; pc < 12; pc++) for (const c of T.sevenths(pc, mode)) {
      assert.ok(c.tones.every((t) => pitches.has(t.pitch)), `${c.name} in ${pos.id}`);
    }
  }
});

// ---- CAGED

/** A shape's frets from the low E string to the high e, x for a string not played, as the issue writes them. */
const frets = (shape) => [5, 4, 3, 2, 1, 0].map((s) => shape.notes.find((n) => n.string === s)?.fret ?? "x").join(" ");

test("CAGED in C: the five shapes moved up the neck, in order", () => {
  const { chord, shapes } = T.caged(0);
  assert.equal(chord.name, "C");
  assert.deepEqual(shapes.map((s) => [s.id, s.start, frets(s)]), [
    ["C", 0, "x 3 2 0 1 0"],
    ["A", 3, "x 3 5 5 5 3"],
    ["G", 5, "8 7 5 5 5 8"],
    ["E", 8, "8 10 10 9 8 8"],
    ["D", 10, "x x 10 12 13 12"],
  ]);
});

test("CAGED in all 12 keys: every note is the chord's root, 3rd or 5th, spelled as the key spells it", () => {
  for (let key = 0; key < 12; key++) {
    const { chord, shapes } = T.caged(key);
    assert.equal(chord.name, T.keyName(key, "major"));
    assert.equal(shapes.length, 5);
    for (const shape of shapes) {
      assert.ok(shape.notes.some((n) => n.role === "R") && shape.notes.some((n) => n.role === "3") && shape.notes.some((n) => n.role === "5"), `${shape.id} in ${chord.name} has all three`);
      for (const n of shape.notes) {
        const tone = chord.tones.find((t) => t.pitch === T.pitchAt(n.string, n.fret));
        assert.ok(tone, `${shape.id} in ${chord.name}: string ${n.string}, fret ${n.fret} is in the chord`);
        assert.deepEqual([n.name, n.role, n.interval], [tone.name, tone.role, tone.interval]);
      }
    }
  }
  // F♯ major's E shape at fret 2 (2 4 4 3 2 2), high e first: an A♯, never a B♭.
  assert.deepEqual(T.caged(6).shapes[0].notes.map((n) => n.name), ["F♯", "C♯", "A♯", "F♯", "C♯", "F♯"]);
});

test("CAGED in all 12 keys: the five come up the neck in C–A–G–E–D order, from the lowest", () => {
  const cycle = "CAGEDCAGED";
  for (let key = 0; key < 12; key++) {
    const { shapes } = T.caged(key);
    const order = shapes.map((s) => s.id).join("");
    assert.ok(cycle.includes(order), `${T.keyName(key, "major")}: ${order}`);
    assert.ok(shapes[0].start <= 2, `${T.keyName(key, "major")} starts near the nut`);
    for (let i = 1; i < 5; i++) assert.ok(shapes[i].start > shapes[i - 1].start);
  }
  assert.equal(T.caged(7).shapes.map((s) => s.id).join(""), "GEDCA");
  assert.equal(T.caged(4).shapes.map((s) => s.id).join(""), "EDCAG");
});

test("CAGED: the keys where a shape runs past fret 12 report it, with the notes that don't fit", () => {
  const past = {};
  for (let key = 0; key < 12; key++) {
    const { shapes } = T.caged(key);
    const over = shapes.filter((s) => s.missing.length);
    if (over.length) past[T.keyName(key, "major")] = over.map((s) => `${s.id}: ${s.missing.map((n) => `${n.name} on ${T.stringName(n.string)} ${n.fret}`).join(", ")}`).join(" | ");
    for (const s of shapes) assert.equal(T.cagedPast(s) === null, !over.includes(s));
  }
  // The issue lists seven keys; F♯ is an eighth: its G shape (14 13 11 11 11 14) runs past too.
  assert.deepEqual(past, {
    C: "D: C on B 13",
    "D♭": "D: F on high e 13, D♭ on B 14, A♭ on G 13",
    "E♭": "E: E♭ on D 13, B♭ on A 13",
    F: "G: F on high e 13, F on low E 13",
    "F♯": "G: F♯ on high e 14, A♯ on A 13, F♯ on low E 14",
    "A♭": "A: C on B 13, A♭ on G 13, E♭ on D 13",
    "B♭": "C: B♭ on A 13",
    B: "C: D♯ on D 13, B on A 14",
  });
  assert.equal(T.cagedPast(T.caged(0).shapes[4]), "The D shape runs past the 12th fret: the C on the B string, fret 13 isn't drawn.");
  assert.equal(T.cagedPast(T.caged(5).shapes[4]), "The G shape runs past the 12th fret: the F on the high e string, fret 13; and the F on the low E string, fret 13 aren't drawn.");
});

test("CAGED: the line naming what each shape shares with the next, in C and in G", () => {
  const lines = (key) => T.caged(key).shapes.map((_, i, shapes) => T.cagedLink(shapes, i));
  assert.deepEqual(lines(0), [
    "The C shape and the A shape share the C on the A string, fret 3.",
    "The A shape and the G shape share three notes: the G on the D string, fret 5; the C on the G string, fret 5; and the E on the B string, fret 5.",
    "The G shape and the E shape share two notes: the C on the low E string, fret 8; and the C on the high e string, fret 8.",
    "The E shape and the D shape share the C on the D string, fret 10.",
    "The D shape is the highest of the five: after it the C shape comes round again, an octave up from fret 12.",
  ]);
  assert.deepEqual(lines(7), [
    "The G shape and the E shape share two notes: the G on the low E string, fret 3; and the G on the high e string, fret 3.",
    "The E shape and the D shape share the G on the D string, fret 5.",
    "The D shape and the C shape share three notes: the D on the G string, fret 7; the G on the B string, fret 8; and the B on the high e string, fret 7.",
    "The C shape and the A shape share the G on the A string, fret 10.",
    "The A shape is the highest of the five: after it the G shape comes round again, an octave up from fret 12.",
  ]);
  for (let key = 0; key < 12; key++) {
    const { shapes } = T.caged(key);
    for (let i = 0; i < 4; i++) assert.ok(T.sharedNotes(shapes[i], shapes[i + 1]).length > 0, `neighbours in ${key} share a note`);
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

const shapeFrets = (shape) => shape.map((p) => p.fret);

test("close shapes: one root, 3rd and 5th, one on each string of the set, within 4 frets, lowest first", () => {
  for (const mode of ["major", "minor"]) for (let pc = 0; pc < 12; pc++) for (const chord of T.triads(pc, mode)) for (const set of T.STRING_SETS) {
    const shapes = T.closeShapes(chord, set.id);
    const where = `${chord.name} on ${set.id}`;
    assert.ok(shapes.length > 0, `${where} has a close shape`);
    for (const shape of shapes) {
      assert.deepEqual(shape.map((p) => p.string), set.strings, `${where}: one note on each string of the set`);
      assert.deepEqual(shape.map((p) => p.role).sort(), ["3", "5", "R"], `${where}: one root, one 3rd and one 5th`);
      for (const p of shape) {
        assert.equal(T.pitchAt(p.string, p.fret), p.pitch);
        assert.equal(chord.tones.find((t) => t.role === p.role).pitch, p.pitch, `${where}: the ${p.role} is the chord's`);
        assert.ok(p.fret >= 0 && p.fret <= T.FRETS);
      }
      assert.ok(Math.max(...shapeFrets(shape)) - Math.min(...shapeFrets(shape)) <= 4, `${where}: within 4 frets`);
    }
    for (let i = 1; i < shapes.length; i++) assert.ok(T.lowerShape(shapes[i - 1], shapes[i]) < 0, `${where}: in order, lowest first, none twice`);
  }
});

test("a progression's close shapes: the lowest first, then the least movement, the lower on a tie, the same each time", () => {
  for (const mode of ["major", "minor"]) for (let pc = 0; pc < 12; pc++) {
    const triads = T.triads(pc, mode);
    for (const p of T.PROGRESSIONS[mode]) for (const set of T.STRING_SETS) {
      const chords = p.degrees.map((d) => triads[d]);
      const shapes = T.progressionShapes(chords, set.id);
      const where = `${p.id} in ${T.keyName(pc, mode)} ${mode} on ${set.id}`;
      assert.equal(shapes.length, chords.length, where);
      assert.deepEqual(shapes[0], T.closeShapes(chords[0], set.id)[0], `${where}: the first chord's lowest shape`);
      for (let i = 1; i < shapes.length; i++) {
        const options = T.closeShapes(chords[i], set.id);
        const least = Math.min(...options.map((s) => T.shapeMove(shapes[i - 1], s)));
        assert.equal(T.shapeMove(shapes[i - 1], shapes[i]), least, `${where}, step ${i + 1}: the least movement`);
        const ties = options.filter((s) => T.shapeMove(shapes[i - 1], s) === least);
        assert.deepEqual(shapes[i], ties[0], `${where}, step ${i + 1}: the lower on a tie`);
        assert.ok(options.some((s) => JSON.stringify(s) === JSON.stringify(shapes[i])), `${where}, step ${i + 1}: a close shape of its chord`);
      }
      assert.deepEqual(T.progressionShapes(chords, set.id), shapes, `${where}: the same each time`);
    }
  }
});

test("the three-chord trick in C on strings 1–3: the open C shape, then F and G close by", () => {
  const triads = T.triads(0, "major");
  const shapes = T.progressionShapes([0, 3, 4].map((d) => triads[d]), "1-3");
  assert.deepEqual(shapes.map(shapeFrets), [[0, 1, 0], [1, 1, 2], [3, 3, 4]]);
  assert.deepEqual(shapes.map((s) => s.map((p) => p.name).join(" ")), ["E C G", "F C A", "G D B"]);
  assert.deepEqual(shapes[0].map((p) => p.role), ["3", "R", "5"]);
});

test("what stays from one chord to the next: shared notes, and in close shapes the fingers that don't move", () => {
  const [C, , , F, G, Am] = T.triads(0, "major");
  assert.deepEqual(T.commonTones(C, F).map((t) => t.name), ["C"]);
  assert.deepEqual(T.commonTones(C, Am).map((t) => t.name), ["C", "E"]);
  assert.deepEqual(T.commonTones(F, G), []);
  const [c, f, g] = T.progressionShapes([C, F, G], "1-3");
  assert.deepEqual(T.sharedPlaces(c, f).map((p) => [p.name, p.string, p.fret]), [["C", 1, 1]], "the C on the B string, fret 1, stays put");
  assert.deepEqual(T.sharedPlaces(f, g), []);
});

test("tap tempo: steady taps give their bpm", () => {
  assert.equal(T.tapTempo([0, 500, 1000, 1500]), 120);
  assert.equal(T.tapTempo([0, 750]), 80);
  assert.equal(T.tapTempo([1000, 1600, 2200]), 100);
});

test("tap tempo: fewer than 2 taps give null", () => {
  assert.equal(T.tapTempo([]), null);
  assert.equal(T.tapTempo([1234]), null);
});

test("tap tempo: a gap over 2 seconds starts again", () => {
  assert.equal(T.tapTempo([0, 500, 1000, 3500]), null, "the tap after the gap is the first of a new run");
  assert.equal(T.tapTempo([0, 500, 1000, 3500, 4100]), 100, "only the taps after the gap count");
  assert.equal(T.tapTempo([0, 2000]), 40, "a gap of exactly 2 seconds still counts");
});

test("tap tempo: rounded to a whole bpm and clamped to 40–220", () => {
  assert.equal(T.tapTempo([0, 700]), 86); // 85.71…
  assert.equal(T.tapTempo([0, 100, 200]), 220); // 600 bpm
  assert.equal(T.tapTempo([0, 1900]), 40); // 31.6 bpm
  assert.deepEqual(T.TAP_TEMPO, { min: 40, max: 220, gap: 2000, taps: 4 });
});

test("tap tempo: only the last 4 taps count", () => {
  // The first intervals are slow; the last three are 500 ms apart.
  assert.equal(T.tapTempo([0, 1000, 2000, 2500, 3000, 3500]), 120);
});

test("Now and Next: the next different chord and how many bars away, counting the loop back to the top", () => {
  const prog = (mode, id) => T.PROGRESSIONS[mode].find((p) => p.id === id);
  const line = (chords, bar) => {
    const { now, next, bars } = T.nowNext(chords, bar);
    return `${now.name} ${next ? `${next.name} ${bars}` : "-"}`;
  };
  const all = (mode, id, key) => {
    const chords = T.progressionChords(key, mode, prog(mode, id));
    return chords.map((_, bar) => line(chords, bar));
  };
  assert.deepEqual(all("major", "blues", 9), [
    "A7 D7 4", "A7 D7 3", "A7 D7 2", "A7 D7 1", "D7 A7 2", "D7 A7 1",
    "A7 E7 2", "A7 E7 1", "E7 D7 1", "D7 A7 1", "A7 E7 1", "E7 A7 1",
  ]);
  assert.deepEqual(all("major", "quick-change", 9), [
    "A7 D7 1", "D7 A7 1", "A7 D7 2", "A7 D7 1", "D7 A7 2", "D7 A7 1",
    "A7 E7 2", "A7 E7 1", "E7 D7 1", "D7 A7 1", "A7 E7 1", "E7 A7 1",
  ]);
  assert.deepEqual(all("minor", "minor-blues", 9), [
    "Am Dm 4", "Am Dm 3", "Am Dm 2", "Am Dm 1", "Dm Am 2", "Dm Am 1",
    "Am F 2", "Am F 1", "F Em 1", "Em Am 1", "Am Em 1", "Em Am 1",
  ]);
  assert.deepEqual(all("major", "pop", 0), ["C G 1", "G Am 1", "Am F 1", "F C 1"]);
  // The rock progression ends on the 1 and starts on it: from bar 4 the next different chord is the 5, in bar 2.
  assert.deepEqual(all("major", "rock", 0), ["C G 1", "G F 1", "F C 1", "C G 2"]);
  // One chord all the way round has no next.
  assert.equal(line(T.progressionChords(0, "major", { degrees: [0, 0] }), 1), "C -");
});

test("the change cue: in the bar before each real change, the next chord's root, counting the loop back to the top", () => {
  const prog = (mode, id) => T.PROGRESSIONS[mode].find((p) => p.id === id);
  const cues = (mode, id, key) =>
    T.changeCues(T.progressionChords(key, mode, prog(mode, id))).map((r) => (r ? r.name : "-")).join(" ");
  // Slow change in A: cues in bars 4 (→D), 6 (→A), 8 (→E), 9 (→D), 10 (→A) and 12 (→A, back to the top).
  assert.equal(cues("major", "blues", 9), "- - - D - A - E D A E A");
  assert.equal(cues("major", "quick-change", 9), "D A - D - A - E D A E A");
  assert.equal(cues("minor", "minor-blues", 9), "- - - D - A - F E A E A");
  // Every bar of a 4-chord progression changes, and the last loops to bar 1's chord.
  assert.equal(cues("major", "pop", 0), "G A F C");
  // The rock progression ends on the 1 and starts on it: no cue in bar 4.
  assert.equal(cues("major", "rock", 0), "G F C -");
  // The cue is the root: its pitch too.
  assert.equal(T.changeCues(T.progressionChords(9, "major", prog("major", "blues")))[3].pitch, 2);
  // One chord all the way round never cues.
  assert.deepEqual(T.changeCues(T.progressionChords(0, "major", { degrees: [0, 0] })), [null, null]);
  assert.deepEqual(T.changeCues(T.progressionChords(0, "major", { degrees: [0] })), [null]);
});

test("the scale for a bar: the main scale on the key, or the chord's own scale on its root", () => {
  const prog = (mode, id) => T.PROGRESSIONS[mode].find((p) => p.id === id);
  const shown = (key, mode, id, main, overrides) => {
    const chords = T.progressionChords(key, mode, prog(mode, id));
    return chords.map((_, bar) => T.barScale(key, chords, bar, main, overrides));
  };
  // No overrides: every bar the main scale on the key.
  const plain = shown(9, "major", "blues", "minpent");
  assert.equal(plain.length, 12);
  for (const b of plain) {
    assert.equal(b.id, "minpent");
    assert.deepEqual(b.root, { pitch: 9, name: "A" });
    assert.equal(names(b.notes), "A C D E G");
    assert.equal(b.override, false);
  }
  assert.deepEqual(shown(9, "major", "blues", "minpent", {}).map((b) => b.id), plain.map((b) => b.id), "an empty set of overrides is none");

  // An override on the 4: its bars (5, 6 and 10 of the slow change) D mixolydian, the rest the main scale on A.
  const four = shown(9, "major", "blues", "minpent", { "4⁷": "mixolydian" });
  four.forEach((b, i) => {
    if ([4, 5, 9].includes(i)) {
      assert.equal(b.id, "mixolydian", `bar ${i + 1}`);
      assert.deepEqual(b.root, { pitch: 2, name: "D" });
      assert.equal(names(b.notes), "D E F♯ G A B C");
      assert.equal(b.notes[0].interval, "R");
      assert.equal(b.override, true);
    } else {
      assert.equal(b.id, "minpent", `bar ${i + 1}`);
      assert.equal(b.root.name, "A");
    }
  });
  // An override on the 1 is rooted on the key, as the 1's root is.
  assert.equal(names(shown(9, "major", "blues", "minpent", { "1⁷": "mixolydian" })[0].notes), "A B C♯ D E F♯ G");

  // A key with flats: the 4 in F is B♭, and in E♭ the 4 is A♭, spelled as the key does, not as G♯.
  assert.equal(names(shown(5, "major", "blues", "major", { "4⁷": "mixolydian" })[4].notes), "B♭ C D E♭ F G A♭");
  const eFlat = shown(3, "major", "pop", "major", { 4: "dorian" });
  assert.deepEqual(eFlat[3].root, { pitch: 8, name: "A♭" });
  assert.equal(names(eFlat[3].notes), "A♭ B♭ C♭ D♭ E♭ F G♭");
  assert.equal(names(eFlat[0].notes), "E♭ F G A♭ B♭ C D");
  // A minor key: the ♭6 in C minor is A♭, in lydian A♭ B♭ C D E♭ F G.
  assert.equal(names(shown(0, "minor", "minor-pop", "minor", { "♭6": "lydian" })[1].notes), "A♭ B♭ C D E♭ F G");
});
