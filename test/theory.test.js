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
