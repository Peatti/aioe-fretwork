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

const frets = (shape) => shape.map((p) => p.fret);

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
      assert.ok(Math.max(...frets(shape)) - Math.min(...frets(shape)) <= 4, `${where}: within 4 frets`);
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
  assert.deepEqual(shapes.map(frets), [[0, 1, 0], [1, 1, 2], [3, 3, 4]]);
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
