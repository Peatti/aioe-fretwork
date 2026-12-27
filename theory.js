// The music theory behind Fretwork: scales, triads, intervals and the notes on the neck, spelled the way a musician would.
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

  /** The intervals within an octave, from a starting note: `letters` is how many letters up the note is spelled. */
  const INTERVALS = [
    { id: "b2", short: "♭2", name: "minor 2nd", semis: 1, letters: 1 },
    { id: "2", short: "2", name: "major 2nd", semis: 2, letters: 1 },
    { id: "b3", short: "♭3", name: "minor 3rd", semis: 3, letters: 2 },
    { id: "3", short: "3", name: "major 3rd", semis: 4, letters: 2 },
    { id: "4", short: "4", name: "perfect 4th", semis: 5, letters: 3 },
    { id: "b5", short: "♭5", name: "tritone", semis: 6, letters: 4 },
    { id: "5", short: "5", name: "perfect 5th", semis: 7, letters: 4 },
    { id: "b6", short: "♭6", name: "minor 6th", semis: 8, letters: 5 },
    { id: "6", short: "6", name: "major 6th", semis: 9, letters: 5 },
    { id: "b7", short: "♭7", name: "minor 7th", semis: 10, letters: 6 },
    { id: "7", short: "7", name: "major 7th", semis: 11, letters: 6 },
    { id: "8", short: "8", name: "octave", semis: 12, letters: 7 },
  ];

  function intervalDef(id) {
    const def = INTERVALS.find((i) => i.id === id);
    if (!def) throw new Error(`no interval "${id}"`);
    return def;
  }

  /** Every interval from a starting note, spelled from it (the start spelled as its major key is):
   *  `{ id, short, name, semis, pitch, note }`. The ♭3 of D♭ is F♭. */
  function intervals(pitch) {
    const letter = LETTERS.indexOf(keyName(pitch, "major")[0]);
    return INTERVALS.map((i) => {
      const p = mod12(pitch + i.semis);
      return { ...i, pitch: p, note: spell((letter + i.letters) % 7, p) };
    });
  }

  /** The interval from one pitch class up to another, within the octave: the root (`id` "R") or an INTERVALS entry. */
  function intervalBetween(from, to) {
    const semis = mod12(to - from);
    return semis === 0 ? { id: "R", short: "R", name: "root", semis: 0 } : INTERVALS.find((i) => i.semis === semis);
  }

  /** How high a place sounds, as a MIDI note number, so places an octave apart can be told apart. */
  function midiAt(string, fret) {
    return STRINGS[string].open + fret;
  }

  /** The lowest fret on a string with a pitch class: 0 to 11. */
  function lowestFret(string, pitch) {
    return mod12(pitch - STRINGS[string].open);
  }

  /** Every place on the neck with the note an interval above the place `string`, `fret`: `{ string, fret, exact }`.
   *  `exact` when the place is exactly that interval above; the same note in another octave isn't. */
  function intervalPlaces(string, fret, id) {
    const def = intervalDef(id);
    const target = midiAt(string, fret) + def.semis;
    const places = [];
    for (let s = 0; s < STRINGS.length; s++) {
      for (let f = 0; f <= FRETS; f++) {
        if (s === string && f === fret) continue;
        if (mod12(midiAt(s, f) - target) === 0) places.push({ string: s, fret: f, exact: midiAt(s, f) === target });
      }
    }
    return places;
  }

  /** How many frets higher (or lower, if negative) an interval sits on the next string up from `string`, or null if
   *  `string` is the high e. Strings are tuned a 4th apart, but the G and B strings a major 3rd. */
  function nextStringOffset(string, semis) {
    if (string === 0) return null;
    return semis - (STRINGS[string - 1].open - STRINGS[string].open);
  }

  /** Where an interval above the place `string`, `fret` sits on the same string and on the next string up.
   *  `same` and `next` are `{ string, fret, onNeck }`. `next` also has `offset` (frets higher) and `third`, true when the
   *  two strings are a major 3rd apart (G to B) rather than a 4th; it is null on the high e. */
  function intervalShape(string, fret, id) {
    const { semis } = intervalDef(id);
    const onNeck = (f) => f >= 0 && f <= FRETS;
    const same = { string, fret: fret + semis, onNeck: onNeck(fret + semis) };
    const offset = nextStringOffset(string, semis);
    const next = offset === null ? null
      : { string: string - 1, offset, fret: fret + offset, onNeck: onNeck(fret + offset), third: semis - offset === 4 };
    return { same, next };
  }

  const FretworkTheory = {
    PROGRESSIONS, SCALES, STRINGS, STRING_SETS, FRETS, KEY_SPELLING, INTERVALS, flavourOf, keyName, scale, triads, pitchAt, noteName,
    intervals, intervalBetween, midiAt, lowestFret, intervalPlaces, nextStringOffset, intervalShape,
  };
  if (typeof module === "object" && module.exports) module.exports = FretworkTheory;
  else root.FretworkTheory = FretworkTheory;
})(typeof globalThis === "object" ? globalThis : this);
