# MIDI Orchestra

Web-based MIDI player with an interactive 3D orchestra. It turns MIDI tracks into visible instruments, lets you focus the camera on each performer, and provides per-instrument mixing controls.

## Features

- 3D scene with piano, drums, electric and acoustic guitars, bass, brass, strings, and more instruments.
- Synchronized animations for keys, frets, percussion, drumsticks, and bass drum pedal.
- Mixer with per-instrument volume, mute, and solo controls.
- General MIDI playback through GeneralUser GS, including program, volume, expression, pan, and pitch-bend MIDI controls.
- Internal Web Audio output or browser-available MIDI devices.
- Search by title, artist, game, or composer and play results from eleven MIDI libraries.

## Vibraphone

General MIDI program 11 (counting from zero) selects the vibraphone. Choose **Vibraphone** in **MIDI Track Mapping** to assign it manually. All its tracks share four floating mallets and one fader while retaining their MIDI channels. Use **Mallets**, **Bar detail** and **Rotors** to inspect the action.

The model has 37 aluminum bars from F3 to F6. The display shifts out-of-range notes by octaves without changing the sound. For chords with more than four distinct bars, the mallets strike the two outside notes and the two strongest inner notes. Every bar still responds. The pedal follows MIDI CC64 when present and note lengths otherwise.

With Vite running, use `node scripts/verify-vibraphone.mjs` to check strikes, rolls, MIDI routing, playback and camera views.

## Pitched percussion, keyboards, plucked strings and winds

These zero-based General MIDI programs each have a dedicated 3D instrument. Use **MIDI Track Mapping** to reassign a track. When a program is absent or zero, recognizable English and Spanish instrument names can also select a model. Multiple tracks of the same instrument on one channel share a model. Separate channels have independent animations, cameras and mixer controls.

| GM program | Instrument | Animation |
| --- | --- | --- |
| 6 | Harpsichord | Reverse-color keyboard and rising jacks |
| 8 | Celesta | Keys, felt hammers and pedal |
| 9 | Glockenspiel | 32 metal bars and two mallets |
| 10 | Music box | Pinned cylinder, gearing, winding key and 30 tines |
| 12 | Marimba | 61 wooden bars, graduated resonators and four mallets |
| 77 | Shakuhachi | Five finger holes, breath and bell waves |
| 79 | Ocarina | Glazed blue ceramic, engraved silver collar, gold inlays and twelve recessed holes with animated fingering |
| 104 | Sitar | Seven playing strings above sympathetic strings |
| 106 | Shamisen | Three strings and a moving bachi |
| 107 | Koto | Thirteen strings with individual bridges |
| 108 | Kalimba | Seventeen staggered vibrating tines |
| 109 | Highland bagpipes | Inflating bag, three drones and a fingered chanter |
| 114 | Steel drums | Two mallets and 29 pitched fields on a concave tenor pan |

The models show representative playing positions. Out-of-range notes and pitches between playable positions use octave shifts or nearby positions for display only. MIDI pitches and channel 10 percussion are unchanged.

Run `node scripts/verify-catalog.mjs` for offline routing and model checks. With Vite running, `node scripts/verify-soloists.mjs` also exercises the live mixer, independent instances, the track selector, and the stage layout with all thirteen models.

## Pan flute

The Pan Flute (GM program 75, zero-based) uses a curved row of 25 chromatic bamboo pipes. Tracks named Pan Flute, Panpipes, Zampoña or Siku also select it when the MIDI program is unspecified. Choose **Pipe detail** for a close view of the blowing edge.

The rack starts moving before each attack so the new pipe reaches the same playing position on the beat. Each part fits a two-octave range. Wider parts use octave equivalents for outlying notes. Simultaneous notes on one channel follow the strongest attack visually while all pitches still sound. Separate channels move independently.

Run `node scripts/verify-pan-flute.mjs` with Vite running to test contact positions, timing, playback speed, channel isolation and camera controls.

## Independent woodwinds

General MIDI programs 68–73 (counting from zero) select the oboe, English horn, bassoon, clarinet, piccolo and concert flute respectively. Each instrument has its own camera, mixer and visibility during rests. Multiple tracks for the same instrument on the same MIDI channel share a model. Separate channels get their own numbered controls.

Choose the specific instrument in **MIDI Track Mapping**. Existing Woodwinds assignments retain the original woodwind program when available. Each formerly grouped part inherits the saved volume, mute and solo settings. Without a program or recognizable instrument name, a generic woodwind part defaults to flute.

The floating B-flat clarinet (program 71, counting from zero) uses a grenadilla body, silver rings and linked pads. The keys warm in color as they move. The reed stream follows sustained notes, and each attack sends a wave out of the bell. Only the fingering is transposed to written pitch. The sound stays at concert pitch.

The concert flute (program 73) has five open-hole keys, a C foot and separate fingerings across three octaves. The air stream crosses the gold lip plate while a note is held. The rings and linked pads pivot on their rods and a wave leaves the foot on each attack. A second flute has its own rose-gold finish, keys and air stream.

The oboe and English horn use double reeds and linked keys, including a half-hole position. The bassoon draws air through the curved bocal and sends waves up from the bell. The piccolo has a short D foot. The soprano recorder (74) shows the thumb vent and both pairs of twin holes. Fingerings use one representative pattern per note. Transposition for English horn and piccolo and octave shifts for out-of-range notes affect only the animation.

The harmonica (22) uses a ten-hole Richter layout in C. Air moves toward a hole on a blow and away on a draw. Each active hole has its own reed and air stream.

With Vite running, use `node scripts/verify-woodwinds.mjs` to check solo models, independent releases, routing, cameras and playback alongside the string section.

## Guitars and electric bass

The electric and acoustic guitars have six strings. The electric bass comes in four- and five-string fretted versions and a four-string fretless version. Simultaneous notes are distributed across playable strings, favoring nearby positions and leaving sustained notes in place when possible. The pick crosses the attacked strings and the vibrating length runs from the saddle to the stopping point or nut. When notes must share a string, the most recent one is shown. The audio keeps all notes and their original pitches.

Run `node scripts/verify-soloists.mjs --models` for offline checks of the wind and fretted models. With Vite running, omit `--models` to also check independent tracks, playback, seeking, stopping and desktop and mobile camera framing. Set `TEST_URL` if Vite is running on a different port.

## Plucked instruments and accordion

The harp has 47 strings. From the player's seat, the pedals follow the curved base in two groups, D C B on the left and E F G A on the right. Each lever travels through a stepped slot with flat at the top, natural in the middle and sharp at the bottom. The animation infers accidentals from the notes, keeps the last pedal settings between attacks and favours an alternate spelling when a neighbouring string is busy.

The accordion has 41 treble keys, a 120-button bass board and continuous folding bellows. The banjo has a short high G string starting at fret five and a vibrating head.

Track assignments distinguish the classical nylon guitar (GM 24), steel-string acoustic (25) and fretless bass (35). These program numbers are zero-based. Other electric bass programs keep their original sound. They show a five-string bass when the track name specifies five strings or the track uses notes 23–27 below the low E. An explicit four-string name takes priority over the range heuristic. Select any variant in the track editor to override the automatic choice for that file.

Run `node scripts/verify-plucked.mjs` with Vite running to check the models, assignments, saved choices, playback and framing. Use `--models` for the geometry and animation checks alone.

## Saxophone

General MIDI programs 64–67 (zero-based) load four independent floating models. The soprano has a straight bell, the alto a short curved neck, the tenor an S-shaped neck and the baritone a folded upper tube and a low A key. Each uses its own transposition for the animated fingering while the MIDI pitch stays unchanged. Breath follows the reed and waves project out of the bell. Tracks sharing a saxophone type and channel share a player. Additional channels get independent cameras and mixer controls, with a nickel finish on the second player of each type.

With Vite running, use `node scripts/verify-saxophone.mjs` to check the fingerings, sustained and overlapping notes, channel routing, and desktop and portrait framing.

## Orchestral brass

General MIDI Brass Section (program 61, counting from zero) creates a stage with three trumpets, two French horns, two trombones and a four-valve tuba. Choose **Brass** in **MIDI Track Mapping** to use it with another track. The mixer controls the section as a whole.

Trumpet (56), Trombone (57), Tuba (58), Muted Trumpet (59) and French Horn (60) use individual floating models from the section. The pitch drives the trumpet and tuba pistons, the seven trombone slide positions and the horn’s rotary valves. Each solo MIDI channel has its own camera, mixer strip, air stream at the mouthpiece and expanding waves at the bell. A solo can play alone or alongside the full brass section.

The section plays a single note in unison and distributes chords from high to low. Track names such as **Trumpets**, **Horn II**, **Trombones** or **Tuba** assign specific parts. The animation uses the open harmonics of each instrument to select valves and slide positions. Only the display folds notes into the playable range. Use **Valve detail** to inspect the pistons and **Trombones** to see the slides.

With Vite running, use `node scripts/verify-brass.mjs` to check the mechanics, MIDI routing, playback controls, cameras and layout with strings and choir.

## Orchestral strings

General MIDI programs 40, 41 and 42 select a solo violin, viola and cello, respectively. They use the section's instrument models and animated bows. Each MIDI channel gets its own player, camera and mixer strip.

Acoustic Bass (32) and Contrabass (43) use a double bass with sloping shoulders, geared tuners and four strings tuned in fourths. The strings vibrate individually for pizzicato. Notes longer than 1.8 seconds use the bow.

General MIDI String Ensemble 1 and 2 (programs 48 and 49, counting from zero) share a dedicated stage with four floating violins, two violas and two cellos. Each track retains its MIDI channel and sound. Choose **Strings** in **MIDI Track Mapping** to assign a different track. The toolbar includes **Strings**, **Violins**, **Violas**, **Cellos** and **Bow detail**.

Name ensemble tracks **Violins I**, **Violins II**, **Violas** and **Cellos** to assign individual pairs. The player distributes unnamed tracks by average pitch. With one unnamed track, the whole section plays together and splits into parts for chords. The display moves out-of-range notes by octaves while preserving the original audio.

With Vite running, use `node scripts/verify-strings.mjs` to check bow contact, sustained strokes, independent releases, mixer routing and the layout with the choir.

## Choir

General MIDI Choir Aahs, Voice Oohs and Synth Choir (programs 52–54, counting from zero) share one eight-singer ensemble and one mixer strip. Each track keeps its channel and voice program. You can also choose **Choir** in **MIDI Track Mapping**. Select **Choir**, **Sopranos & altos** or **Tenors & basses** in the camera bar.

Name vocal tracks **Soprano**, **Alto**, **Tenor** and **Bass** (or **S**, **A**, **T** and **B**) to direct each pair. The player assigns multiple unnamed choral parts by average pitch. In a single unnamed part all eight singers sing in unison, splitting into sections by pitch for chords.

Notes control the singers’ jaw movement, lip rounding and breathing. Timed karaoke syllables refine the mouth shapes using written vowels and a brief lip closure for initial B, M and P. This is an approximation. Audio comes from the MIDI voices, with no text-to-speech.

The player loads [the facial models](public/models/choir/singers.glb) only when the choir is assigned. The eight heads, expression targets and materials are adapted from [MakeHuman core data](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data) and [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) under [CC0](https://www.makehumancommunity.org/about/license.html). The robes, folders and risers are built in [ChoirWardrobe.js](src/scene/ChoirWardrobe.js).

The singers appear immediately with lightweight animated faces. Once all eight detailed models are ready, they take over the current expressions. The built-in faces keep singing if the download or decoding fails.

With Vite running, use `node scripts/verify-choir.mjs` to check delayed and failed downloads, assignment, facial animation, karaoke timing, independent releases, audio routing and playback controls.

## Hammond B-3

General MIDI Drawbar, Percussive and Rock Organ (programs 16–18, counting from zero) share one Hammond console and mixer strip. Each track keeps its own program and channel. To assign another track, select **Hammond** in **MIDI Track Mapping**.

Use **Hammond manuals** or **Hammond pedals** for a close view. Both 61-key manuals and the 25 bass pedals move with the notes. CC11 tilts the expression pedal. The drawbars, switches and reversed preset keys show a fixed registration.

Name the tracks **Upper**, **Lower** and **Pedal** (or **Superior**, **Inferior** and **Pedalera**) for independent parts. With two unnamed parts the higher part plays the upper manual. With a single unnamed part, notes below MIDI 48 go to the pedals, 48–59 to the lower keyboard and 60 or higher to the upper keyboard. These splits only affect the display.

Run `node scripts/verify-hammond.mjs` against Vite to test playback and the controls with both organs on stage.

## Pipe organ

General MIDI Church Organ (program 19, counting from zero) uses a single console. You can also choose **Pipe organ** in **MIDI Track Mapping**. Use **Manuals** and **Pedalboard** in the camera bar to see the keys move. MIDI CC11 moves the expression shoe.

Name tracks **Choir**, **Great**, **Swell** or **Pedal** to assign parts to the three manuals and pedalboard. Each division can play the same note independently. With one unnamed part, the visual split is pedal below MIDI 48, Choir at 48–59, Great at 60–71 and Swell from 72. Pitches outside a division’s range move by octaves for display only. The original channels share one mixer strip.

With Vite running, use `node scripts/verify-pipe-organ.mjs` to check key travel, independent releases, expression, audio routing and transport controls.

## Saved mixes

The mixer starts at 100% (unity gain), preserving the MIDI file's channel volume, expression, and note velocities. Adjustments from 0–200%, Mute/Solo settings, and instrument reassignments are saved in this browser for the exact file name, including its extension and capitalization. Files with the same name share a preset. **Reset Default** removes that file's preset and restores its original instruments and mix. Browser data clearing also removes saved presets.

## Run locally

Requires Node.js 18 or later.

```bash
npm install
npm run dev
```

Open the address shown by Vite, usually `http://localhost:5173`.

To create a production build:

```bash
npm run build
```

## Performance on modest devices

The player reads the MIDI, applies saved track assignments and identifies percussion notes before requesting any instrument models. Each model has a dynamic import in `src/scene/InstrumentFactory.js`. Multiple tracks using the same model share a download, even when they have separate positions, colours or controls. A soloist loads its own geometry and shared helpers. An orchestral section loads the parts it plays.

The player waits for the required modules before replacing the scene. Changing an assignment loads any missing model and reuses modules already loaded in the current tab. Switching songs releases the previous instruments' scene resources. A late download cannot replace a newer selection.

Run `node scripts/verify-instrument-loading.mjs` to build the production bundle and compare actual Chromium requests with the expected modules and their dependencies. The test uses local synthetic MIDI data and covers saved assignments, percussion, repeated instruments, rapid switches and failed downloads.

Small screens (up to 900 CSS pixels), coarse pointers, and browsers reporting up to four logical processors or up to 4 GB of memory default to **Low**. The graphics menu remembers the chosen quality. Low limits the 3D drawing buffer to 921,600 pixels, targets at most 30 FPS during playback and 4 FPS at rest, and disables shadows, beams and dust. The UI remains at the browser's normal resolution.

The lightweight device profile also uses simpler curves on guitar, bass and harmonica fittings and selects the 8.4 MB SF3 bank on first playback. The graphics selector changes rendering settings independently of those device choices. Tone.js and per-program samples load only if the main GM engine fails.

After building, run `node scripts/profile-mobile.mjs` to measure the first populated frame, page paint, idle rendering and full-band geometry with a 390 × 844 Chromium viewport and 4× CPU slowdown. This local test blocks external requests, uses a cold browser cache and excludes audio startup. Compare medians across several runs on the same computer. Set `TRACE_PATH` to save a Chromium trace. Run `node scripts/verify-lightweight.mjs` to check desktop sizing, accessible controls, solo piano and both audio engines.

## MIDI catalog

**Search MIDI** next to **Demo Songs** searches the metadata in `server/catalog/` and any installed PDMX library. Searching never downloads music. The first playback of a remote catalog entry saves the selected file in the server library. Subsequent plays and shared links reuse that copy across visitors, restarts, and deployments. Open the source link on a result to check credits and usage terms.

The library is organized by source and artist (game for VGMusic, initial for filenames without artist information on BitMidi and Midis101). A short identifier keeps different versions of a title separate. The default path is `~/.midi-orchestra/library/` in development and `/var/lib/midi-orchestra/library/` with the bundled systemd service. Set `MIDI_LIBRARY_DIR` to override it. Only URLs in the installed catalog qualify for permanent storage. Other public MIDI URLs use a separate two-hour cache.

Search groups matching titles and credits into one row, ignoring case, punctuation and accents. Use the version selector to switch sources or arrangements. Source filters keep each library's own versions. Downloaded files with identical SHA-256 hashes and matching bytes share disk space through hard links on supported filesystems.

- [Mutopia](https://www.mutopiaproject.org/), [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:MIDI_files), and [Midisaya](https://github.com/wachin/midisaya-backup) provide individual scores, recordings, and arrangements.
- [midicn-lib](https://github.com/midicn/midi-library) contributes its open `main` catalog. Each result credits the original dataset and links to the track. See the [per-source terms](https://github.com/midicn/midi-library/blob/main/LICENSE.md).
- **PDMX (MuseScore)** plays MIDI files directly from an installed copy of [PDMX v9](https://zenodo.org/records/15571083). Each result links to the dataset and the original score. Shared MuseScore links in the index resolve locally, including when a track was previously shared through midicn-lib.
- Music by [Tanner Helland](https://github.com/tannerhelland/free-music) is provided unchanged under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [VGMusic](https://www.vgmusic.com/) results credit the sequencer and link to the individual HTML entry. Playback depends on the source accepting the request. The music belongs to its respective authors. See the [archive terms](https://www.vgmusic.com/information/legal.php).
- [MIDIWorld](https://www.midiworld.com/files/), [Metal MIDI](https://metal-midi.grahamdowney.com/midi.html) and [Midis101](https://midis101.com/) provide song and download listings. Midis101 indexing can resume from local page checkpoints in `node_modules/.cache/midi-index/`.
- [BitMidi](https://bitmidi.com/) provides paginated metadata with the download ID for each track. The indexer checks the ID against the published download path and saves progress locally. Playback fetches the selected MIDI directly. The song page and direct download link share the same library copy.
- [FreeMIDIs.net](https://freemidis.net/) lists MIDI and karaoke tracks by artist. The indexer reads artist listings only. On first playback, the server follows the track page's download link, extracts a MIDI or KAR file in memory and saves the validated track in the library. Shared links use the original song page.

Vite serves both `/midi-search` and `/midi-proxy` during development and preview. Production needs `server/midi-proxy.cjs` and the routes in `server/midi-orchestra-proxy.nginx.conf` alongside the static build.

Run `npm run index:midi` to refresh the standard catalogs, or `npm run index:midi -- midicn tanner vgmusic` to refresh specific sources. Run `node scripts/verify-midi-search.mjs` to check the search API offline. Restart the running Vite or proxy process to pick up the new files in `server/catalog/`.

### Install the PDMX library

After `npm ci`, use Python 3.9+ and Node.js to install and check the library. Allow about 2 GB of free space for the first import. The download cache and the installed files live outside Git.

```sh
python3 scripts/index-pdmx.py
node scripts/verify-pdmx.mjs
```

The importer checks the published MD5 values of `PDMX.csv`, `metadata.tar.gz` and `mid.tar.gz`. Pass `--input DIRECTORY` to reuse downloaded archives. It selects public, downloadable scores in the intersection of the dataset's valid, deduplicated and conflict-free license subsets, excluding drafts, paywalled entries and empty files. It packs unique MIDI bytes by SHA-256. The verifier checks every file's hash, reads its MIDI events and samples the player. Add `--full` to build the full player model for every file.

The default installation directory is `~/.midi-orchestra/pdmx/` or `/var/lib/midi-orchestra/pdmx/` with the bundled service. Set `PDMX_DIR` consistently for the importer, verifier and proxy to override it. For production, prepare and verify a separate directory, install the generated `.bin` followed by `index.json` with read access for the service, then restart the MIDI proxy. Future application updates reuse that installation. The filter stays hidden without a library. Run `node scripts/test-pdmx.mjs` for isolated, offline tests.

The [PDMX authors](https://github.com/pnlong/PDMX) document differences between the public license tags and some score files. The filter uses their `no_license_conflict` subset. Check the rights to the individual work and arrangement before reuse. Research credits go to [Long et al., ICASSP 2025](https://doi.org/10.1109/ICASSP49660.2025.10890217) and [Xu et al., 2024](https://arxiv.org/abs/2410.02084).

### Optional ZenPiano index

Run `npm run index:midi -- zenpiano` to check the [ZenPiano library](https://zenpiano.art/library). For MuseScore credits the indexer records the original score link. At startup the server matches the score ID against the installed PDMX pack and checks the owner when the link includes a numeric user ID. This works without contacting MuseScore. Credits without an installed match stay hidden. Linked sheets share the PDMX search result, MIDI bytes and license. You can also paste a linked ZenPiano sheet URL into **Load MIDI**.

The indexer also checks exact Mutopia links and public MIDI downloads, requiring at least one playable note. It skips text notation, ambiguous downloads and title-only matches. The ZenPiano filter appears only when at least one sheet is playable. If automated access is blocked, the existing index stays untouched. To import individual public sheets saved as HTML, set `ZENPIANO_SHEETS` to their directory and run the same command. Each page needs its canonical ZenPiano URL and a public source link. The importer merges the references into `server/catalog/zenpiano.json`. Run `node scripts/verify-zenpiano.mjs` for the offline checks.

## Inspiration and acknowledgments

This project is inspired by [midis2jam2](https://github.com/wyskoj/midis2jam2) by Wyskoj and draws on some of its ideas, including visualizing MIDI tracks as a 3D band or orchestra, animating instruments in sync with the music, and showing instruments as they become active during a performance. Credit for these reference ideas goes to midis2jam2 and its contributors.

MIDI Orchestra adapts these ideas for an independent web implementation. Its audio engine uses Web Audio and SpessaSynth to run directly in the browser.

## License

MIDI Orchestra's original source code is released under the [MIT License](LICENSE).

Third-party dependencies, sound banks, and demo music remain subject to their respective licenses and rights; they are not relicensed under MIT.

## Audio credits and licenses

The bundled GeneralUser GS sound bank retains its license in [GENERALUSER-LICENSE.txt](public/soundfonts/GENERALUSER-LICENSE.txt). The bundled SpessaSynth processor for Web Audio retains its Apache 2.0 license in [SPESSASYNTH-LICENSE.txt](public/audio/SPESSASYNTH-LICENSE.txt).
