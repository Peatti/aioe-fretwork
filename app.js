// Fretwork: a tab per topic (Triads, Scales, Arpeggios, CAGED, Intervals, Progressions, Jam, more to come), each with its controls above one shared neck, frets 0–12.
// theory.js does the music. This file speaks the host protocol of the apps spec (ui/initialize, then
// ui/notifications/initialized, following the host's theme and style variables) and draws the screen. It keeps no
// notes and asks for no brain branches: what you pick lives only while the app is open.

const T = FretworkTheory;
const M = FretworkMetronome;

// ---- The host protocol: JSON-RPC 2.0 over postMessage with the parent frame.

let nextId = 1;
const pending = new Map();

function request(method, params) {
  const id = nextId++;
  window.parent.postMessage({ jsonrpc: "2.0", id, method, params }, "*");
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

function notify(method, params) {
  window.parent.postMessage({ jsonrpc: "2.0", method, params }, "*");
}

window.addEventListener("message", (event) => {
  if (event.source !== window.parent || event.source === window) return;
  const message = event.data;
  if (!message || message.jsonrpc !== "2.0") return;
  if (message.method === undefined && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message ?? "unknown error"));
    else resolve(message.result);
    return;
  }
  if (message.method === "ui/resource-teardown") {
    pause();
    jamStop();
  }
  if ((message.method === "ui/resource-teardown" || message.method === "ping") && message.id !== undefined) {
    window.parent.postMessage({ jsonrpc: "2.0", id: message.id, result: {} }, "*");
    return;
  }
  if (message.method === "ui/notifications/host-context-changed") applyContext(message.params ?? {});
});

function applyContext(context) {
  const variables = context.styles?.variables;
  if (variables && typeof variables === "object") {
    for (const [name, value] of Object.entries(variables)) {
      if (name.startsWith("--") && typeof value === "string") document.documentElement.style.setProperty(name, value);
    }
  }
  if (context.theme === "dark" || context.theme === "light") document.documentElement.style.colorScheme = context.theme;
}

/** The tempo's range in beats a minute. */
const TEMPO = { min: 40, max: 160 };

// ---- State. The key is a pitch class (0 = C), so it carries across tabs whichever way each tab spells it.

const TABS = [
  { id: "triads", name: "Triads", draw: triadsTab },
  { id: "scales", name: "Scales", draw: scalesTab },
  { id: "arpeggios", name: "Arpeggios", draw: arpeggiosTab },
  { id: "caged", name: "CAGED", draw: cagedTab },
  { id: "intervals", name: "Intervals", draw: intervalsTab },
  { id: "progressions", name: "Progressions", draw: progressionsTab },
  { id: "jam", name: "Jam", draw: jamTab },
  { id: "finder", name: "Note finder", soon: "A quiz: a note name appears and you tap every place it lives on the neck, against the clock. Play with the natural notes, or all 12." },
];

const state = {
  tab: "triads",
  key: 0,
  mode: "major", // Triads, Arpeggios, Progressions and Jam: major or minor key
  degree: 0, // Triads and Arpeggios: which chord of the key, 0 = I
  scale: "major", // Scales and Jam: a SCALES id, the main scale
  labels: "notes", // "notes" or "intervals"
  stringSet: "all", // Triads: "all" or a STRING_SETS id
  scaleGhosts: false, // Triads: show the key's other notes faintly
  chordTones: true, // Scales: colour the 3rd and 5th
  position: "all", // Arpeggios: "all" or a POSITIONS id; notes outside it go faint
  shape: "all", // CAGED: "all" or a shape's letter
  start: null, // Intervals: the starting place { s, f }, or null for the key's lowest place on the low E string
  interval: "all", // Intervals: "all" or an INTERVALS id
  focus: null, // The place { s, f } on a tappable neck that takes the keyboard's focus, or null for the tab's own choice
  progression: "three-chord", // Progressions: a PROGRESSIONS id for the mode (the first of the mode's if it isn't one)
  step: 0, // Progressions: which step of the progression, 0 = the first
  beat: 0, // Progressions: which beat of the step, 0 = the first
  playing: false, // Progressions: stepping on by itself, a chord every `beatsPerChord` beats
  tempo: 80, // Progressions: beats a minute, TEMPO.min to TEMPO.max
  beatsPerChord: 4, // Progressions: 2 or 4
  showNext: false, // Progressions: outline the next chord's notes
  shapeSet: "all", // Progressions: "all" for the whole neck, or a STRING_SETS id for one close shape per chord
  jamProgression: "three-chord", // Jam: a PROGRESSIONS id for the mode (the first of the mode's if it isn't one)
  jamTempo: 80, // Jam: beats a minute, T.TAP_TEMPO.min to T.TAP_TEMPO.max
  jamChordScales: {}, // Jam: each progression's scales per chord, by its id: { chord's Nashville number: SCALES id }
  jamChordScalesOpen: false, // Jam: the Scales per chord section is open
};

// ---- Drawing helpers. Everything drawn comes from theory.js or the lists above, never from outside, so it is safe
// to build as markup.

const FILL = { R: "var(--root)", 3: "var(--third)", 5: "var(--fifth)", 7: "var(--seventh)", other: "var(--other)", blue: "var(--blue-note)", extra: "var(--bg)" };
const INK = { R: "#fff", 3: "#2a1d00", 5: "#fff", 7: "#fff", other: "#fff", blue: "#fff", extra: "var(--fg)" };
const LEGEND_TEXT = { R: "Root", 3: "Third", 5: "Fifth", 7: "Seventh", blue: "Blue note", other: "Other scale notes" };

/** The colours in use: each a role, or [role, text] to name it otherwise. Then any `extra` items as markup. */
const legend = (roles, extra = "") => `<div class="legend">${roles
  .map((r) => (Array.isArray(r) ? r : [r, LEGEND_TEXT[r]]))
  .map(([r, text]) => `<span><i class="dot${r === "R" ? " square" : ""}" style="background:${FILL[r]}"></i>${text}</span>`).join("")}${extra}</div>`;

/** A note's mark at (cx, cy), `size` from its centre to its edge: the root a rounded square, so it can be told apart
 *  by its shape and not only its red, and every other note a circle. `attrs` are the mark's own attributes. */
function noteMark(role, cx, cy, size, attrs) {
  if (role !== "R") return `<circle cx="${cx}" cy="${cy}" r="${size}" ${attrs}/>`;
  const half = size - 1; // a square looks bigger than a circle of the same width
  return `<rect x="${(cx - half).toFixed(1)}" y="${cy - half}" width="${2 * half}" height="${2 * half}" rx="${(half * 0.42).toFixed(1)}" ${attrs}/>`;
}

function pressed(on) {
  return `aria-pressed="${on}"`;
}

function keyRow(flavour) {
  return `<div class="row"><span class="label">Key</span>${T.KEY_SPELLING[flavour]
    .map((name, pitch) => `<button class="pill" data-act="key" data-val="${pitch}" ${pressed(pitch === state.key)}>${name}</button>`)
    .join("")}</div>`;
}

function segmented(act, current, options, disabled = false) {
  return `<span class="seg">${options.map(([value, text]) => `<button data-act="${act}" data-val="${value}" ${pressed(value === current)}${disabled ? " disabled" : ""}>${text}</button>`).join("")}</span>`;
}

/** The string-set buttons, after a first one, `[value, text]`, for none. */
const stringSetSwitch = (act, current, first) =>
  segmented(act, current, [first, ...T.STRING_SETS.map((x) => [x.id, x.id.replace("-", "–")])]);

const modeRow = () => `<div class="row"><span class="label">Mode</span>${segmented("mode", state.mode, [["major", "Major"], ["minor", "Minor"]])}</div>`;

/** The key's chords as buttons, each with its roman numeral, name and `describe(chord)` under it. */
const chordButtons = (chords, describe) => `<div class="chords">${chords
  .map((c) => `<button class="chord" data-act="degree" data-val="${c.degree}" ${pressed(c.degree === state.degree)}>
    <small>${c.roman}</small><b>${c.name}</b><small>${describe(c)}</small></button>`)
  .join("")}</div>`;

/** The note names / intervals switch; `locked`, if given, is shown pressed instead, and the switch can't be changed. */
const labelSwitch = (locked) => segmented("labels", locked ?? state.labels, [["notes", "Note names"], ["intervals", "Intervals"]], locked !== undefined);
const formula = (notes) => notes.map((n) => `<b style="color:${FILL[n.role]}">${n.name}</b> <small>(${n.interval})</small>`).join(" · ");

/** How a string is spoken: "A string", or "high e string" and "low E string" for the two Es. */
const stringName = (s) => (s === 0 ? "high e string" : s === T.STRINGS.length - 1 ? "low E string" : `${T.STRINGS[s].name} string`);

/** How a place is spoken: "A string, fret 3", or "low E string, open". */
const placeName = (s, f) => `${stringName(s)}, ${f === 0 ? "open" : `fret ${f}`}`;

/** The neck as SVG, high e at the top. `mark(string, fret)` gives a dot to draw there, or null: `{ role, label }`, and
 *  `faint`, `ghost`, `outline` (a next chord's note), `ring` (circled, as a starting note is), `stays` (circled, as a
 *  note the next chord keeps is), `shared` (ringed with a dashed line, as a note two CAGED shapes share is), `cue`
 *  (a thick ring in the "next" colour, as Jam's next chord's root is) or `say` (what to add to the place's spoken name).
 *  A note off the scale shown has the role "extra": a plain dot, the label in the text colour.
 *  `tap`, if a tab gives one, makes every place a button: `{ pick(string, fret), name(string, fret), home }`, where
 *  `name` is the note's name to speak, or null to leave it out, and `home` ({ s, f }) takes the focus until a place
 *  has had it. The neck is then one Tab stop, and the arrow keys move.
 *  `overlay`, if a tab gives one, is called with the neck's geometry and gives `{ under, over, key }`: markup drawn under
 *  the dots, over them, and in the key row under the fret numbers (`keyY` is its middle). The key row is there on every
 *  tab, empty on most, so the neck is the same size on all of them. `neckClass` is a class for the SVG. */
function neck(mark, { tap, overlay, neckClass = "" } = {}) {
  const nut = 72, length = 900, gap = 30, top = 22, r = 12;
  const wire = (n) => nut + length * 2 * (1 - 2 ** (-n / 12)); // real fret spacing, fret 12 at the far end
  const mid = (f) => (f === 0 ? nut - 24 : (wire(f - 1) + wire(f)) / 2);
  const y = (s) => top + s * gap;
  const lo = top - 13, hi = top + 5 * gap + 13, end = wire(T.FRETS), keyY = hi + 48;
  const inlay = (x, cy) => `<circle cx="${x}" cy="${cy}" r="4.5" fill="var(--inlay)"/>`;
  const layers = overlay ? overlay({ mid, y, r, lo, hi, keyY }) : {};
  // An image can't hold buttons, so a neck with places or a key to press is a group.
  const role = tap
    ? `role="group" aria-label="Guitar neck, open strings to fret ${T.FRETS}. Arrow keys move between places; Enter or Space picks one."`
    : layers.key ? `role="group" aria-label="Guitar neck, open strings to fret ${T.FRETS}"`
    : `role="img" aria-label="Guitar neck, open strings to fret ${T.FRETS}"`;
  let svg = `<svg class="${neckClass}" viewBox="0 0 1000 ${keyY + 18}" ${role}>
    <defs><linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--wood-1)"/><stop offset="1" stop-color="var(--wood-2)"/></linearGradient></defs>
    <rect x="${nut}" y="${lo}" width="${end - nut}" height="${hi - lo}" rx="3" fill="url(#wood)"/>`;
  for (const f of [3, 5, 7, 9]) svg += inlay(mid(f), (y(0) + y(5)) / 2);
  svg += inlay(mid(12), (y(1) + y(2)) / 2) + inlay(mid(12), (y(3) + y(4)) / 2);
  for (let n = 1; n <= T.FRETS; n++) svg += `<line x1="${wire(n)}" y1="${lo}" x2="${wire(n)}" y2="${hi}" stroke="var(--fret)" stroke-width="2.5"/>`;
  svg += `<line x1="${nut}" y1="${lo}" x2="${nut}" y2="${hi}" stroke="var(--nut)" stroke-width="7"/>`;
  T.STRINGS.forEach((string, s) => {
    svg += `<line x1="${nut - 40}" y1="${y(s)}" x2="${end}" y2="${y(s)}" stroke="var(--string)" stroke-width="${0.9 + s * 0.35}"/>`;
    svg += `<text x="16" y="${y(s) + 4}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--muted-fg)">${string.name}</text>`;
  });
  for (let f = 0; f <= T.FRETS; f++) svg += `<text class="fret-num" x="${mid(f)}" y="${hi + 22}" text-anchor="middle" font-size="12" fill="var(--muted-fg)">${f}</text>`;
  svg += layers.under ?? "";
  const marks = T.STRINGS.map((_, s) => Array.from({ length: T.FRETS + 1 }, (_, f) => mark(s, f)));
  for (let s = 0; s < T.STRINGS.length; s++) {
    for (let f = 0; f <= T.FRETS; f++) {
      const m = marks[s][f];
      if (!m) continue;
      if (m.ring) svg += noteMark(m.role, mid(f), y(s), r + 4, `class="ring" fill="none" stroke="var(--fg)" stroke-width="2.5"`);
      if (m.outline) {
        svg += `<g class="next-note" data-place="${s},${f}">${noteMark(m.role, mid(f), y(s), r - 1, `fill="var(--bg)" fill-opacity="0.9" stroke="${FILL[m.role]}" stroke-width="3" stroke-dasharray="4 2.5"`)}
          <text x="${mid(f)}" y="${y(s) + 4}" text-anchor="middle" font-size="${m.label.length > 2 ? 9.5 : 11}" font-weight="700" fill="var(--fg)">${m.label}</text></g>`;
      } else if (m.ghost) {
        svg += `<circle cx="${mid(f)}" cy="${y(s)}" r="${r - 3}" fill="var(--bg)" fill-opacity="0.85" stroke="var(--muted-fg)"/>
          <text x="${mid(f)}" y="${y(s) + 3.5}" text-anchor="middle" font-size="10" fill="var(--muted-fg)">${m.label}</text>`;
      } else {
        const ring = m.stays ? noteMark(m.role, mid(f), y(s), r + 4, `fill="none" stroke="var(--nut)" stroke-width="2.5"`)
          : m.shared ? noteMark(m.role, mid(f), y(s), r + 4, `class="shared" fill="none" stroke="var(--nut)" stroke-width="2" stroke-dasharray="3.5 2.5"`) : "";
        // The cue ring sits outside the note, so it hides neither the root's square nor the label, and clears the next string's.
        const cue = m.cue ? noteMark(m.role, mid(f), y(s), r + 4, `class="cue-ring" fill="none" stroke="var(--next)" stroke-width="4"`) : "";
        svg += `<g class="note${m.stays ? " stays" : ""}${m.cue ? " cue" : ""}" data-role="${m.role}" data-place="${s},${f}" opacity="${m.faint ? 0.28 : 1}">${ring}${cue}${noteMark(m.role, mid(f), y(s), r, `fill="${FILL[m.role]}" stroke="rgb(0 0 0 / 0.35)"`)}
          <text x="${mid(f)}" y="${y(s) + 4}" text-anchor="middle" font-size="${m.label.length > 2 ? 9.5 : 11}" font-weight="700" fill="${INK[m.role]}">${m.label}</text></g>`;
      }
    }
  }
  svg += (layers.over ?? "") + (layers.key ?? "");
  if (tap) {
    const focus = state.focus ?? tap.home;
    // Each place's tap area fills the space between its frets and strings; the open strings' runs from the names to the nut.
    for (let s = 0; s < T.STRINGS.length; s++) {
      for (let f = 0; f <= T.FRETS; f++) {
        const left = f === 0 ? 30 : wire(f - 1), right = wire(f);
        const name = tap.name(s, f), m = marks[s][f];
        const spoken = [placeName(s, f), name, m?.say].filter(Boolean).join(", ");
        const focused = focus.s === s && focus.f === f;
        svg += `<rect class="place" data-act="place" data-val="${s},${f}" role="button" tabindex="${focused ? 0 : -1}" aria-label="${spoken}"
          x="${left}" y="${y(s) - gap / 2}" width="${right - left}" height="${gap}" rx="5"/>`;
      }
    }
  }
  return svg + "</svg>";
}

// ---- The tabs. Each gives the markup above the neck and what to mark on it.

function triadsTab() {
  const key = T.keyName(state.key, state.mode);
  const keyNotes = T.scale(state.key, state.mode);
  const chords = T.triads(state.key, state.mode);
  const chord = chords[state.degree];
  const set = T.STRING_SETS.find((x) => x.id === state.stringSet);
  const mark = (s, f) => {
    const pitch = T.pitchAt(s, f);
    const tone = chord.tones.find((t) => t.pitch === pitch);
    if (tone) return { role: tone.role, label: state.labels === "notes" ? tone.name : tone.interval, faint: set && !set.strings.includes(s) };
    if (state.scaleGhosts && keyNotes.some((n) => n.pitch === pitch)) return { ghost: true, label: T.noteName(pitch, keyNotes) };
    return null;
  };
  const top = `
    <div class="head"><div><h1>Triads in ${key} ${state.mode}</h1>
      <div class="sub">Every ${chord.name} triad tone from the open strings to the 12th fret</div></div>
      ${legend(["R", 3, 5])}</div>
    <div class="controls">
      ${keyRow(state.mode)}
      ${modeRow()}
    </div>
    ${chordButtons(chords, (c) => c.quality)}
    <div class="toolbar">
      <div class="formula">${chord.name} = ${formula(chord.tones)}</div>
      <div class="row">
        ${labelSwitch()}
        ${stringSetSwitch("set", state.stringSet, ["all", "All strings"])}
        <button class="pill" data-act="scaleGhosts" ${pressed(state.scaleGhosts)}>Other scale notes</button>
      </div>
    </div>`;
  return { top, mark, below: progressions() };
}

/** Common progressions in the key, as Nashville numbers over the chords they are here. A chord shows on the neck when tapped. */
function progressions() {
  const key = `${T.keyName(state.key, state.mode)} ${state.mode}`;
  const cards = T.PROGRESSIONS[state.mode].map((p) => {
    const columns = p.bars ?? p.degrees.length;
    const steps = T.progressionChords(state.key, state.mode, p).map((c) => {
      const d = c.degree;
      return `<button class="step" data-act="degree" data-val="${d}" ${pressed(d === state.degree)} title="Show ${c.name} on the neck">
        <span class="num">${c.nashville}</span><span class="name">${c.name}</span></button>`;
    });
    return `<article class="prog"><div class="prog-head"><b>${p.name}</b><span class="sub">${p.use}</span></div>
      <div class="steps" style="grid-template-columns: repeat(${columns}, minmax(0, 1fr))">${steps.join("")}</div></article>`;
  });
  return `<section class="progs" aria-label="Progressions">
    <div class="progs-head"><h2>Progressions in ${key}</h2>
      <div class="sub">Nashville numbers, with the chords they are in this key. Tap a chord to show it on the neck.</div></div>
    <div class="prog-grid">${cards.join("")}</div></section>`;
}

// ---- Progressions: step or play through the changes of one progression. A beat while playing redraws only what it
// changes (showProgress), so the focus stays on Pause and the neck keeps its scroll.

/** The progression with this id in the mode's list, or the list's first if it isn't one. */
function progressionFor(id) {
  const list = T.PROGRESSIONS[state.mode];
  return list.find((p) => p.id === id) ?? list[0];
}

const currentProgression = () => progressionFor(state.progression);

/** What the Progressions tab shows for the current step: its chords, the close shapes if a string set is picked, and
 *  what to mark on the neck. */
function progressionView() {
  const prog = currentProgression();
  const chords = T.progressionChords(state.key, state.mode, prog);
  const n = chords.length;
  const step = Math.min(state.step, n - 1), after = (step + 1) % n;
  const now = chords[step], next = chords[after];
  const shapes = state.shapeSet === "all" ? null : T.progressionShapes(chords, state.shapeSet);
  const label = (t) => (state.labels === "notes" ? t.name : t.interval);
  // What stays for the next chord: in a close shape, a finger that doesn't move; on the whole neck, a shared note.
  const stays = shapes ? T.sharedPlaces(shapes[step], shapes[after]) : T.commonTones(now, next);
  const mark = (s, f) => {
    let here, there;
    if (shapes) {
      const at = (shape) => shape.find((p) => p.string === s && p.fret === f);
      here = at(shapes[step]);
      there = state.showNext ? at(shapes[after]) : undefined;
    } else {
      const pitch = T.pitchAt(s, f);
      here = now.tones.find((t) => t.pitch === pitch);
      there = state.showNext ? next.tones.find((t) => t.pitch === pitch) : undefined;
    }
    if (here) return { role: here.role, label: label(here), stays: Boolean(there) };
    if (there) return { outline: true, role: there.role, label: label(there) };
    return null;
  };
  return { prog, chords, n, step, now, next, shapes, stays, mark };
}

const beatText = () => `Beat <b>${state.beat + 1}</b> of ${state.beatsPerChord}`;

const listed = (words) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0]);

/** The line under the steps: the chord now, its notes, and what stays for the next one. */
function nowLine(v) {
  const stays = v.stays.map((t) => t.name);
  const shape = v.shapes ? ` <span class="sub">Frets ${v.shapes[v.step].map((p) => `${T.STRINGS[p.string].name} ${p.fret}`).join(" · ")}</span>` : "";
  return `<div>${v.now.name} = ${formula(v.now.tones)}${shape}</div>
    <div class="sub">Next: <b>${v.next.name}</b>. ${stays.length ? `${listed(stays)} ${stays.length > 1 ? "stay" : "stays"}.` : (v.shapes ? "No finger stays put." : "No notes stay.")}</div>`;
}

function progressionsTab() {
  const v = progressionView();
  const key = `${T.keyName(state.key, state.mode)} ${state.mode}`;
  const legendRoles = legend(["R", 3, 5], state.showNext
    ? '<span><i class="dot ring-next"></i>Next chord</span><span><i class="dot ring-stays" style="background:var(--other)"></i>Stays</span>'
    : "");
  const top = `
    <div class="head"><div><h1>${v.prog.name} in ${key}</h1>
      <div class="sub">${v.prog.use}. Step or play through the changes.</div></div>
      ${legendRoles}</div>
    <div class="controls">
      ${keyRow(state.mode)}
      <div class="row"><span class="label">Mode</span>${segmented("mode", state.mode, [["major", "Major"], ["minor", "Minor"]])}
        <label class="picker"><span class="label">Progression</span><select data-act="progression">${T.PROGRESSIONS[state.mode]
          .map((p) => `<option value="${p.id}"${p === v.prog ? " selected" : ""}>${p.name}: ${p.use}</option>`)
          .join("")}</select></label></div>
    </div>
    <div class="toolbar">
      <div class="row transport">
        <button class="pill" data-act="prev"><span aria-hidden="true">◀ </span>Previous</button>
        <button class="pill play" data-act="play">${state.playing ? '<span aria-hidden="true">❚❚ </span>Pause' : '<span aria-hidden="true">▶ </span>Play'}</button>
        <button class="pill" data-act="next">Next<span aria-hidden="true"> ▶</span></button>
        <label class="tempo">Tempo <input type="range" data-act="tempo" min="${TEMPO.min}" max="${TEMPO.max}" step="1" value="${state.tempo}"
          aria-valuetext="${state.tempo} beats a minute"> <output id="prog-tempo">${state.tempo}</output> bpm</label>
        <span class="grp" role="group" aria-label="Beats per chord"><span class="group-label">Beats per chord</span>${segmented("beats", String(state.beatsPerChord), [["2", "2"], ["4", "4"]])}</span>
        <span class="beat" id="prog-beat">${beatText()}</span>
      </div>
      <div class="row">
        ${labelSwitch()}
        <button class="pill" data-act="showNext" ${pressed(state.showNext)}>Show next chord</button>
        <span role="group" aria-label="Close shapes">${stringSetSwitch("shapeSet", state.shapeSet, ["all", "Whole neck"])}</span>
      </div>
    </div>`;
  const steps = v.chords.map((c, i) => `<button class="step" data-act="step" data-val="${i}" ${i === v.step ? 'aria-current="step"' : ""}
      aria-label="Step ${i + 1} of ${v.n}: ${c.nashville}, ${c.name}"><span class="num">${c.nashville}</span><span class="name">${c.name}</span></button>`);
  const below = `<section class="progs play-steps" aria-label="The changes">
    <div class="steps" style="grid-template-columns: repeat(${v.prog.bars ?? v.n}, minmax(0, 1fr))">${steps.join("")}</div>
    <div class="formula" id="prog-now">${nowLine(v)}</div></section>`;
  return { top, mark: v.mark, below, neckClass: FADE_IN };
}

/** After a beat: the beat count, and when the chord changed, the neck, the current step and the line under it. */
function showProgress(changed) {
  if ($("prog-beat")) $("prog-beat").innerHTML = beatText();
  if (!changed || state.tab !== "progressions") return;
  const v = progressionView();
  const box = $("neck"), scroll = box.scrollLeft;
  box.innerHTML = neck(v.mark, { neckClass: FADE_IN });
  box.scrollLeft = scroll;
  document.querySelectorAll('#below [data-act="step"]').forEach((b) => {
    if (Number(b.dataset.val) === v.step) b.setAttribute("aria-current", "step");
    else b.removeAttribute("aria-current");
  });
  $("prog-now").innerHTML = nowLine(v);
}

/** The neck's class that fades each new chord in (style.css), unless the user asked for less motion. */
const FADE_IN = "changes";

let timer = null;

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(onBeat, 60000 / state.tempo);
}

function onBeat() {
  let changed = false;
  if (++state.beat >= state.beatsPerChord) {
    state.beat = 0;
    state.step = (state.step + 1) % currentProgression().degrees.length;
    changed = true;
  }
  showProgress(changed);
  schedule();
}

function play() {
  state.playing = true;
  schedule();
}

function pause() {
  state.playing = false;
  clearTimeout(timer);
  timer = null;
}

/** For a new progression: stopped, at its first beat. */
function restart() {
  pause();
  state.step = 0;
  state.beat = 0;
}

/** Go to a step by hand: from its first beat, and tell a screen reader the chord. */
function goTo(step) {
  const n = currentProgression().degrees.length;
  state.step = ((step % n) + n) % n;
  state.beat = 0;
  if (state.playing) schedule();
  const v = progressionView();
  // A changed text is heard, so the same chord again gets a no-break space on the end, or loses it.
  const said = `${v.now.name}, step ${v.step + 1} of ${v.n}`;
  $("announce").textContent = $("announce").textContent === said ? `${said}\u00a0` : said;
}

/** A scale's notes on `pitch`, each with its role (the root, the blue note, with `chordTones` the 3rd and 5th, or
 *  another note), and what to mark for them on the neck. */
function scaleView(pitch, id, chordTones, rootName) {
  const notes = T.scale(pitch, id, rootName).map((n) => ({
    ...n,
    role: n.degree === 1 ? "R" : n.blue ? "blue" : chordTones && n.degree === 3 ? 3 : chordTones && n.degree === 5 ? 5 : "other",
  }));
  const mark = (s, f) => {
    const n = notes.find((x) => x.pitch === T.pitchAt(s, f));
    return n ? { role: n.role, label: state.labels === "notes" ? n.name : n.interval } : null;
  };
  return { notes, mark };
}

function scalesTab() {
  const def = T.SCALES.find((s) => s.id === state.scale);
  const flavour = T.flavourOf(state.scale);
  const { notes, mark } = scaleView(state.key, state.scale, state.chordTones);
  const roles = ["R", ...(state.chordTones ? [3, 5] : []), ...(def.blue !== undefined ? ["blue"] : []), "other"];
  const groups = [...new Set(T.SCALES.map((s) => s.group))];
  const top = `
    <div class="head"><div><h1>${T.keyName(state.key, flavour)} ${def.name.toLowerCase()} scale</h1>
      <div class="sub">Every note of the scale from the open strings to the 12th fret</div></div>
      ${legend(roles)}</div>
    <div class="controls">
      ${keyRow(flavour)}
      <div class="row"><span class="label">Scale</span>${groups
        .map((g) => `<span class="grp"><span class="group-label">${g}</span>${T.SCALES.filter((s) => s.group === g)
          .map((s) => `<button class="pill" data-act="scale" data-val="${s.id}" ${pressed(s.id === state.scale)}>${s.name}</button>`)
          .join("")}</span>`)
        .join("")}</div>
    </div>
    <div class="toolbar">
      <div class="formula">${formula(notes)}</div>
      <div class="row">
        ${labelSwitch()}
        <button class="pill" data-act="chordTones" ${pressed(state.chordTones)}>Show 3rd and 5th</button>
      </div>
    </div>`;
  return { top, mark };
}

// ---- Jam: set up a progression to solo over, with the main scale on the neck, and play it: a count-in, then the form
// looping with a metronome click, until stopped. Any chord of the progression can have a scale of its own, rooted on
// the chord's root; the neck shows the bar's scale (bar 1's when stopped or counting in). Under it, the bar grid, the
// beat dots and the Now / Next line follow the metronome's beats (showJamPosition) without a redraw. In the bar before a
// change the next chord's roots are ringed on the neck, which alone is drawn again for that, or for a change of scale.

/** The bars to a line in Jam's bar grid, whatever the form. */
const BARS_A_LINE = 4;

function jamTab() {
  const prog = jamProgression();
  const def = T.SCALES.find((s) => s.id === state.scale);
  const key = T.keyName(state.key, state.mode);
  const cue = jamCue();
  const shown = jamBarScale();
  jamNeckDrawn = jamNeckState(shown, cue);
  const mark = jamMark(shown, cue);
  const groups = [...new Set(T.SCALES.map((s) => s.group))];
  const chords = T.progressionChords(state.key, state.mode, prog);
  const own = jamChordScales();
  const blue = [state.scale, ...Object.values(own)].some((id) => T.SCALES.find((s) => s.id === id).blue !== undefined);
  /** The scale options, grouped, `current` selected. */
  const scaleOptions = (current) => groups
    .map((g) => `<optgroup label="${g}">${T.SCALES.filter((s) => s.group === g)
      .map((s) => `<option value="${s.id}"${s.id === current ? " selected" : ""}>${s.name}</option>`)
      .join("")}</optgroup>`)
    .join("");
  // Each different chord once, in the order the form first plays it.
  const uniqueChords = chords.filter((c, i) => chords.findIndex((x) => x.nashville === c.nashville) === i);
  const perChord = uniqueChords.map((c) => `<label class="picker"><span class="label">${c.nashville} <span class="chord-name">${c.name}</span></span>
    <select data-act="jamChordScale" data-val="${c.nashville}" aria-label="Scale over ${c.nashville}, ${c.name}"><option value=""${own[c.nashville] ? "" : " selected"}>Main scale</option>${scaleOptions(own[c.nashville])}</select></label>`)
    .join("");
  const top = `
    <div class="head"><div><h1>Jam in ${key} ${state.mode}</h1>
      <div class="sub">${prog.name}, over the ${T.keyName(state.key, T.flavourOf(state.scale))} ${def.name.toLowerCase()} scale${Object.keys(own).length ? ", with scales of their own over some chords" : ""}</div></div>
      ${legend(["R", ...(blue ? ["blue"] : []), ["other", "Scale notes"]], '<span><i class="dot ring-cue"></i>Next chord\'s root</span>')}</div>
    <div class="controls">
      ${keyRow(state.mode)}
      <div class="row"><span class="label">Mode</span>${segmented("mode", state.mode, [["major", "Major"], ["minor", "Minor"]])}
        <label class="picker"><span class="label">Progression</span><select data-act="jamProgression">${T.PROGRESSIONS[state.mode]
          .map((p) => `<option value="${p.id}"${p === prog ? " selected" : ""}>${p.name}</option>`)
          .join("")}</select></label></div>
      <div class="row"><span class="label" id="jam-scale">Scale</span><span class="picker first"><select data-act="jamScale" aria-labelledby="jam-scale">${scaleOptions(state.scale)}</select></span>
        <details class="per-chord"${state.jamChordScalesOpen ? " open" : ""}><summary>Scales per chord${Object.keys(own).length ? ` <span class="count">(${Object.keys(own).length} set)</span>` : ""}</summary>
          <div class="per-chord-list">${perChord}</div></details></div>
    </div>
    <div class="toolbar">
      <div class="row"><button class="pill play" data-act="jamPlay">${jam.playing()
        ? '<span aria-hidden="true">■ </span>Stop' : '<span aria-hidden="true">▶ </span>Play'}</button>${jamTempoControls()}${labelSwitch()}</div>
    </div>`;
  const bar = (c, i) => `<li class="bar${i === 0 ? " start" : ""}" aria-label="Bar ${i + 1} of ${chords.length}${i === 0 ? ", the start" : ""}: ${c.nashville}, ${c.name}">
    <span class="num">${c.nashville}</span><span class="name">${c.name}</span></li>`;
  const lines = [];
  for (let i = 0; i < chords.length; i += BARS_A_LINE) {
    lines.push(`<ol class="bar-line" start="${i + 1}" style="grid-template-columns: repeat(${BARS_A_LINE}, minmax(0, 1fr))">${chords.slice(i, i + BARS_A_LINE).map((c, j) => bar(c, i + j)).join("")}</ol>`);
  }
  const dots = Array.from({ length: M.BEATS }, (_, i) => `<i class="beat-dot${i === 0 ? " accent" : ""}"></i>`).join("");
  const below = `<section class="progs bars" aria-label="The bars">
    <div class="jam-status"><span class="beats" id="jam-beats" role="img"><span class="count-in" id="jam-count-in">Count-in</span>${dots}</span></div>
    ${lines.join("")}
    <div class="now-next" id="jam-now"></div></section>`;
  return { top, mark, below };
}

/** What Jam's neck was last drawn with (jamNeckState), so it is drawn again only when that changes. */
let jamNeckDrawn = null;

/** What Jam's neck shows, as a string: the scale, its root and the change cue's pitch. */
const jamNeckState = (shown, cue) => `${shown.id} ${shown.root.pitch} ${cue?.pitch ?? "-"}`;

/** The scales per chord of Jam's progression: { chord's Nashville number: SCALES id }. */
const jamChordScales = () => state.jamChordScales[jamProgression().id] ?? {};

/** The scale Jam's neck shows now (as T.barScale gives it): the playing bar's, or bar 1's when stopped or counting in. */
function jamBarScale() {
  const pos = jam.position();
  const chords = T.progressionChords(state.key, state.mode, jamProgression());
  const bar = pos && !pos.countIn ? pos.bar : 0;
  return T.barScale(state.key, chords, bar, state.scale, jamChordScales());
}

/** Sets (or, with "", clears) the scale over one chord of Jam's progression. */
function setJamChordScale(nashville, id) {
  const progId = jamProgression().id;
  const own = { ...jamChordScales() };
  if (id) own[nashville] = id;
  else delete own[nashville];
  state.jamChordScales = { ...state.jamChordScales, [progId]: own };
}

/** Jam's change cue now: the next chord's root (a chord tone, `{ pitch, name }`) while playing in the bar before a
 *  change, else null, as during the count-in or when stopped. */
function jamCue() {
  const pos = jam.position();
  if (!pos || pos.countIn) return null;
  return T.changeCues(T.progressionChords(state.key, state.mode, jamProgression()))[pos.bar] ?? null;
}

/** What Jam's neck marks: the `shown` scale (as jamBarScale gives it), and with a `cue` every place holding its pitch
 *  ringed, as an extra note, labelled from the scale's root, if the scale doesn't hold it. */
function jamMark(shown, cue) {
  const { mark } = scaleView(shown.root.pitch, shown.id, false, shown.root.name);
  if (!cue) return mark;
  const extra = { role: "extra", label: state.labels === "notes" ? cue.name : T.intervalBetween(shown.root.pitch, cue.pitch).short };
  return (s, f) => {
    const m = mark(s, f);
    return T.pitchAt(s, f) === cue.pitch ? { ...(m ?? extra), cue: true } : m;
  };
}

// ---- Jam's playback: the metronome (metronome.js) on the Web Audio clock, its clicks synthesised on that clock.

/** The Web Audio context, made by the first Play press, as browsers' autoplay rules require. */
let audio = null;

const pageClock = () => performance.now() / 1000;

/** The clock this play runs on, in seconds: the audio clock, or the page's if there is no Web Audio or it is refused.
 *  A page test can put a clock of its own, { now() }, in window.__fretworkJamClock before pressing Play, to drive it
 *  fast, silently. */
let jamClock = pageClock;

/** Where this play's clicks go: a gain into the speakers, cut off on Stop so no click already scheduled sounds. */
let out = null;

const jamProgression = () => progressionFor(state.jamProgression);

const jam = M.createMetronome({
  now: () => jamClock(),
  tempo: () => state.jamTempo,
  bars: () => jamProgression().degrees.length,
  onClick: click,
  onBeat: showJamPosition,
});

/** A metronome click at `time` on the audio clock: a short blip, beat 1 higher and louder. */
function click(time, accent) {
  if (!out) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = accent ? 1760 : 1100;
  gain.gain.setValueAtTime(accent ? 0.6 : 0.3, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
  osc.connect(gain).connect(out);
  osc.start(time);
  osc.stop(time + 0.06);
}

/** Plays Jam from the count-in, on the audio clock, started (or made) here in the Play press. */
function jamPlay() {
  const test = window.__fretworkJamClock;
  jamClock = test ? () => test.now() : pageClock;
  if (!test) {
    try {
      audio ??= new AudioContext();
    } catch {
      audio = null; // No Web Audio: it plays on the page's clock, silently.
    }
  }
  if (audio && !test) {
    out = audio.createGain();
    out.connect(audio.destination);
    jamClock = () => audio.currentTime;
    audio.resume().catch(() => {
      // Refused: the audio clock wouldn't move, so it plays again from the count-in on the page's clock, silently.
      out = null;
      jamClock = pageClock;
      if (jam.playing()) jam.start();
    });
  }
  jam.start();
}

/** Stops Jam's playback and goes back to bar 1, silencing any click already scheduled and resting the audio. */
function jamStop() {
  jam.stop();
  out?.disconnect();
  out = null;
  if (audio?.state === "running") audio.suspend().catch(() => {});
}

/** Play or Stop, from the button or Space. */
function toggleJam() {
  if (jam.playing()) jamStop();
  else jamPlay();
  render();
}

/** "1 bar", "3 bars". */
const barsAway = (n) => `${n} bar${n === 1 ? "" : "s"}`;

/** Shows where the metronome is under Jam's neck: the current bar lit (none during the count-in, or when stopped), the
 *  current beat's dot, "Count-in" while counting in, and the Now / Next line (bar 1's when stopped); and on the neck the
 *  change cue, drawn again when it changes. */
function showJamPosition() {
  if (state.tab !== "jam" || !$("jam-beats")) return;
  const cue = jamCue();
  const shown = jamBarScale();
  if (jamNeckState(shown, cue) !== jamNeckDrawn) {
    jamNeckDrawn = jamNeckState(shown, cue);
    const box = $("neck"), scroll = box.scrollLeft;
    box.innerHTML = neck(jamMark(shown, cue));
    box.scrollLeft = scroll;
  }
  const pos = jam.position();
  const counting = pos?.countIn ?? false;
  const bar = pos && !counting ? pos.bar : null;
  document.querySelectorAll("#below .bar").forEach((el, i) => {
    el.classList.toggle("now", i === bar);
    if (i === bar) el.setAttribute("aria-current", "true");
    else el.removeAttribute("aria-current");
  });
  const beat = pos?.beat ?? null;
  $("jam-count-in").hidden = !counting;
  document.querySelectorAll("#jam-beats .beat-dot").forEach((el, i) => el.classList.toggle("on", i === beat));
  $("jam-beats").setAttribute("aria-label", pos === null ? "Stopped" : `${counting ? "Count-in, " : ""}${beat === null ? "starting" : `beat ${beat + 1} of ${M.BEATS}`}`);
  const chords = T.progressionChords(state.key, state.mode, jamProgression());
  const { now, next, bars } = counting ? { now: null, next: chords[0], bars: 1 } : T.nowNext(chords, bar ?? 0);
  $("jam-now").innerHTML = [now ? `Now <b>${now.name}</b>` : "Count-in", next ? `Next <b>${next.name}</b> in ${barsAway(bars)}` : ""]
    .filter(Boolean).join(" · ");
}

/** Jam's tempo: a number box, a slider and a Tap button, kept in step by setJamTempo. */
function jamTempoControls() {
  const { min, max } = T.TAP_TEMPO;
  return `<span class="tempo jam-tempo" role="group" aria-labelledby="jam-tempo"><span id="jam-tempo">Tempo</span>
    <input type="number" class="tempo-box" data-act="jamTempo" min="${min}" max="${max}" step="1" value="${state.jamTempo}" aria-label="Tempo in beats a minute">
    <input type="range" data-act="jamTempoSlider" min="${min}" max="${max}" step="1" value="${state.jamTempo}" aria-label="Tempo" aria-valuetext="${state.jamTempo} beats a minute">
    bpm <button class="pill" data-act="jamTap">Tap</button></span>`;
}

/** Sets Jam's tempo and moves its box and slider to it, without a redraw, so the control in use keeps the focus. */
function setJamTempo(bpm) {
  state.jamTempo = bpm;
  const box = document.querySelector('[data-act="jamTempo"]');
  const slider = document.querySelector('[data-act="jamTempoSlider"]');
  if (box) box.value = String(bpm);
  if (slider) {
    slider.value = String(bpm);
    slider.setAttribute("aria-valuetext", `${bpm} beats a minute`);
  }
}

/** Commits what is typed in Jam's tempo box: a number is rounded and clamped to the range, anything else reverts. */
function commitJamTempo(box) {
  const typed = box.value.trim() === "" ? NaN : Number(box.value);
  setJamTempo(Number.isFinite(typed) ? Math.min(T.TAP_TEMPO.max, Math.max(T.TAP_TEMPO.min, Math.round(typed))) : state.jamTempo);
}

/** The times of the last taps on Jam's Tap button, the newest last; tapTempo finds any gap among them. */
let taps = [];

function tapJamTempo() {
  taps = [...taps, Date.now()].slice(-T.TAP_TEMPO.taps);
  const bpm = T.tapTempo(taps);
  if (bpm !== null) setJamTempo(bpm);
}

function arpeggiosTab() {
  const key = T.keyName(state.key, state.mode);
  const chords = T.sevenths(state.key, state.mode);
  const chord = chords[state.degree];
  const pos = T.POSITIONS.find((p) => p.id === state.position);
  const mark = (s, f) => {
    const tone = chord.tones.find((t) => t.pitch === T.pitchAt(s, f));
    return tone ? { role: tone.role, label: state.labels === "notes" ? tone.name : tone.interval, faint: pos && (f < pos.from || f > pos.to) } : null;
  };
  const where = !pos ? "from the open strings to the 12th fret" : `on the whole neck, with frets ${pos.from}–${pos.to} picked out`;
  const top = `
    <div class="head"><div><h1>Arpeggios in ${key} ${state.mode}</h1>
      <div class="sub">Every ${chord.name} arpeggio tone ${where}</div></div>
      ${legend(["R", 3, 5, 7])}</div>
    <div class="controls">
      ${keyRow(state.mode)}
      ${modeRow()}
    </div>
    ${chordButtons(chords, (c) => c.label)}
    <div class="toolbar">
      <div class="formula">${chord.name} = ${formula(chord.tones)}</div>
      <div class="row">
        ${labelSwitch()}
        ${segmented("position", state.position, [["all", "Whole neck"], ...T.POSITIONS.map((p) => [p.id, p.id.replace("-", "–")])])}
      </div>
    </div>`;
  return { top, mark, below: triadPlusOne(chord) };
}

/** Under the arpeggio: the triad it grows from and the note on top, with a way to open that triad on the Triads tab. */
function triadPlusOne(chord) {
  const seventh = chord.tones.find((t) => t.role === "7");
  return `<section class="plus" aria-label="Triad plus one">
    <h2>Triad plus one</h2>
    <div class="plus-line"><span>${chord.name} is ${/^[AEF]/.test(chord.triad.name) ? "an" : "a"} <b>${chord.triad.name}</b> triad with
      ${formula([seventh])} on top.</span>
      <button class="pill" data-act="openTriad" data-val="${chord.degree}">Show ${chord.triad.name} on Triads</button></div></section>`;
}

/** Each CAGED shape has its own colour (style.css), and its outline is dashed its own way too, so neighbours can be
 *  told apart without colour. */
const SHAPE_DASH = { C: "", A: "9 5", G: "2 5", E: "14 5 2 5", D: "5 5" };

/** A path `R` out from the polygon `points` (clockwise on screen), with rounded corners: each edge moved out, joined by
 *  an arc where the polygon turns outward and where the moved edges meet where it turns inward. Points that repeat are
 *  dropped, so a single row of notes gives a rounded bar, and a single note a circle. */
function roundedOutline(points, R) {
  const pts = points.filter((p, i) => {
    const q = points[(i + points.length - 1) % points.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5;
  });
  const n = pts.length;
  const v = (x) => x.toFixed(1);
  if (n < 2) {
    const [x, y] = points[0];
    return `M${v(x - R)},${v(y)}a${R},${R} 0 1 1 ${2 * R},0a${R},${R} 0 1 1 ${-2 * R},0Z`;
  }
  const dir = (a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    return [dx / l, dy / l];
  };
  let d = "";
  const to = (x, y) => `${d ? "L" : "M"}${v(x)},${v(y)}`;
  for (let i = 0; i < n; i++) {
    const p = pts[i], da = dir(pts[(i + n - 1) % n], p), db = dir(p, pts[(i + 1) % n]);
    const na = [da[1], -da[0]], nb = [db[1], -db[0]]; // outward, for a clockwise polygon with y down
    const cross = da[0] * db[1] - da[1] * db[0], dot = da[0] * db[0] + da[1] * db[1];
    const meet = 1 + na[0] * nb[0] + na[1] * nb[1];
    if (cross < -1e-6 && meet > 0.2) {
      const k = R / meet;
      d += to(p[0] + k * (na[0] + nb[0]), p[1] + k * (na[1] + nb[1]));
    } else if (cross > 1e-6 || dot < 0) {
      d += to(p[0] + R * na[0], p[1] + R * na[1]) + `A${R},${R} 0 0 1 ${v(p[0] + R * nb[0])},${v(p[1] + R * nb[1])}`;
    } else {
      d += to(p[0] + R * na[0], p[1] + R * na[1]);
    }
  }
  return d + "Z";
}

/** One side of an outline, top to bottom: `side` is 1 for the right, -1 for the left. Each point where the side dips
 *  in is dropped, so the side runs straight past it and the outline is the plainest shape round the notes, as the
 *  CAGED shapes are usually drawn. Neighbouring shapes overlap, so one may take in a note of the next. */
function straighten(points, side) {
  const at = (a, b, py) => (a.y === b.y ? a.x : a.x + ((b.x - a.x) * (py - a.y)) / (b.y - a.y));
  const chain = [...points];
  for (let i = 1; i < chain.length - 1; ) {
    if (side * (chain[i].x - at(chain[i - 1], chain[i + 1], chain[i].y)) < 0.5) {
      chain.splice(i, 1);
      i = Math.max(1, i - 1);
    } else i++;
  }
  return chain;
}

/** The outline around a shape's notes that fit on the neck, in the shape's colour: it runs round the outermost note on
 *  each string it plays, with straight sides and rounded corners, and stays clear of every note in it. */
function outline(shape, { mid, y, r }) {
  const pad = r + 5;
  const rows = [];
  for (let s = 0; s < T.STRINGS.length; s++) {
    const xs = shape.notes.filter((n) => n.string === s && n.fret <= T.FRETS).map((n) => mid(n.fret));
    if (xs.length) rows.push({ y: y(s), left: Math.min(...xs), right: Math.max(...xs) });
  }
  if (!rows.length) return "";
  const right = straighten(rows.map((w) => ({ y: w.y, x: w.right })), 1);
  const left = straighten(rows.map((w) => ({ y: w.y, x: w.left })), -1);
  const points = [[left[0].x, left[0].y], ...right.map((p) => [p.x, p.y]), ...left.slice(1).reverse().map((p) => [p.x, p.y])];
  const colour = `var(--shape-${shape.id})`;
  return `<path class="shape-outline" data-shape="${shape.id}" d="${roundedOutline(points, pad)}"
    fill="${colour}" fill-opacity="0.13" stroke="${colour}" stroke-width="2.5" stroke-linejoin="round" stroke-dasharray="${SHAPE_DASH[shape.id]}"/>`;
}

/** The key under the fret numbers: a dot in each shape's colour, with its letter, under the fret the shape starts on.
 *  Each is a button that picks its shape. No two shapes start on the same fret: their roots are 2 or more frets apart. */
function shapeKey(shapes, picked, { mid, keyY }) {
  return shapes.map((shape) => {
    const colour = `var(--shape-${shape.id})`;
    return `<g class="shape-key" data-act="shape" data-val="${shape.id}" role="button" tabindex="0" aria-pressed="${shape === picked}"
      aria-label="The ${shape.id} shape, from fret ${shape.start}" opacity="${!picked || shape === picked ? 1 : 0.4}">
      <circle cx="${mid(shape.start)}" cy="${keyY}" r="11" fill="${colour}" stroke="rgb(0 0 0 / 0.3)"/>
      <text x="${mid(shape.start)}" y="${keyY + 4}" text-anchor="middle" font-size="12" font-weight="800" fill="var(--wood-2)">${shape.id}</text></g>`;
  }).join("");
}

function cagedTab() {
  const { chord, shapes } = T.caged(state.key);
  const index = shapes.findIndex((s) => s.id === state.shape);
  const picked = shapes[index];
  const label = (n) => (state.labels === "notes" ? n.name : n.interval);
  const mark = (s, f) => {
    const own = shown.flatMap((shape) => shape.notes).find((n) => n.string === s && n.fret === f);
    if (own) return { role: own.role, label: label(own), shared: shared.has(`${s},${f}`) };
    const tone = chord.tones.find((t) => t.pitch === T.pitchAt(s, f));
    return tone ? { role: tone.role, label: label(tone), faint: true } : null;
  };
  const shown = picked ? [picked] : shapes;
  // The notes neighbouring shapes share, where one links to the next: with one shape, those it shares either side.
  const pairs = picked ? [[shapes[index - 1], picked], [picked, shapes[index + 1]]] : shapes.slice(0, -1).map((shape, i) => [shape, shapes[i + 1]]);
  const shared = new Set(pairs.filter(([a, b]) => a && b).flatMap(([a, b]) => T.sharedNotes(a, b)).map((n) => `${n.string},${n.fret}`));
  const overlay = (geometry) => ({ under: shown.map((shape) => outline(shape, geometry)).join(""), key: shapeKey(shapes, picked, geometry) });
  const prev = picked ? shapes[index - 1] : shapes.at(-1);
  const next = picked ? shapes[index + 1] : shapes[0];
  const step = (shape, name, face) => `<button class="pill" data-act="shape" ${shape ? `data-val="${shape.id}" aria-label="${name}: the ${shape.id} shape"` : "disabled"}>${face}</button>`;
  const top = `
    <div class="head"><div><h1>CAGED shapes of ${chord.name} major</h1>
      <div class="sub">${picked ? `The ${picked.id} shape, from fret ${picked.start}, with the chord's other notes faint` : "The five movable shapes of the chord, and how they link up the neck"}</div></div>
      ${legend(["R", 3, 5])}</div>
    <div class="controls">
      ${keyRow("major")}
    </div>
    <div class="chords shapes">${shapes
      .map((s) => `<button class="chord" data-act="shape" data-val="${s.id}" ${pressed(s === picked)}>
        <small>from fret ${s.start}</small><b>${s.id} shape</b><small>${s.missing.length ? "runs past 12" : "&nbsp;"}</small></button>`)
      .join("")}<button class="chord" data-act="shape" data-val="all" ${pressed(!picked)}><small>${chord.name} major</small><b>All five</b><small>&nbsp;</small></button></div>
    <div class="toolbar">
      <div class="formula">${chord.name} = ${formula(chord.tones)}</div>
      <div class="row">
        ${labelSwitch()}
        <span class="row" role="group" aria-label="Walk the shapes up the neck">${step(prev, "Previous", "← Previous")}${step(next, "Next", "Next →")}</span>
      </div>
    </div>`;
  return { top, mark, overlay, below: cagedNotes(shapes, picked, shown) };
}

/** Under the neck: what the picked shape shares with the next (or every link, for all five), and any notes past fret 12. */
function cagedNotes(shapes, picked, shown) {
  const lines = picked ? [T.cagedLink(shapes, shapes.indexOf(picked))] : shapes.slice(0, -1).map((_, i) => T.cagedLink(shapes, i));
  const off = shown.map(T.cagedPast).filter(Boolean);
  return `<section class="links" aria-label="How the shapes link up" aria-live="polite">${[...lines.map((l) => `<p>${l}</p>`), ...off.map((l) => `<p class="past">${l}</p>`)].join("")}</section>`;
}

/** The colour of an interval: root, 3rds and the perfect 5th as elsewhere, the rest grey. */
const intervalRole = (id) => (id === "R" || id === "8" ? "R" : id === "b3" || id === "3" ? 3 : id === "5" ? 5 : "other");

/** An interval's name after "a" or "an": "a perfect 5th", "an octave". */
const withArticle = (name) => (/^[aeiou]/.test(name) ? "an " : "a ") + name;

/** The starting place: the one tapped, or the key's lowest place on the low E string. */
function startPlace() {
  if (state.start && T.pitchAt(state.start.s, state.start.f) === state.key) return state.start;
  const low = T.STRINGS.length - 1;
  return { s: low, f: T.lowestFret(low, state.key) };
}

function intervalsTab() {
  const start = startPlace();
  const root = T.keyName(state.key, "major");
  const all = T.intervals(state.key);
  const picked = all.find((i) => i.id === state.interval);
  const named = (pitch) => (pitch === state.key ? { ...T.intervalBetween(pitch, pitch), note: root } : all.find((i) => i.pitch === pitch));
  const isStart = (s, f) => s === start.s && f === start.f;
  const startMark = { role: "R", label: state.labels === "notes" && picked ? root : "R", ring: true, say: "starting note" };
  let mark;
  if (picked) {
    const places = T.intervalPlaces(start.s, start.f, picked.id);
    mark = (s, f) => {
      if (isStart(s, f)) return startMark;
      const p = places.find((x) => x.string === s && x.fret === f);
      if (!p) return null;
      return {
        role: intervalRole(picked.id), label: state.labels === "notes" ? picked.note : picked.short, faint: !p.exact,
        say: p.exact ? `${picked.name} above` : "same note, another octave",
      };
    };
  } else {
    mark = (s, f) => {
      if (isStart(s, f)) return startMark;
      const i = named(T.pitchAt(s, f));
      return { role: intervalRole(i.id), label: i.short, say: i.name };
    };
  }
  const tap = {
    pick: (s, f) => { state.key = T.pitchAt(s, f); state.start = { s, f }; },
    name: (s, f) => named(T.pitchAt(s, f)).note,
    home: start,
  };
  const roles = [["R", "Root"], [3, "3rds"], [5, "Perfect 5th"], ["other", "Other intervals"]];
  const top = `
    <div class="head"><div><h1>${picked ? `${picked.name[0].toUpperCase()}${picked.name.slice(1)} from ${root}` : `Intervals from ${root}`}</h1>
      <div class="sub">From the ${root} on the ${placeName(start.s, start.f)}. Tap any place on the neck to start from it.</div></div>
      ${legend(picked ? roles.filter(([r]) => r === "R" || r === intervalRole(picked.id)) : roles)}</div>
    <div class="controls">
      ${keyRow("major")}
    </div>
    <div class="intervals" role="group" aria-label="Interval">
      <button class="chord" data-act="interval" data-val="all" ${pressed(!picked)}><b>All</b><small>every one</small></button>
      ${all.map((i) => `<button class="chord" data-act="interval" data-val="${i.id}" ${pressed(i === picked)} aria-label="${i.short}, ${i.name}" title="${i.name}">
        <b>${i.short}</b><small>${i.name}</small></button>`).join("")}
    </div>
    <div class="toolbar">
      <div class="formula">${picked
        ? `<b style="color:${FILL.R}">${root}</b> to <b style="color:${FILL[intervalRole(picked.id)]}">${picked.note}</b> = ${picked.name} <small>(${picked.short})</small>. Solid: exactly ${withArticle(picked.name)} above. Faint: ${picked.note} in another octave.`
        : `Every place labelled with its interval from <b style="color:${FILL.R}">${root}</b>`}</div>
      <div class="row">${labelSwitch(picked ? undefined : "intervals")}</div>
    </div>`;
  return { top, mark, tap, below: intervalShapes(start, root, picked ? [picked] : all) };
}

/** "The shape": how to reach each interval from the starting place on the same string and on the next string up. */
function intervalShapes(start, root, list) {
  const frets = (n) => `${n} fret${n === 1 ? "" : "s"}`;
  const place = (p) => (p.fret === 0 ? "the open string" : `fret ${p.fret}`);
  const gToB = "G to B is a major 3rd, not a 4th, so one fret more than on the other strings";
  const one = list.length === 1;
  const thirdApart = T.intervalShape(start.s, start.f, list[0].id).next?.third;
  const rows = list.map((i) => {
    const { same, next } = T.intervalShape(start.s, start.f, i.id);
    const sameText = same.onNeck
      ? `${frets(i.semis)} up the same string, to ${place(same)}.`
      : `${frets(i.semis)} up the same string, but fret ${same.fret} is off the neck.`;
    let nextText;
    if (!next) nextText = "There is no higher string than the high e.";
    else {
      const move = next.offset === 0 ? "at the same fret" : `${frets(Math.abs(next.offset))} ${next.offset > 0 ? "higher" : "lower"}`;
      const why = one && next.third ? ` (${gToB})` : "";
      nextText = next.onNeck
        ? `One string up, on the ${stringName(next.string)}: ${move}, at ${place(next)}${why}.`
        : `One string up, on the ${stringName(next.string)}: ${move}${why}, but fret ${next.fret} is off the neck.`;
    }
    return `<tr><th scope="row"><b>${i.short}</b> <span class="sub">${i.name}</span> <span class="note">${i.note}</span></th><td>${sameText}</td><td>${nextText}</td></tr>`;
  });
  return `<section class="shape" aria-label="The shape">
    <div class="progs-head"><h2>The shape</h2>
      <div class="sub">How to reach ${one ? withArticle(list[0].name) : "each interval"} from the ${root} on the ${placeName(start.s, start.f)}.</div></div>
    <table><thead><tr><th scope="col">Interval</th><th scope="col">Same string</th><th scope="col">Next string up</th></tr></thead>
      <tbody>${rows.join("")}</tbody></table>
    ${!one && thirdApart ? `<p class="sub">From the G string to the B string: ${gToB}.</p>` : ""}</section>`;
}

function soonTab(tab) {
  return {
    top: `<div class="placeholder"><h1>${tab.name}</h1><div>${tab.soon}</div><div class="sub" style="margin-top:10px">Coming in a later version.</div></div>`,
    mark: () => null,
  };
}

// ---- The screen.

const $ = (id) => document.getElementById(id);

function render() {
  // Everything is rebuilt, so the control that had the focus is found again by what it does.
  const active = document.activeElement;
  const keep = active?.dataset?.act ? { act: active.dataset.act, val: active.dataset.val } : null;
  $("tabs").innerHTML = TABS.map((t) =>
    `<button class="tab" role="tab" data-act="tab" data-val="${t.id}" aria-selected="${t.id === state.tab}"${t.soon ? ` aria-label="${t.name}, coming soon"` : ""}>${t.name}${t.soon ? '<span class="soon">soon</span>' : ""}</button>`,
  ).join("");
  $("tabs").setAttribute("role", "tablist");
  const views = TABS.map((t) => ({ id: t.id, ...(t.draw ? t.draw() : soonTab(t)) }));
  // A hidden layer still takes up room (style.css), so it holds the cell's height, but it can't be seen, clicked or focused.
  $("stack").innerHTML = views.map((v) => `<div class="layer" ${v.id === state.tab ? "" : "hidden inert"}>${v.top}</div>`).join("");
  const view = views.find((v) => v.id === state.tab);
  pick = view.tap?.pick ?? null;
  $("neck").innerHTML = neck(view.mark, view);
  $("below").innerHTML = view.below ?? "";
  showJamPosition();
  if (keep && !active.isConnected) {
    const selector = `[data-act="${keep.act}"]${keep.val === undefined ? "" : `[data-val="${CSS.escape(keep.val)}"]`}`;
    [...document.querySelectorAll(selector)].find((el) => !el.closest("[hidden]"))?.focus({ preventScroll: true });
  }
}

/** What a tap on the neck does on the tab shown, or null if it does nothing there. */
let pick = null;

/** A place's "string,fret" from its data-val, as numbers. */
const placeOf = (el) => el.dataset.val.split(",").map(Number);

const placeAt = ({ s, f }) => document.querySelector(`#neck .place[data-val="${s},${f}"]`);

/** Picks a place on the neck, as a tap or Enter does. */
function pickPlace(s, f) {
  if (!pick) return;
  state.focus = { s, f };
  pick(s, f);
  render();
}

// Space plays and stops Jam while it shows, wherever the focus is but the tempo box. It is taken before anything else
// sees it, and its keyup too, so a focused button isn't also clicked and a select doesn't open.
const jamSpace = (event) => event.key === " " && state.tab === "jam" && event.target.dataset?.act !== "jamTempo";
document.addEventListener("keydown", (event) => {
  if (!jamSpace(event)) return;
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) toggleJam();
}, true);
document.addEventListener("keyup", (event) => {
  if (jamSpace(event)) event.preventDefault();
}, true);

// The arrow keys move between places on a tappable neck, without redrawing it; Enter and Space pick.
document.addEventListener("keydown", (event) => {
  const dot = event.target.closest?.(".shape-key");
  if (dot && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    state.shape = dot.dataset.val;
    render();
    return;
  }
  const el = event.target.closest?.(".place");
  if (!el) return;
  const [s, f] = placeOf(el);
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    pickPlace(s, f);
    return;
  }
  const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Home: [0, -T.FRETS], End: [0, T.FRETS] }[event.key];
  if (!move) return;
  event.preventDefault();
  const to = { s: Math.min(T.STRINGS.length - 1, Math.max(0, s + move[0])), f: Math.min(T.FRETS, Math.max(0, f + move[1])) };
  el.setAttribute("tabindex", "-1");
  state.focus = to;
  const next = placeAt(to);
  next.setAttribute("tabindex", "0");
  next.focus();
});

document.addEventListener("click", (event) => {
  const el = event.target.closest("[data-act]");
  if (!el) return;
  const value = el.dataset.val;
  switch (el.dataset.act) {
    case "tab": if (value !== state.tab) { pause(); jamStop(); } state.tab = value; break;
    case "key": pause(); state.key = Number(value); state.start = null; state.focus = null; break;
    case "mode": if (value !== state.mode) restart(); state.mode = value; jam.reform(); break;
    case "prev": goTo(state.step - 1); break;
    case "next": goTo(state.step + 1); break;
    case "step": goTo(Number(value)); break;
    case "play": if (state.playing) pause(); else play(); break;
    case "beats": state.beatsPerChord = Number(value); state.beat = Math.min(state.beat, state.beatsPerChord - 1); break;
    case "showNext": state.showNext = !state.showNext; break;
    case "shapeSet": state.shapeSet = value; break;
    case "degree": state.degree = Number(value); break;
    case "scale": state.scale = value; break;
    case "labels": state.labels = value; break;
    case "set": state.stringSet = value; break;
    case "scaleGhosts": state.scaleGhosts = !state.scaleGhosts; break;
    case "chordTones": state.chordTones = !state.chordTones; break;
    case "position": state.position = value; break;
    case "openTriad": state.degree = Number(value); state.tab = "triads"; break;
    case "shape": state.shape = value; break;
    case "interval": state.interval = value; break;
    case "jamTap": tapJamTempo(); return;
    case "jamPlay": toggleJam(); return;
    case "place": {
      pickPlace(...placeOf(el));
      return;
    }
    default: return;
  }
  render();
});

document.addEventListener("change", (event) => {
  const value = event.target.value;
  switch (event.target.dataset?.act) {
    case "progression": restart(); state.progression = value; break;
    case "jamProgression": state.jamProgression = value; jam.reform(); break;
    case "jamScale": state.scale = value; break;
    case "jamChordScale": setJamChordScale(event.target.dataset.val, value); break;
    case "jamTempo": commitJamTempo(event.target); return;
    default: return;
  }
  render();
});

// The Scales per chord section stays open or shut through a redraw. (A toggle event doesn't bubble.)
document.addEventListener("toggle", (event) => {
  if (event.target.classList?.contains("per-chord")) state.jamChordScalesOpen = event.target.open;
}, true);

// A typed tempo is committed on leaving the box too, so a value the browser counts as no change (a non-number) reverts.
document.addEventListener("focusout", (event) => {
  if (event.target.dataset?.act === "jamTempo") commitJamTempo(event.target);
});

// The tempo changes as the slider moves, without a redraw, so the slider keeps the focus and the pointer.
document.addEventListener("input", (event) => {
  const el = event.target;
  if (el.dataset?.act === "jamTempoSlider") {
    setJamTempo(Number(el.value));
    return;
  }
  if (el.dataset?.act !== "tempo") return;
  state.tempo = Math.min(TEMPO.max, Math.max(TEMPO.min, Number(el.value)));
  el.setAttribute("aria-valuetext", `${state.tempo} beats a minute`);
  $("prog-tempo").textContent = state.tempo;
  if (state.playing) schedule();
});

// Playing stops when the app is hidden or closed.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state.playing) {
    pause();
    render();
  }
  if (document.hidden && jam.playing()) {
    jamStop();
    render();
  }
});
window.addEventListener("pagehide", () => {
  pause();
  jamStop();
});

// ---- Start: draw at once, then greet the host. Opened on its own, outside the AIOE, it simply never hears back.

async function start() {
  render();
  try {
    const result = await request("ui/initialize", {
      protocolVersion: "2026-01-26",
      appInfo: { name: "fretwork", version: "0.7.0" },
      appCapabilities: {},
    });
    notify("ui/notifications/initialized", {});
    applyContext(result?.hostContext ?? {});
  } catch {
    // The host refused to start the app; the neck still works on its own.
  }
}

start();
