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
