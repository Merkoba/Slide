# Slide

![Slide](server/img/slide.png)

**A live-coding web studio for writing, performing, evolving, and visualizing [Strudel](https://strudel.cc/) music.**

Slide combines a CodeMirror 6 Strudel editor, a real-time master audio effects rack, a gesture-driven oscilloscope, procedural background visuals, built-in songs, snapshot playlists, and an automatic beat generator powered by either astronomical star data or AI.

![Slide Editor and Scope](server/img/screenshot_4.png)

![Slide Visuals](server/img/screenshot_5.png)

---

## Features

- **Live Strudel Editor** — CodeMirror 6 with Nord styling, syntax highlighting, live executing-code reflection (**Mirror**), autocomplete for `note()`, `sound()`, and `bank()`, quick-insert context menus, resizable layout, and smooth auto-scroll.
- **Master Effects Rack** — Real-time 3-band EQ (`Low` / `Mid` / `High`), `Reverb`, `Auto-Panning`, `Cutoff` filter, `Delay`, master volume, CPM tempo controls, and rewind/forward playback seeking.
- **Interactive Scope & Gestures** — Live waveform oscilloscope with phrase-progress sweep and mouse gestures: click for reverb splash, click left/right edges to pan, swipe horizontally to cycle visuals or themes, or draw shapes (triangle, rectangle, circle, plus, or star burst) for visual and panning bursts.
- **Background Visuals & Themes** — Choose `Auto` (lets Strudel/Hydra code drive the background), `None` (solid background for lowest resource usage), or 6 procedural animations (`Flux Surface`, `Hyper Rose`, `Bio Tunnel`, `Liquid Aether`, `Aurora Borealis`, `Orb Balloons`) paired with 9 color themes.
- **Collections, Queue & Snapshots** — Browse built-in songs, queue tracks, shuffle songs or saved IndexedDB snapshots (with their exact EQ/effect states), optionally publish snapshots to GitHub Gists, and share beats via compressed URLs (`?code=`, `?song=`, `?url=`, `?title=`).
- **Auto Mode (Astro & AI)** — Periodically poll `/status` (or any custom JSON endpoint) to seamlessly evolve playback using either real star-catalog coordinates (**Astro** mode) or LLM-driven musical progression (**AI** mode).

---

## Controls & Shortcuts

| Action | Input |
| :--- | :--- |
| Play / Update Code | `Ctrl+S` or click `Play` (Middle-click `Play` to run clipboard) |
| Pause / Stop | `Escape` (closes active modal first, then pauses, then stops) |
| Sound / Note / Bank Context Menus | `Ctrl+1` / `Ctrl+2` / `Ctrl+3` |
| Open Settings / Next Visual | Click / Middle-click the Slide logo |
| Open About / Mirror Title | Click / Middle-click `Slide` title |
| Open Collections / Snapshots | Click / Middle-click `📚` |
| Auto Menu / Toggle Auto Mode | Click / Middle-click `🤖` |
| Next Queued Item / Clear Queue | Click / Middle-click `🌊` |
| Rewind / Forward Playback | Click `<` or `>` beside scope (Middle-click for larger jump) |
| Scope Click & Gestures | Center click: reverb splash · Left/Right click: pan · Swipe left/right: next visual/theme · Draw triangle / rectangle / circle / plus / many stars |

---

## Running Locally

```bash
git clone https://github.com/Merkoba/Slide.git
cd Slide
./utils/install.sh
./utils/run.sh
```

Then open `http://localhost:4242` in your browser.

> **Note:** Create `server/config/creds.json` with a Flask `secret_key` (and optional `github_client_id` / `github_client_secret` if you want GitHub Gist snapshot uploads).

---

## Configuration

### Server ([server/main.py](server/main.py))

```python
PORT = 4242
SONG_LIST_LIMIT = 100
```

### Auto Mode ([server/auto.py](server/auto.py) & [server/astro.py](server/astro.py))

Slide serves the latest auto-generated beat at `/status` as JSON (`{"title": ..., "code": ...}`).

Key settings in `server/auto.py`:

```python
SECONDS = 45               # Regeneration interval in seconds
MAX_HISTORY = 3            # Recent beats kept as context for AI evolution
USE_INSTRUCTIONS = True    # Include instructions.txt (Strudel reference) in AI prompts
USE_DIRECTOR = True        # Append a musical direction strategy to each AI prompt
DIRECTOR_INTENSITY = "medium"
ENABLE_AUTO = True         # Enable background generation when /status is polled
AUTO_STOP_DELAY = 30       # Stop background worker after N minutes without /status polls
AUTO_METHOD = "astro"      # "astro" (star catalog) or "ai" (LiteLLM)
```

- **Astro mode (`AUTO_METHOD = "astro"`):** Scans `server/data/stars.json` (Bright Star Catalog) on a cadence set by `SECONDS` in `server/astro.py`, turning star coordinates and magnitudes into deterministic Strudel arrangements and star-inspired titles.
- **AI mode (`AUTO_METHOD = "ai"`):** Uses LiteLLM with `MODEL` (`LITELLM_MODEL` env var), API keys in `keys/google_api_key.txt` or `keys/claude_api_key.txt` (or a local OpenAI-compatible server for Llama), `PROMPT`, and optional `instructions.txt`.
- **Custom endpoints:** In the web UI's Auto modal (`🤖`), you can point Slide at any compatible JSON endpoint and choose the polling interval.

---

## Development & Building

Frontend bundles and lint scripts live in `utils/`:

```bash
./utils/build.sh    # Build server/dist/strudel.bundle.js with Vite
./utils/check.sh    # Run ESLint on frontend JS
./utils/fix.sh      # Autofix ESLint issues
./utils/pycheck.sh  # Format, lint, and type-check Python backend
```

---

## Credits

A big thank you to [Strudel](https://strudel.cc/) and [CodeMirror](https://codemirror.net/) for powering the audio and editor engines, and to the AI tools that assisted in writing parts of the codebase, especially Gemini.

---

## License

Slide is **dual-licensed**:

### 1. Open Source — GNU AGPLv3

Slide is free and open-source software licensed under the **GNU Affero General Public License v3.0** ([LICENSE](LICENSE)).

You are free to use, study, modify, and self-host it. If you distribute a modified version or run a modified instance over a network for others to interact with, you **must** release your full modified source code under the AGPL-3.0 license.

### 2. Commercial License

If you wish to host a modified proprietary instance, integrate Slide's original code into a closed-source product, or deploy it commercially without the source-disclosure obligations of AGPL-3.0, a **commercial license** is available.

For commercial licensing inquiries, contact **Merkoba** at [merkoba.com](https://merkoba.com) or via [GitHub](https://github.com/Merkoba/Slide).

*Note: Third-party libraries and dependencies included or used by Slide (such as Strudel, Superdough, and CodeMirror) remain governed by their respective licenses.*
