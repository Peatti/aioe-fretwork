// The music theory behind Fretwork: scales, triads, progressions and their close shapes, and the notes on the neck,
// spelled the way a musician would.
// No screen or protocol here, so it can be tested on its own (test/theory.test.js). Pitches are pitch classes,
// 0 = C to 11 = B. Notes are spelled from their degree: the 3rd of a scale always takes the letter two up from the root.
(function (root) {
  const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
  const LETTER_PITCH = [0, 2, 4, 5, 7, 9, 11];
  const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];

  /** How a key on each pitch is spelled, when the scale sounds major (a major 3rd) or minor (a minor 3rd). */
  const KEY_SPELLING = {
    major: ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"],
    minor: ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "G♯", "A", "B♭", "B"],
  };
  const SHARPS = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  const FLATS = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];

  /** Each scale's steps are [degree 1–7, semitones above the root]. `blue` is the semitones of its blue note. */
  const SCALES = [
    { id: "major", name: "Major", group: "Common", steps: [[1, 0], [2, 2], [3, 4], [4, 5], [5, 7], [6, 9], [7, 11]] },
    { id: "minor", name: "Natural minor", group: "Common", steps: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 7], [6, 8], [7, 10]] },
    { id: "majpent", name: "Major pentatonic", group: "Common", steps: [[1, 0], [2, 2], [3, 4], [5, 7], [6, 9]] },
    { id: "minpent", name: "Minor pentatonic", group: "Common", steps: [[1, 0], [3, 3], [4, 5], [5, 7], [7, 10]] },
    { id: "blues", name: "Blues", group: "Common", steps: [[1, 0], [3, 3], [4, 5], [5, 6], [5, 7], [7, 10]], blue: 6 },
    { id: "harmonic", name: "Harmonic minor", group: "Minor", steps: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 7], [6, 8], [7, 11]] },
    { id: "melodic", name: "Melodic minor", group: "Minor", steps: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 7], [6, 9], [7, 11]] },
    { id: "dorian", name: "Dorian", group: "Modes", steps: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 7], [6, 9], [7, 10]] },
    { id: "phrygian", name: "Phrygian", group: "Modes", steps: [[1, 0], [2, 1], [3, 3], [4, 5], [5, 7], [6, 8], [7, 10]] },
    { id: "lydian", name: "Lydian", group: "Modes", steps: [[1, 0], [2, 2], [3, 4], [4, 6], [5, 7], [6, 9], [7, 11]] },
    { id: "mixolydian", name: "Mixolydian", group: "Modes", steps: [[1, 0], [2, 2], [3, 4], [4, 5], [5, 7], [6, 9], [7, 10]] },
    { id: "locrian", name: "Locrian", group: "Modes", steps: [[1, 0], [2, 1], [3, 3], [4, 5], [5, 6], [6, 8], [7, 10]] },
  ];

  /** Standard tuning, string 1 (high e) first, as MIDI note numbers. */
  const STRINGS = [
    { name: "e", open: 64 }, { name: "B", open: 59 }, { name: "G", open: 55 },
    { name: "D", open: 50 }, { name: "A", open: 45 }, { name: "E", open: 40 },
  ];
  /** Groups of three neighbouring strings, by index into STRINGS, for practising triads a few strings at a time. */
  const STRING_SETS = [
    { id: "1-3", strings: [0, 1, 2] }, { id: "2-4", strings: [1, 2, 3] },
    { id: "3-5", strings: [2, 3, 4] }, { id: "4-6", strings: [3, 4, 5] },
  ];
  const FRETS = 12;

  const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
  const QUALITY = {
    major: { suffix: "", lower: false, mark: "" },
    minor: { suffix: "m", lower: true, mark: "" },
    diminished: { suffix: "°", lower: true, mark: "°" },
    augmented: { suffix: "+", lower: false, mark: "+" },
  };

  const mod12 = (n) => ((n % 12) + 12) % 12;
  const accidentals = (d) => (d > 0 ? "♯".repeat(d) : "♭".repeat(-d));

  function scaleDef(id) {
    const def = SCALES.find((s) => s.id === id);
    if (!def) throw new Error(`no scale "${id}"`);
    return def;
  }

  /** "minor" when the scale has a minor 3rd, else "major": decides how its root is spelled. */
  function flavourOf(id) {
    return scaleDef(id).steps.some(([degree, semis]) => degree === 3 && semis === 3) ? "minor" : "major";
  }

  function keyName(pitch, flavour) {
    return KEY_SPELLING[flavour][mod12(pitch)];
  }

  /** The note at `pitch` written with `letter` (0 = C … 6 = B). */
  function spell(letter, pitch) {
    let d = mod12(pitch - LETTER_PITCH[letter]);
    if (d > 6) d -= 12;
    return LETTERS[letter] + accidentals(d);
  }

  /** The notes of a scale on `pitch`, in order: `{ degree, pitch, name, interval, blue }`. */
  function scale(pitch, id) {
    const def = scaleDef(id);
    const rootName = keyName(pitch, flavourOf(id));
    const rootLetter = LETTERS.indexOf(rootName[0]);
    return def.steps.map(([degree, semis]) => {
      const p = mod12(pitch + semis);
      return {
        degree,
        pitch: p,
        name: spell((rootLetter + degree - 1) % 7, p),
        interval: degree === 1 ? "R" : accidentals(semis - MAJOR_STEPS[degree - 1]) + degree,
        blue: def.blue === semis,
      };
    });
  }

  /** The seven triads of a major or natural minor key: `{ degree, roman, nashville, name, quality, tones }`.
   *  `nashville` numbers each chord from the key's root, as the Nashville number system writes it: 1, 2m, ♭3, 7°. */
  function triads(pitch, mode) {
    const notes = scale(pitch, mode === "minor" ? "minor" : "major");
    return notes.map((root, i) => {
      const third = notes[(i + 2) % 7], fifth = notes[(i + 4) % 7];
      const t = mod12(third.pitch - root.pitch), f = mod12(fifth.pitch - root.pitch);
      const quality = t === 4 ? (f === 8 ? "augmented" : "major") : f === 6 ? "diminished" : "minor";
      const q = QUALITY[quality];
      return {
        degree: i,
        roman: (q.lower ? ROMAN[i].toLowerCase() : ROMAN[i]) + q.mark,
        name: root.name + q.suffix,
        nashville: (root.interval === "R" ? "1" : root.interval) + q.suffix,
        quality,
        tones: [
          { pitch: root.pitch, name: root.name, role: "R", interval: "R" },
          { pitch: third.pitch, name: third.name, role: "3", interval: t === 4 ? "3" : "♭3" },
          { pitch: fifth.pitch, name: fifth.name, role: "5", interval: f === 7 ? "5" : f === 6 ? "♭5" : "♯5" },
        ],
      };
    });
  }

  /** Common progressions, as degrees of the key (0 = the 1 chord), using only the key's own triads.
   *  `bars` is how many chords to a line when they are shown, for forms like the 12-bar blues. */
  const PROGRESSIONS = {
    major: [
      { id: "three-chord", name: "Three-chord trick", use: "Rock, folk and country", degrees: [0, 3, 4] },
      { id: "pop", name: "Pop progression", use: "Countless pop songs", degrees: [0, 4, 5, 3] },
      { id: "doo-wop", name: "'50s progression", use: "Doo-wop and ballads", degrees: [0, 5, 3, 4] },
      { id: "sad-pop", name: "Minor-feel pop", use: "The pop progression starting on the 6m", degrees: [5, 3, 0, 4] },
      { id: "jazz", name: "2–5–1", use: "The jazz turnaround", degrees: [1, 4, 0] },
      { id: "rock", name: "Rock", use: "Classic rock: down from the 5 to the 4", degrees: [0, 4, 3, 0] },
      { id: "blues", name: "12-bar blues", use: "Blues and rock 'n' roll, one chord a bar", degrees: [0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4], bars: 4 },
    ],
    minor: [
      { id: "minor-three", name: "Minor three-chord", use: "The minor 1, 4 and 5", degrees: [0, 3, 4] },
      { id: "minor-pop", name: "Minor pop", use: "Epic, anthemic pop and film music", degrees: [0, 5, 2, 6] },
      { id: "aeolian", name: "Aeolian rock", use: "Rock and metal riffs", degrees: [0, 5, 6, 0] },
      { id: "down-and-back", name: "Down and back", use: "Steps down from the 1m and back up", degrees: [0, 6, 5, 6] },
      { id: "minor-jazz", name: "Minor 2–5–1", use: "The minor turnaround", degrees: [1, 4, 0] },
      { id: "minor-blues", name: "Minor 12-bar blues", use: "Minor blues, one chord a bar", degrees: [0, 0, 0, 0, 3, 3, 0, 0, 5, 4, 0, 4], bars: 4 },
    ],
  };

  /** The pitch class at a fret (0 = open) on a string (0 = high e). */
  function pitchAt(string, fret) {
    return mod12(STRINGS[string].open + fret);
  }

  /** A pitch's name: as the scale spells it, or else with flats in a flat key and sharps otherwise. */
  function noteName(pitch, notes) {
    const own = notes.find((n) => n.pitch === pitch);
    if (own) return own.name;
    return (notes.some((n) => n.name.includes("♭")) ? FLATS : SHARPS)[pitch];
  }

  /** The tones of chord `a` whose pitch is also in chord `b`: the notes that stay when `a` moves to `b`. */
  function commonTones(a, b) {
    return a.tones.filter((t) => b.tones.some((u) => u.pitch === t.pitch));
  }

  /** The notes of shape `a` at the same string and fret in shape `b`: the fingers that stay put from one to the other. */
  function sharedPlaces(a, b) {
    return a.filter((p) => b.some((q) => q.string === p.string && q.fret === p.fret));
  }

  /** Every close shape of a triad on a string set: one root, one 3rd and one 5th, one on each of its three strings,
   *  within 4 frets from the lowest to the highest. Each is a list of `{ string, fret, pitch, name, role, interval }`
   *  in the set's string order, and the list runs from the lowest on the neck up (see `lowerShape`). */
  function closeShapes(triad, setId) {
    const set = STRING_SETS.find((x) => x.id === setId);
    if (!set) throw new Error(`no string set "${setId}"`);
    const choices = set.strings.map((string) => {
      const places = [];
      for (let fret = 0; fret <= FRETS; fret++) {
        const tone = triad.tones.find((t) => t.pitch === pitchAt(string, fret));
        if (tone) places.push({ string, fret, ...tone });
      }
      return places;
    });
    const shapes = [];
    for (const a of choices[0]) for (const b of choices[1]) for (const c of choices[2]) {
      const shape = [a, b, c];
      const frets = shape.map((p) => p.fret);
      if (new Set(shape.map((p) => p.role)).size === 3 && Math.max(...frets) - Math.min(...frets) <= 4) shapes.push(shape);
    }
    return shapes.sort(lowerShape);
  }

  /** Which of two shapes on the same strings sits lower on the neck: the lower lowest fret, then the lower highest fret,
   *  then the lower fret string by string from the lowest string. Below 0 when `a` is the lower. */
  function lowerShape(a, b) {
    const lo = (s) => Math.min(...s.map((p) => p.fret)), hi = (s) => Math.max(...s.map((p) => p.fret));
    if (lo(a) !== lo(b)) return lo(a) - lo(b);
    if (hi(a) !== hi(b)) return hi(a) - hi(b);
    for (let i = a.length - 1; i >= 0; i--) if (a[i].fret !== b[i].fret) return a[i].fret - b[i].fret;
    return 0;
  }

  /** How far the fingers move from one shape to the next on the same strings: the frets moved, summed over the strings. */
  function shapeMove(from, to) {
    return from.reduce((sum, p, i) => sum + Math.abs(p.fret - to[i].fret), 0);
  }

  /** One close shape per step of a progression (a list of triads) on a string set. The first step takes its lowest
   *  shape; each later step the shape that moves least from the one before, the lower on a tie. Always worked out from
   *  the first step, so a step's shape is the same however it is reached. */
  function progressionShapes(chords, setId) {
    const shapes = [];
    for (const chord of chords) {
      const options = closeShapes(chord, setId);
      const prev = shapes[shapes.length - 1];
      shapes.push(prev ? options.reduce((best, s) => (shapeMove(prev, s) < shapeMove(prev, best) ? s : best)) : options[0]);
    }
    return shapes;
  }

  const FretworkTheory = { PROGRESSIONS, SCALES, STRINGS, STRING_SETS, FRETS, KEY_SPELLING, flavourOf, keyName, scale, triads, pitchAt, noteName,
    commonTones, closeShapes, sharedPlaces, lowerShape, shapeMove, progressionShapes };
  if (typeof module === "object" && module.exports) module.exports = FretworkTheory;
  else root.FretworkTheory = FretworkTheory;
})(typeof globalThis === "object" ? globalThis : this);
