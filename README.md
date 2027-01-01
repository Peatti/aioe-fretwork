# Fretwork

An app for the [AIOE](https://github.com/Peatti/aioe) that teaches the guitar neck. Pick a key, or tap a note on the neck, and see it on all six strings, from the open strings to the 12th fret, in standard tuning with the high e string at the top.

- **Triads**: the seven chords of a major or minor key. Pick one and every root, third and fifth of it lights up on the neck. Show note names or intervals, narrow it to three neighbouring strings (1–3, 2–4, 3–5, 4–6) to practise one group at a time, or show the key's other notes faintly. Under the neck are common progressions for the key (the three-chord trick, the pop progression, 2–5–1, the slow- and quick-change 12-bar blues and more) as Nashville numbers with the chords they are in that key; tap a chord to show it on the neck.
- **Scales**: major, natural minor, the pentatonics, blues, harmonic and melodic minor, and the modes. Show note names or intervals, and colour the 3rd and 5th to see the chord inside the scale. The blues scale's ♭5 is marked as the blue note.
- **Arpeggios**: the seventh chord on each degree of a major or minor key (in C: Cmaj7, Dm7, Em7, Fmaj7, G7, Am7, Bm7♭5). Pick one and every root, 3rd, 5th and 7th of it lights up on the neck, the 7th in green, with its formula (G7 = G · B · D · F). Show note names or intervals, and pick a position (frets 0–4, 3–7, 5–9 or 8–12) to fade the notes outside it; every position holds all four notes of every chord. Under the neck, "Triad plus one" says which triad the arpeggio grows from and which note is added, with a button that opens that triad on the Triads tab. The chord, key and mode are shared with Triads.
- **CAGED**: the five movable shapes of the key's major chord (C, A, G, E and D), in the order they come up the neck, each with the fret it starts on. Each shape has its own colour, and its outline is dashed its own way too. Pick one and its notes are solid inside its outline, with the chord's other notes faint; pick **All five** to see every shape outlined, so the overlaps show. Under the fret numbers, a key has a dot for each shape, in its colour and with its letter, under the fret the shape starts on; tap a dot to pick that shape. The notes neighbouring shapes share, where one links to the next, have a dashed ring. **Previous** and **Next** walk up the neck a shape at a time, and the line under the neck names the notes each shape shares with the next. Where a shape runs past the 12th fret, the notes that fit are drawn and the line says which are missing.
- **Intervals**: tap any place on the neck to start from that note (or pick it in the Key row, which starts from its lowest place on the low E string). Pick an interval, from the minor 2nd to the octave, and every place with its note lights up: solid where it is exactly that interval above the starting note, faint where it is the same note in another octave. Or pick All to label every place with its interval from the starting note. Under the neck, "The shape" shows how to reach each interval on the same string and on the next string up, one fret further from G to B, and says when a place is off the neck. The neck can be used by keyboard: it is one Tab stop, the arrow keys move between places and Enter picks one.
- **Progressions**: practise the changes of one progression from the same list. Pick it in a major or minor key and step through it with Previous and Next (going round at the ends), tap a step to go to it, or press Play: a chord every 2 or 4 beats at 40 to 160 beats a minute, with the beat counted on screen and no sound. The list includes the slow-change and quick-change 12-bar blues in major keys, with their chords named as dominant 7ths (A7, D7 and E7 in A, numbered 1⁷, 4⁷ and 5⁷; you still see and play the triad on the neck), and the minor 12-bar blues with its minor chords. The steps sit under the neck as Nashville numbers over chord names, four bars to a line for the 12-bar blues forms. The current chord shows solid on the neck; **Show next chord** outlines the next one's notes and rings any note that stays. Pick a string set (1–3, 2–4, 3–5, 4–6) to see one close shape per chord instead of the whole neck: a root, 3rd and 5th within 4 frets, the first chord at its lowest and each next one the shape that moves least from the one before.
- **Jam**: set up a progression to solo over. Pick the key (shared with the other tabs) and major or minor, which picks the list of progressions offered (the same list as Progressions), then the main scale, rooted on the key. The scale is shared with the Scales tab: pick it on either and both change. The neck shows the scale the way the Scales tab does, with the root as the rounded red square. Under the neck, the bar grid shows the whole form, four bars to a line (three lines for the 12-bar blues forms), each bar with its Nashville number over the chord name, 7ths for the major blues forms; bar 1 is marked as the start. Set the tempo, 40 to 220 beats a minute (80 to start), by typing it, with the slider or by tapping the **Tap** button in time: the last four taps count, and a pause of over 2 seconds starts the count again. Press **Play** (or Space, unless you are typing in the tempo box) for a one-bar count-in of four clicks, then the form from bar 1, looping until you press **Stop** (or Space again), which goes back to bar 1; there is no pause, and leaving the tab stops it too. A metronome clicks every beat in 4/4, beat 1 higher and louder. Under the neck the current bar is lit ("Count-in" shows while counting in), four dots count the beats, beat 1 the larger, and a line says the chord now and the next different one, with how many bars away it is, counting the loop back to the top: "Now A7 · Next D7 in 1 bar". The tempo, progression and key can change while it plays: a new tempo from the next beat, and a form shorter than the bar playing goes on from the top. The neck keeps showing the main scale. While it plays, in the whole bar before each real change of chord, every place from the open strings to fret 12 holding the next chord's root gets a thick cyan ring ("Next chord's root" in the legend), counting the loop: in the last bar it rings bar 1's chord's root, if that is a different chord. A root the scale doesn't hold is drawn as an extra note, with the ring. There's no cue when the next bar is the same chord, nor during the count-in or when stopped. In the slow-change 12-bar blues in A, bars 4 (→D), 6 (→A), 8 (→E), 9 (→D), 10 (→A) and 12 (→A) cue. The ring sits outside the note, so it hides neither the root's red square nor the label, and its thickness sets it apart without its colour.
- **Coming later**: Note finder, shown as a tab marked "soon".

The root is a rounded square on every tab, and every other note a circle, so the root stands out by its shape as well as its red. The key carries across tabs, and the neck stays in the same place on every tab. Notes are spelled the way a musician would write them, so F♯ major has an E♯ and E♭ minor has a C♭.

It follows the AIOE's apps spec 0.7. It keeps nothing in your brain and asks for no branches or connectors: what you pick lasts while the app is open.

The Jam tab's click is the app's only sound. It is synthesised with Web Audio in the page, with no sound files and nothing loaded, which the spec's sandbox (scripts only) and content security policy allow: the policy limits what is fetched, and Web Audio fetches nothing. The audio starts with the Play press (or Space), a gesture in the app's own frame, as browsers' autoplay rules require; if the browser still refuses it, Jam plays on, silently.

## Install

In the AIOE's shell, open **Apps**, give this repository's URL, `https://github.com/Peatti/aioe-fretwork`, check what it asks for (nothing: no branches, no connectors) and install. The AIOE clones it into `~/aioe/apps/fretwork/`; that clone is yours.

## What's here

| File | What it is |
|------|------------|
| `app.yaml` | The manifest. |
| `index.html`, `app.js`, `style.css` | The app. `app.js` speaks the host protocol and draws the tabs and the neck. It follows the AIOE's light or dark theme and colours. |
| `metronome.js` | The Jam tab's metronome: the count-in, the bars and beats and their clicks, scheduled ahead on a clock it is given (the Web Audio clock in the app). No screen or sound, so it is tested on its own with a fake clock. |
| `theory.js` | The music: scales, triads, seventh chords, the CAGED shapes, intervals, close shapes, the notes on each string and how to spell them. No protocol or screen, so it can be tested on its own. |
| `fonts/` | Figtree, the AIOE's font, shipped with the app since it can load nothing from elsewhere ([SIL Open Font License](fonts/OFL.txt)). |
| `test/` | Tests for `theory.js` and `metronome.js`, and page tests that open the app in the AIOE's fake host: `npm test`. The page tests need an AIOE checkout (`AIOE_HOME`, else `../AIOE`) with its packages and Chromium installed, and Node 24; without them they are skipped. |

## Checking it against the spec

From a clone of the AIOE repository, after `npm install`:

```
npm run app-check -- <path to this folder>
```

It passes every check but K7 and K8, which are `not exercised`: the app writes no notes and calls no connector.

## Licence

MIT. See [`LICENSE`](LICENSE).
