# Fretwork

An app for the [AIOE](https://github.com/Peatti/aioe) that teaches the guitar neck. Pick a key, or tap a note on the neck, and see it on all six strings, from the open strings to the 12th fret, in standard tuning with the high e string at the top.

- **Triads**: the seven chords of a major or minor key. Pick one and every root, third and fifth of it lights up on the neck. Show note names or intervals, narrow it to three neighbouring strings (1–3, 2–4, 3–5, 4–6) to practise one group at a time, or show the key's other notes faintly. Under the neck are common progressions for the key (the three-chord trick, the pop progression, 2–5–1, the 12-bar blues and more) as Nashville numbers with the chords they are in that key; tap a chord to show it on the neck.
- **Scales**: major, natural minor, the pentatonics, blues, harmonic and melodic minor, and the modes. Show note names or intervals, and colour the 3rd and 5th to see the chord inside the scale. The blues scale's ♭5 is marked as the blue note.
- **Intervals**: tap any place on the neck to start from that note (or pick it in the Key row, which starts from its lowest place on the low E string). Pick an interval, from the minor 2nd to the octave, and every place with its note lights up: solid where it is exactly that interval above the starting note, faint where it is the same note in another octave. Or pick All to label every place with its interval from the starting note. Under the neck, "The shape" shows how to reach each interval on the same string and on the next string up, one fret further from G to B, and says when a place is off the neck. The neck can be used by keyboard: it is one Tab stop, the arrow keys move between places and Enter picks one.
- **Coming later**: Arpeggios, CAGED, Progressions and Note finder, shown as tabs marked "soon".

The key carries across tabs, and the neck stays in the same place on every tab. Notes are spelled the way a musician would write them, so F♯ major has an E♯ and E♭ minor has a C♭.

It follows the AIOE's apps spec 0.7. It keeps nothing in your brain and asks for no branches or connectors: what you pick lasts while the app is open.

## Install

In the AIOE's shell, open **Apps**, give this repository's URL, `https://github.com/Peatti/aioe-fretwork`, check what it asks for (nothing: no branches, no connectors) and install. The AIOE clones it into `~/aioe/apps/fretwork/`; that clone is yours.

## What's here

| File | What it is |
|------|------------|
| `app.yaml` | The manifest. |
| `index.html`, `app.js`, `style.css` | The app. `app.js` speaks the host protocol and draws the tabs and the neck. It follows the AIOE's light or dark theme and colours. |
| `theory.js` | The music: scales, triads, intervals, the notes on each string and how to spell them. No protocol or screen, so it can be tested on its own. |
| `fonts/` | Figtree, the AIOE's font, shipped with the app since it can load nothing from elsewhere ([SIL Open Font License](fonts/OFL.txt)). |
| `test/` | Tests for `theory.js`, and of the page in the AIOE's fake host: `npm test`. The page test needs Node 24 and an AIOE checkout (`AIOE_HOME`, else `../AIOE`) with its packages and Chromium installed; without them it is skipped. |

## Checking it against the spec

From a clone of the AIOE repository, after `npm install`:

```
npm run app-check -- <path to this folder>
```

It passes every check but K7 and K8, which are `not exercised`: the app writes no notes and calls no connector.

## Licence

MIT. See [`LICENSE`](LICENSE).
