// The music theory behind Fretwork: scales, triads, seventh chords and the notes on the neck, spelled the way a musician would.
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

  /** The seventh chords a major or natural minor key holds, by triad quality and the 7th's semitones above the root. */
  const SEVENTH = {
    "major 11": { quality: "maj7", label: "major 7th", suffix: "maj7", mark: "maj7" },
    "major 10": { quality: "7", label: "dominant 7th", suffix: "7", mark: "7" },
    "minor 10": { quality: "m7", label: "minor 7th", suffix: "m7", mark: "7" },
    "diminished 10": { quality: "m7♭5", label: "half-diminished", suffix: "m7♭5", mark: "ø7" },
  };

  /** The seven seventh chords of a major or natural minor key: each triad with the scale note a 7th above its root on
   *  top. `{ degree, roman, name, quality, label, triad, tones }`, where `triad` is the triad it grows from (as `triads`
   *  gives it) and `tones` are root, 3rd, 5th and 7th, the 7th labelled "7" (major 7th) or "♭7" (minor 7th). */
  function sevenths(pitch, mode) {
    const notes = scale(pitch, mode === "minor" ? "minor" : "major");
    return triads(pitch, mode).map((triad, i) => {
      const root = notes[i], seventh = notes[(i + 6) % 7];
      const s = mod12(seventh.pitch - root.pitch);
      const q = SEVENTH[`${triad.quality} ${s}`];
      if (!q) throw new Error(`no seventh chord for a ${triad.quality} triad with a 7th ${s} semitones up`);
      const roman = QUALITY[triad.quality].lower ? ROMAN[i].toLowerCase() : ROMAN[i];
      return {
        degree: i,
        roman: roman + q.mark,
        name: root.name + q.suffix,
        quality: q.quality,
        label: q.label,
        triad,
        tones: [...triad.tones, { pitch: seventh.pitch, name: seventh.name, role: "7", interval: s === 11 ? "7" : "♭7" }],
      };
    });
  }

  /** Stretches of the neck to play an arpeggio in, frets `from` to `to` inclusive. "all" is the whole neck. */
  const POSITIONS = [
    { id: "all", name: "Whole neck", from: 0, to: 12 },
    { id: "0-4", name: "Frets 0–4", from: 0, to: 4 },
    { id: "3-7", name: "Frets 3–7", from: 3, to: 7 },
    { id: "5-9", name: "Frets 5–9", from: 5, to: 9 },
    { id: "8-12", name: "Frets 8–12", from: 8, to: 12 },
  ];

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

  const FretworkTheory = { POSITIONS, PROGRESSIONS, SCALES, STRINGS, STRING_SETS, FRETS, KEY_SPELLING, flavourOf, keyName, scale, triads, sevenths, pitchAt, noteName };
  if (typeof module === "object" && module.exports) module.exports = FretworkTheory;
  else root.FretworkTheory = FretworkTheory;
})(typeof globalThis === "object" ? globalThis : this);
