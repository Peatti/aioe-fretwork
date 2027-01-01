// The music theory behind Fretwork: scales, triads, seventh chords, CAGED shapes, intervals, progressions and their close
// shapes, and the notes on the neck, spelled the way a musician would.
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

  /** The notes of a scale on `pitch`, in order: `{ degree, pitch, name, interval, blue }`. Its root is spelled
   *  `rootName` if given (as a chord's root is spelled in its key), else as a key on `pitch` with the scale's 3rd. */
  function scale(pitch, id, rootName = keyName(pitch, flavourOf(id))) {
    const def = scaleDef(id);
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
    "major 11": { quality: "maj7", label: "major 7th", mark: "maj7" },
    "major 10": { quality: "7", label: "dominant 7th", mark: "7" },
    "minor 10": { quality: "m7", label: "minor 7th", mark: "7" },
    "diminished 10": { quality: "m7♭5", label: "half-diminished", mark: "ø7" },
  };

  /** The seven seventh chords of a major or natural minor key: each triad with the scale note a 7th above its root on
   *  top. `{ degree, roman, name, quality, label, triad, tones }`, where `triad` is the triad it grows from (as `triads`
   *  gives it) and `tones` are root, 3rd, 5th and 7th, the 7th labelled "7" (major 7th) or "♭7" (minor 7th). */
  function sevenths(pitch, mode) {
    const notes = scale(pitch, mode === "minor" ? "minor" : "major");
    return triads(pitch, mode).map((triad, i) => {
      const root = notes[i], seventh = notes[(i + 6) % 7];
      const semis = mod12(seventh.pitch - root.pitch);
      const kind = SEVENTH[`${triad.quality} ${semis}`];
      if (!kind) throw new Error(`no seventh chord for a ${triad.quality} triad with a 7th ${semis} semitones up`);
      const roman = QUALITY[triad.quality].lower ? ROMAN[i].toLowerCase() : ROMAN[i];
      return {
        degree: i,
        roman: roman + kind.mark,
        name: root.name + kind.quality,
        quality: kind.quality,
        label: kind.label,
        triad,
        tones: [...triad.tones, { pitch: seventh.pitch, name: seventh.name, role: "7", interval: semis === 11 ? "7" : "♭7" }],
      };
    });
  }

  /** Stretches of the neck to play an arpeggio in, frets `from` to `to` inclusive, as STRING_SETS are groups of strings. */
  const POSITIONS = [
    { id: "0-4", from: 0, to: 4 }, { id: "3-7", from: 3, to: 7 },
    { id: "5-9", from: 5, to: 9 }, { id: "8-12", from: 8, to: 12 },
  ];

  /** Common progressions, as degrees of the key (0 = the 1 chord), built on the key's own triads.
   *  `bars` is how many chords to a line when they are shown, for forms like the 12-bar blues. `dominant7` names every
   *  chord as a dominant 7th (A7, D7, E7 in A), as the major blues plays them; see `progressionChords`. */
  const PROGRESSIONS = {
    major: [
      { id: "three-chord", name: "Three-chord trick", use: "Rock, folk and country", degrees: [0, 3, 4] },
      { id: "pop", name: "Pop progression", use: "Countless pop songs", degrees: [0, 4, 5, 3] },
      { id: "doo-wop", name: "'50s progression", use: "Doo-wop and ballads", degrees: [0, 5, 3, 4] },
      { id: "sad-pop", name: "Minor-feel pop", use: "The pop progression starting on the 6m", degrees: [5, 3, 0, 4] },
      { id: "jazz", name: "2–5–1", use: "The jazz turnaround", degrees: [1, 4, 0] },
      { id: "rock", name: "Rock", use: "Classic rock: down from the 5 to the 4", degrees: [0, 4, 3, 0] },
      { id: "blues", name: "Slow-change 12-bar blues", use: "Blues and rock 'n' roll, one chord a bar", degrees: [0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4], bars: 4, dominant7: true },
      { id: "quick-change", name: "Quick-change 12-bar blues", use: "The 12-bar blues with the 4 in bar 2", degrees: [0, 3, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4], bars: 4, dominant7: true },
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

  /** The chords of a progression in a key, one per step, as `triads` gives them. In a `dominant7` form (its chords all
   *  major triads) each is named and numbered as a dominant 7th: A7 and 1⁷ rather than A and 1, `quality` "7". Its
   *  `tones` stay the triad's root, 3rd and 5th, the notes shown and played. */
  function progressionChords(pitch, mode, prog) {
    const chords = triads(pitch, mode);
    return prog.degrees.map((d) => {
      const c = chords[d];
      if (!prog.dominant7) return c;
      if (c.quality !== "major") throw new Error(`${prog.id}: a dominant 7th on the ${c.nashville} chord, which isn't major`);
      return { ...c, name: c.name + "7", nashville: c.nashville + "⁷", quality: "7" };
    });
  }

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

  /** The five movable major chord shapes of the CAGED system, as open chords: frets from the low E string to the high e,
   *  null for a string not played. `root` is the open chord's pitch; moving every fret up by the same amount, 0 to 11,
   *  takes the shape to any key. */
  const CAGED_SHAPES = [
    { id: "C", root: 0, frets: [null, 3, 2, 0, 1, 0] },
    { id: "A", root: 9, frets: [null, 0, 2, 2, 2, 0] },
    { id: "G", root: 7, frets: [3, 2, 0, 0, 0, 3] },
    { id: "E", root: 4, frets: [0, 2, 2, 1, 0, 0] },
    { id: "D", root: 2, frets: [null, null, 0, 2, 3, 2] },
  ];

  /** A string's name in a sentence: the two E strings are told apart as low and high. */
  function stringName(string) {
    return string === 0 ? "high e" : string === 5 ? "low E" : STRINGS[string].name;
  }

  /** The five CAGED shapes of the major chord on `pitch`, in the order they come up the neck:
   *  `{ chord, shapes: [{ id, start, notes, missing }] }`. Each note is `{ string, fret, pitch, name, role, interval }`,
   *  string 0 being the high e; `start` is the shape's lowest fret; `missing` lists the notes past fret FRETS, which
   *  are also in `notes` but can't be drawn on the neck. */
  function caged(pitch) {
    const chord = triads(pitch, "major")[0];
    const shapes = CAGED_SHAPES.map((shape) => {
      const shift = mod12(pitch - shape.root);
      const notes = [];
      shape.frets.forEach((open, i) => {
        if (open === null) return;
        const string = STRINGS.length - 1 - i, fret = open + shift;
        const tone = chord.tones.find((t) => t.pitch === pitchAt(string, fret));
        notes.push({ string, fret, pitch: tone.pitch, name: tone.name, role: tone.role, interval: tone.interval });
      });
      notes.sort((a, b) => a.string - b.string);
      return { id: shape.id, start: Math.min(...notes.map((n) => n.fret)), notes, missing: notes.filter((n) => n.fret > FRETS) };
    });
    shapes.sort((a, b) => a.start - b.start);
    return { chord, shapes };
  }

  /** The notes two shapes share: the same string and fret in both, from the low E up. */
  function sharedNotes(a, b) {
    return a.notes.filter((n) => b.notes.some((m) => m.string === n.string && m.fret === n.fret)).reverse();
  }

  const where = (n) => `the ${n.name} on the ${stringName(n.string)} string, fret ${n.fret}`;
  /** Places on the neck in a sentence: semicolons between them, since each has a comma of its own. */
  const places = (notes) => (notes.length === 1 ? where(notes[0]) : `${notes.slice(0, -1).map(where).join("; ")}; and ${where(notes.at(-1))}`);

  /** One sentence naming what shape `i` of `shapes` (from caged()) shares with the next one up the neck. The highest
   *  shape says where the first comes round again, an octave up. */
  function cagedLink(shapes, i) {
    const a = shapes[i], b = shapes[i + 1];
    if (!b) return `The ${a.id} shape is the highest of the five: after it the ${shapes[0].id} shape comes round again, an octave up from fret ${shapes[0].start + 12}.`;
    const shared = sharedNotes(a, b);
    const pair = `The ${a.id} shape and the ${b.id} shape`;
    if (shared.length === 0) return `${pair} share no notes.`;
    if (shared.length === 1) return `${pair} share ${places(shared)}.`;
    return `${pair} share ${["two", "three", "four"][shared.length - 2] ?? shared.length} notes: ${places(shared)}.`;
  }

  /** One sentence naming the notes of a shape (from caged()) that are past fret FRETS and can't be drawn, or null. */
  function cagedPast(shape) {
    const { missing } = shape;
    if (!missing.length) return null;
    return `The ${shape.id} shape runs past the ${FRETS}th fret: ${places(missing)} ${missing.length > 1 ? "aren't" : "isn't"} drawn.`;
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

  /** Tap tempo: the range in beats a minute, the longest gap in ms before the taps start again, and how many of the
   *  last taps count. */
  const TAP_TEMPO = { min: 40, max: 220, gap: 2000, taps: 4 };

  /** The tempo tapped by `times`, tap times in ms, oldest first: the average interval between the last 4 taps since
   *  the last gap of over 2 seconds, as a whole bpm within the range; null with fewer than 2 such taps. */
  function tapTempo(times) {
    let first = times.length - 1;
    while (first > 0 && times[first] - times[first - 1] <= TAP_TEMPO.gap) first--;
    const taps = times.slice(Math.max(first, times.length - TAP_TEMPO.taps));
    if (taps.length < 2) return null;
    const interval = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
    return Math.min(TAP_TEMPO.max, Math.max(TAP_TEMPO.min, Math.round(60000 / interval)));
  }

  /** Where a bar of a progression's `chords` is going: the chord `now`, the `next` different chord after it, counting
   *  the loop back to the top, and how many `bars` away it starts; `next` is null if every bar is the same chord. */
  function nowNext(chords, bar) {
    const now = chords[bar];
    for (let k = 1; k < chords.length; k++) {
      const c = chords[(bar + k) % chords.length];
      if (c.name !== now.name) return { now, next: c, bars: k };
    }
    return { now, next: null, bars: null };
  }

  /** The change cue of a progression's `chords`: for each bar, the root of the next bar's chord (`{ pitch, name, … }`,
   *  as the chord's tones give it) if that chord is a different one, counting the loop back to the top; else null. */
  function changeCues(chords) {
    return chords.map((c, i) => {
      const next = chords[(i + 1) % chords.length];
      return next.name === c.name ? null : next.tones[0];
    });
  }

  /** The scale shown over a bar of a progression's `chords` (as progressionChords gives them) in the key on `key`:
   *  the `main` scale (a SCALES id) on the key, unless `overrides` (chord's Nashville number, as "4⁷", → SCALES id)
   *  gives one for the bar's chord, which is then rooted on that chord's root, spelled as the key spells it.
   *  `{ id, root: { pitch, name }, notes, override }`, `notes` as `scale` gives them. */
  function barScale(key, chords, bar, main, overrides = {}) {
    const chord = chords[bar];
    const id = overrides[chord.nashville];
    if (!id) {
      const notes = scale(key, main);
      return { id: main, root: { pitch: notes[0].pitch, name: notes[0].name }, notes, override: false };
    }
    const { pitch, name } = chord.tones[0];
    return { id, root: { pitch, name }, notes: scale(pitch, id, name), override: true };
  }

  const FretworkTheory = {
    POSITIONS, PROGRESSIONS, SCALES, STRINGS, STRING_SETS, FRETS, KEY_SPELLING, INTERVALS, flavourOf, keyName, scale, triads, sevenths, progressionChords, pitchAt, noteName,
    stringName, caged, sharedNotes, cagedLink, cagedPast,
    intervals, intervalBetween, midiAt, lowestFret, intervalPlaces, nextStringOffset, intervalShape,
    commonTones, closeShapes, sharedPlaces, lowerShape, shapeMove, progressionShapes, TAP_TEMPO, tapTempo, nowNext, changeCues, barScale,
  };
  if (typeof module === "object" && module.exports) module.exports = FretworkTheory;
  else root.FretworkTheory = FretworkTheory;
})(typeof globalThis === "object" ? globalThis : this);
