// Fretwork: a tab per topic (Triads, Scales, Arpeggios, more to come), each with its controls above one shared neck, frets 0–12.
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
  { id: "arpeggios", name: "Arpeggios", draw: arpeggiosTab },
  { id: "caged", name: "CAGED", soon: "The five CAGED chord shapes for the key, and how they link up the neck." },
  { id: "intervals", name: "Intervals", soon: "Pick a note and see every interval from it: where the 3rd, 5th or octave sits on each string." },
  { id: "progressions", name: "Progressions", soon: "Common progressions (I–IV–V, ii–V–I, I–V–vi–IV) in the key, stepping through each chord on the neck." },
  { id: "finder", name: "Note finder", soon: "A quiz: a note name appears and you tap every place it lives on the neck, against the clock." },
];

const state = {
  tab: "triads",
  key: 0,
  mode: "major", // Triads and Arpeggios: major or minor key
  degree: 0, // Triads and Arpeggios: which chord of the key, 0 = I
  scale: "major", // Scales: a SCALES id
  labels: "notes", // "notes" or "intervals"
  stringSet: "all", // Triads: "all" or a STRING_SETS id
  scaleGhosts: false, // Triads: show the key's other notes faintly
  chordTones: true, // Scales: colour the 3rd and 5th
  position: "all", // Arpeggios: a POSITIONS id; notes outside it go faint
};

// ---- Drawing helpers. Everything drawn comes from theory.js or the lists above, never from outside, so it is safe
// to build as markup.

const FILL = { R: "var(--root)", 3: "var(--third)", 5: "var(--fifth)", 7: "var(--seventh)", other: "var(--other)", blue: "var(--blue-note)" };
const INK = { R: "#fff", 3: "#2a1d00", 5: "#fff", 7: "#fff", other: "#fff", blue: "#fff" };
const LEGEND_TEXT = { R: "Root", 3: "Third", 5: "Fifth", 7: "Seventh", blue: "Blue note", other: "Other scale notes" };

const legend = (roles) => `<div class="legend">${roles.map((r) => `<span><i class="dot" style="background:${FILL[r]}"></i>${LEGEND_TEXT[r]}</span>`).join("")}</div>`;

function pressed(on) {
  return `aria-pressed="${on}"`;
}

function keyRow(flavour) {
  return `<div class="row"><span class="label">Key</span>${T.KEY_SPELLING[flavour]
    .map((name, pitch) => `<button class="pill" data-act="key" data-val="${pitch}" ${pressed(pitch === state.key)}>${name}</button>`)
    .join("")}</div>`;
}

function segmented(act, current, options) {
  return `<span class="seg">${options.map(([value, text]) => `<button data-act="${act}" data-val="${value}" ${pressed(value === current)}>${text}</button>`).join("")}</span>`;
}

const labelSwitch = () => segmented("labels", state.labels, [["notes", "Note names"], ["intervals", "Intervals"]]);
const formula = (notes) => notes.map((n) => `<b style="color:${FILL[n.role]}">${n.name}</b> <small>(${n.interval})</small>`).join(" · ");

/** The neck as SVG, high e at the top. `mark(string, fret)` gives a dot to draw there, or null. */
function neck(mark) {
  const nut = 72, length = 900, gap = 30, top = 22, r = 12;
  const wire = (n) => nut + length * 2 * (1 - 2 ** (-n / 12)); // real fret spacing, fret 12 at the far end
  const mid = (f) => (f === 0 ? nut - 24 : (wire(f - 1) + wire(f)) / 2);
  const y = (s) => top + s * gap;
  const lo = top - 13, hi = top + 5 * gap + 13, end = wire(T.FRETS);
  const inlay = (x, cy) => `<circle cx="${x}" cy="${cy}" r="4.5" fill="var(--inlay)"/>`;
  let svg = `<svg viewBox="0 0 1000 ${hi + 40}" role="img" aria-label="Guitar neck, open strings to fret ${T.FRETS}">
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
  for (let s = 0; s < T.STRINGS.length; s++) {
    for (let f = 0; f <= T.FRETS; f++) {
      const m = mark(s, f);
      if (!m) continue;
      if (m.ghost) {
        svg += `<circle cx="${mid(f)}" cy="${y(s)}" r="${r - 3}" fill="var(--bg)" fill-opacity="0.85" stroke="var(--muted-fg)"/>
          <text x="${mid(f)}" y="${y(s) + 3.5}" text-anchor="middle" font-size="10" fill="var(--muted-fg)">${m.label}</text>`;
      } else {
        svg += `<g opacity="${m.faint ? 0.28 : 1}"><circle cx="${mid(f)}" cy="${y(s)}" r="${r}" fill="${FILL[m.role]}" stroke="rgb(0 0 0 / 0.35)"/>
          <text x="${mid(f)}" y="${y(s) + 4}" text-anchor="middle" font-size="${m.label.length > 2 ? 9.5 : 11}" font-weight="700" fill="${INK[m.role]}">${m.label}</text></g>`;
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

function arpeggiosTab() {
  const key = T.keyName(state.key, state.mode);
  const chords = T.sevenths(state.key, state.mode);
  const chord = chords[state.degree];
  const pos = T.POSITIONS.find((p) => p.id === state.position);
  const mark = (s, f) => {
    const tone = chord.tones.find((t) => t.pitch === T.pitchAt(s, f));
    return tone ? { role: tone.role, label: state.labels === "notes" ? tone.name : tone.interval, faint: f < pos.from || f > pos.to } : null;
  };
  const where = pos.id === "all" ? "from the open strings to the 12th fret" : `on the whole neck, with frets ${pos.from}–${pos.to} picked out`;
  const top = `
    <div class="head"><div><h1>Arpeggios in ${key} ${state.mode}</h1>
      <div class="sub">Every ${chord.name} arpeggio tone ${where}</div></div>
      ${legend(["R", 3, 5, 7])}</div>
    <div class="controls">
      ${keyRow(state.mode)}
      <div class="row"><span class="label">Mode</span>${segmented("mode", state.mode, [["major", "Major"], ["minor", "Minor"]])}</div>
    </div>
    <div class="chords">${chords
      .map((c) => `<button class="chord" data-act="degree" data-val="${c.degree}" ${pressed(c.degree === state.degree)}>
        <small>${c.roman}</small><b>${c.name}</b><small>${c.label}</small></button>`)
      .join("")}</div>
    <div class="toolbar">
      <div class="formula">${chord.name} = ${formula(chord.tones)}</div>
      <div class="row">
        ${labelSwitch()}
        ${segmented("position", state.position, T.POSITIONS.map((p) => [p.id, p.id === "all" ? p.name : p.id.replace("-", "–")]))}
      </div>
    </div>`;
  return { top, mark, below: triadPlusOne(chord) };
}

/** Under the arpeggio: the triad it grows from and the note on top, with a way to open that triad on the Triads tab. */
function triadPlusOne(chord) {
  const seventh = chord.tones[3];
  return `<section class="plus" aria-label="Triad plus one">
    <h2>Triad plus one</h2>
    <div class="plus-line"><span>${chord.name} is ${/^[AEF]/.test(chord.triad.name) ? "an" : "a"} <b>${chord.triad.name}</b> triad with
      <b style="color:${FILL[7]}">${seventh.name}</b> <small>(${seventh.interval})</small> on top.</span>
      <button class="pill" data-act="openTriad" data-val="${chord.degree}">Show ${chord.triad.name} on Triads</button></div></section>`;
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
  $("neck").innerHTML = neck(view.mark);
  $("below").innerHTML = view.below ?? "";
}

document.addEventListener("click", (event) => {
  const el = event.target.closest("[data-act]");
  if (!el) return;
  const value = el.dataset.val;
  switch (el.dataset.act) {
    case "tab": state.tab = value; break;
    case "key": state.key = Number(value); break;
    case "mode": state.mode = value; break;
    case "degree": state.degree = Number(value); break;
    case "scale": state.scale = value; break;
    case "labels": state.labels = value; break;
    case "set": state.stringSet = value; break;
    case "scaleGhosts": state.scaleGhosts = !state.scaleGhosts; break;
    case "chordTones": state.chordTones = !state.chordTones; break;
    case "position": state.position = value; break;
    case "openTriad": state.degree = Number(value); state.tab = "triads"; break;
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
