// Fretwork: a tab per topic (Triads, Scales, Intervals, more to come), each with its controls above one shared neck, frets 0–12.
// theory.js does the music. This file speaks the host protocol of the apps spec (ui/initialize, then
// ui/notifications/initialized, following the host's theme and style variables) and draws the screen. It keeps no
// notes and asks for no brain branches: what you pick lives only while the app is open.

const T = FretworkTheory;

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

// ---- State. The key is a pitch class (0 = C), so it carries across tabs whichever way each tab spells it.

const TABS = [
  { id: "triads", name: "Triads", draw: triadsTab },
  { id: "scales", name: "Scales", draw: scalesTab },
  { id: "arpeggios", name: "Arpeggios", soon: "Seventh-chord arpeggios (maj7, m7, 7, m7♭5) for each chord in the key, on the same neck." },
  { id: "caged", name: "CAGED", soon: "The five CAGED chord shapes for the key, and how they link up the neck." },
  { id: "intervals", name: "Intervals", draw: intervalsTab },
  { id: "progressions", name: "Progressions", soon: "Common progressions (I–IV–V, ii–V–I, I–V–vi–IV) in the key, stepping through each chord on the neck." },
  { id: "finder", name: "Note finder", soon: "A quiz: a note name appears and you tap every place it lives on the neck, against the clock." },
];

const state = {
  tab: "triads",
  key: 0,
  mode: "major", // Triads: major or minor key
  degree: 0, // Triads: which chord of the key, 0 = I
  scale: "major", // Scales: a SCALES id
  labels: "notes", // "notes" or "intervals"
  stringSet: "all", // Triads: "all" or a STRING_SETS id
  scaleGhosts: false, // Triads: show the key's other notes faintly
  chordTones: true, // Scales: colour the 3rd and 5th
  start: null, // Intervals: the starting place { s, f }, or null for the key's lowest place on the low E string
  interval: "all", // Intervals: "all" or an INTERVALS id
  focus: null, // The place { s, f } on a tappable neck that takes the keyboard's focus, or null for the tab's own choice
};

// ---- Drawing helpers. Everything drawn comes from theory.js or the lists above, never from outside, so it is safe
// to build as markup.

const FILL = { R: "var(--root)", 3: "var(--third)", 5: "var(--fifth)", other: "var(--other)", blue: "var(--blue-note)" };
const INK = { R: "#fff", 3: "#2a1d00", 5: "#fff", other: "#fff", blue: "#fff" };
const LEGEND_TEXT = { R: "Root", 3: "Third", 5: "Fifth", blue: "Blue note", other: "Other scale notes" };

/** The colours in use: each a role, or [role, text] to name it otherwise. */
const legend = (roles) => `<div class="legend">${roles
  .map((r) => (Array.isArray(r) ? r : [r, LEGEND_TEXT[r]]))
  .map(([r, text]) => `<span><i class="dot" style="background:${FILL[r]}"></i>${text}</span>`).join("")}</div>`;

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

/** The note names / intervals switch; `locked`, if given, is shown pressed instead, and the switch can't be changed. */
const labelSwitch = (locked) => segmented("labels", locked ?? state.labels, [["notes", "Note names"], ["intervals", "Intervals"]], locked !== undefined);
const formula = (notes) => notes.map((n) => `<b style="color:${FILL[n.role]}">${n.name}</b> <small>(${n.interval})</small>`).join(" · ");

/** How a string is spoken: "A string", or "high e string" and "low E string" for the two Es. */
const stringName = (s) => (s === 0 ? "high e string" : s === T.STRINGS.length - 1 ? "low E string" : `${T.STRINGS[s].name} string`);

/** How a place is spoken: "A string, fret 3", or "low E string, open". */
const placeName = (s, f) => `${stringName(s)}, ${f === 0 ? "open" : `fret ${f}`}`;

/** The neck as SVG, high e at the top. `mark(string, fret)` gives a dot to draw there, or null: `{ role, label }`, and
 *  `faint`, `ghost`, `ring` (circled, as a starting note is) or `say` (what to add to the place's spoken name).
 *  `tap`, if a tab gives one, makes every place a button: `{ pick(string, fret), name(string, fret), home }`, where
 *  `name` is the note's name to speak, or null to leave it out, and `home` ({ s, f }) takes the focus until a place
 *  has had it. The neck is then one Tab stop, and the arrow keys move. */
function neck(mark, tap) {
  const nut = 72, length = 900, gap = 30, top = 22, r = 12;
  const wire = (n) => nut + length * 2 * (1 - 2 ** (-n / 12)); // real fret spacing, fret 12 at the far end
  const mid = (f) => (f === 0 ? nut - 24 : (wire(f - 1) + wire(f)) / 2);
  const y = (s) => top + s * gap;
  const lo = top - 13, hi = top + 5 * gap + 13, end = wire(T.FRETS);
  const inlay = (x, cy) => `<circle cx="${x}" cy="${cy}" r="4.5" fill="var(--inlay)"/>`;
  const role = tap
    ? `role="group" aria-label="Guitar neck, open strings to fret ${T.FRETS}. Arrow keys move between places; Enter or Space picks one."`
    : `role="img" aria-label="Guitar neck, open strings to fret ${T.FRETS}"`;
  let svg = `<svg viewBox="0 0 1000 ${hi + 40}" ${role}>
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
  for (let f = 0; f <= T.FRETS; f++) svg += `<text x="${mid(f)}" y="${hi + 22}" text-anchor="middle" font-size="12" fill="var(--muted-fg)">${f}</text>`;
  const marks = T.STRINGS.map((_, s) => Array.from({ length: T.FRETS + 1 }, (_, f) => mark(s, f)));
  for (let s = 0; s < T.STRINGS.length; s++) {
    for (let f = 0; f <= T.FRETS; f++) {
      const m = marks[s][f];
      if (!m) continue;
      if (m.ring) svg += `<circle class="ring" cx="${mid(f)}" cy="${y(s)}" r="${r + 4}" fill="none" stroke="var(--fg)" stroke-width="2.5"/>`;
      if (m.ghost) {
        svg += `<circle cx="${mid(f)}" cy="${y(s)}" r="${r - 3}" fill="var(--bg)" fill-opacity="0.85" stroke="var(--muted-fg)"/>
          <text x="${mid(f)}" y="${y(s) + 3.5}" text-anchor="middle" font-size="10" fill="var(--muted-fg)">${m.label}</text>`;
      } else {
        svg += `<g opacity="${m.faint ? 0.28 : 1}"><circle cx="${mid(f)}" cy="${y(s)}" r="${r}" fill="${FILL[m.role]}" stroke="rgb(0 0 0 / 0.35)"/>
          <text x="${mid(f)}" y="${y(s) + 4}" text-anchor="middle" font-size="${m.label.length > 2 ? 9.5 : 11}" font-weight="700" fill="${INK[m.role]}">${m.label}</text></g>`;
      }
    }
  }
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
      <div class="row"><span class="label">Mode</span>${segmented("mode", state.mode, [["major", "Major"], ["minor", "Minor"]])}</div>
    </div>
    <div class="chords">${chords
      .map((c) => `<button class="chord" data-act="degree" data-val="${c.degree}" ${pressed(c.degree === state.degree)}>
        <small>${c.roman}</small><b>${c.name}</b><small>${c.quality}</small></button>`)
      .join("")}</div>
    <div class="toolbar">
      <div class="formula">${chord.name} = ${formula(chord.tones)}</div>
      <div class="row">
        ${labelSwitch()}
        ${segmented("set", state.stringSet, [["all", "All strings"], ...T.STRING_SETS.map((x) => [x.id, x.id.replace("-", "–")])])}
        <button class="pill" data-act="scaleGhosts" ${pressed(state.scaleGhosts)}>Other scale notes</button>
      </div>
    </div>`;
  return { top, mark, below: progressions(chords) };
}

/** Common progressions in the key, as Nashville numbers over the chords they are here. A chord shows on the neck when tapped. */
function progressions(chords) {
  const key = `${T.keyName(state.key, state.mode)} ${state.mode}`;
  const cards = T.PROGRESSIONS[state.mode].map((p) => {
    const columns = p.bars ?? p.degrees.length;
    const steps = p.degrees.map((d) => {
      const c = chords[d];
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

function scalesTab() {
  const def = T.SCALES.find((s) => s.id === state.scale);
  const flavour = T.flavourOf(state.scale);
  const notes = T.scale(state.key, state.scale).map((n) => ({
    ...n,
    role: n.degree === 1 ? "R" : n.blue ? "blue" : state.chordTones && n.degree === 3 ? 3 : state.chordTones && n.degree === 5 ? 5 : "other",
  }));
  const mark = (s, f) => {
    const n = notes.find((x) => x.pitch === T.pitchAt(s, f));
    return n ? { role: n.role, label: state.labels === "notes" ? n.name : n.interval } : null;
  };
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
  $("tabs").innerHTML = TABS.map((t) =>
    `<button class="tab" role="tab" data-act="tab" data-val="${t.id}" aria-selected="${t.id === state.tab}"${t.soon ? ` aria-label="${t.name}, coming soon"` : ""}>${t.name}${t.soon ? '<span class="soon">soon</span>' : ""}</button>`,
  ).join("");
  $("tabs").setAttribute("role", "tablist");
  const views = TABS.map((t) => ({ id: t.id, ...(t.draw ? t.draw() : soonTab(t)) }));
  // A hidden layer still takes up room (style.css), so it holds the cell's height, but it can't be seen, clicked or focused.
  $("stack").innerHTML = views.map((v) => `<div class="layer" ${v.id === state.tab ? "" : "hidden inert"}>${v.top}</div>`).join("");
  const view = views.find((v) => v.id === state.tab);
  // The neck is redrawn, so a place that had the focus gives it to the same place on the new neck.
  const hadFocus = document.activeElement?.classList?.contains("place");
  pick = view.tap?.pick ?? null;
  $("neck").innerHTML = neck(view.mark, view.tap);
  if (hadFocus && state.focus) placeAt(state.focus)?.focus({ preventScroll: true });
  $("below").innerHTML = view.below ?? "";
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

// The arrow keys move between places on a tappable neck, without redrawing it; Enter and Space pick.
document.addEventListener("keydown", (event) => {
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
    case "tab": state.tab = value; break;
    case "key": state.key = Number(value); state.start = null; state.focus = null; break;
    case "mode": state.mode = value; break;
    case "degree": state.degree = Number(value); break;
    case "scale": state.scale = value; break;
    case "labels": state.labels = value; break;
    case "set": state.stringSet = value; break;
    case "scaleGhosts": state.scaleGhosts = !state.scaleGhosts; break;
    case "chordTones": state.chordTones = !state.chordTones; break;
    case "interval": state.interval = value; break;
    case "place": {
      pickPlace(...placeOf(el));
      return;
    }
    default: return;
  }
  render();
});

// ---- Start: draw at once, then greet the host. Opened on its own, outside the AIOE, it simply never hears back.

async function start() {
  render();
  try {
    const result = await request("ui/initialize", {
      protocolVersion: "2026-01-26",
      appInfo: { name: "fretwork", version: "0.3.0" },
      appCapabilities: {},
    });
    notify("ui/notifications/initialized", {});
    applyContext(result?.hostContext ?? {});
  } catch {
    // The host refused to start the app; the neck still works on its own.
  }
}

start();
