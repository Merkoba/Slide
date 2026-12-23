# Slide Audit — 2026-12-22

Read-only pass over all 10 areas. No code was changed. Findings are ranked by severity; each has a file:line, how it fails, and a suggested fix.

**Couldn't run here:** `node`, `ruff`, `mypy` are not on PATH and `server/venv/bin/python` points to a missing `/usr/bin/python3`, so eslint, ruff, mypy, and the app itself were **not executed**. Everything below comes from reading the code (pyright is available but wasn't run).

---

## Findings (most severe first)

### 🔴 High

**H1. Reflected XSS via `?title=` and `/song/<name>`** — area 7
`server/templates/index.jinja:6-12`, `server/main.py:31,92`
Flask only autoescapes templates ending in `.html/.htm/.xml/.xhtml/.svg` (confirmed in installed Flask 3.1.2 source). `index.jinja` is **not escaped**, and `song_display` comes straight from the query string / path.
*Failure:* `/?title=</title><script>alert(1)</script>` executes script on your origin (and can call `/github/create_gist` with the victim's session).
*Fix:* rename to `index.html`, or set `app.jinja_env.autoescape = True`, or use `{{ song_display|e }}`. One-line fix, do this first.

**H2. Every snapshot save silently uploads a GitHub gist** — area 7/8
`server/src/main/snapshots.js:162`
`save_snapshot` always calls `App.save_gist(...)`. If the user ever connected GitHub, every snapshot becomes a gist and pops an alert; if not, it fires a pointless 401 request each time. The README describes it as *optional*.
Also: `save_gist` is async but wrapped in a sync `try/catch`, so network/JSON errors become unhandled rejections (`gists.js:55` calls `response.json()` on error responses, which throws on HTML 500 pages).
*Fix:* only upload when the user explicitly asks (a "Publish" action or setting), and `await`/`.catch()` it.

### 🟠 Medium

**M1. Startup crashes if `localStorage` throws or holds bad data** — area 8
`server/src/main/storage.js:21,31,147`
`load_all_storage()` runs first in `start_events`; `getItem`/`setItem` and `JSON.parse(eq)` are unguarded.
*Failure:* blocked site data / some private modes / a corrupted `slide.eq` value → exception → `#main` never becomes visible (blank app). `setItem` quota errors also throw mid-action.
*Fix:* try/catch in `load_storage`/`save_storage`, and validate the parsed EQ object.

**M2. First Play is slow: sample maps are loaded one at a time** — area 4 ⚡
`server/src/main/player.js:219-227`
Eight `await`s in sequence (incl. `vcsl.json` 184 KB, `tidal-drum-machines.json` 124 KB).
*Fix:* `await Promise.all([...])` for the independent `samples()` calls → roughly the time of the slowest one instead of the sum.
Related: if any one fails, `audio_started` stays false and every later Play re-runs `setup_eval()` + `initAudio()` from scratch. Consider marking the scope set up separately from samples.

**M3. Static assets served uncompressed by the Flask dev server** — area 4 ⚡
`server/main.py:107` (`app.run`), bundle `server/dist/strudel.bundle.js` = **1.33 MB raw / 412 KB gzip**
No gzip/brotli, so first load transfers ~3× more than needed. `gunicorn` is in requirements but unused by `run.sh`.
*Fix:* serve behind a reverse proxy with compression (nginx/Caddy), or add `flask-compress`; run with gunicorn in production. ETag revalidation already works, so repeat visits are fine.

**M4. Auto-mode poll can hang forever** — area 6
`server/src/main/auto.js:132`
`fetch(App.auto_endpoint)` has no timeout. If the endpoint stalls, `fetch_in_flight` stays `true` and every later tick returns early, so auto mode stops updating with no error shown.
*Fix:* `AbortSignal.timeout(10000)` on the fetch. Optionally show a status when consecutive polls fail.

**M5. GitHub OAuth has no `state` parameter** — area 7
`server/github.py:14-18`
Login-CSRF: an attacker can complete the callback with *their* code and bind the victim's session to the attacker's GitHub account (snapshots would land in the attacker's gists).
*Fix:* generate a random `state`, store it in the session, verify it in `/callback`.
Also `github.py:71`: a JSON body of `null` (or a non-object) makes `data.get` raise → 500. Use `request.get_json(silent=True) or {}` and check it's a dict.

**M6. Non-reproducible JS builds** — area 10
`package.json` uses `"latest"` for all CodeMirror packages, vite, and rollup, and `package-lock.json` is git-ignored. Combined with `install.sh` using `npm install`, two machines can build different bundles, which is exactly the kind of drift behind the recent Strudel 1.3/1.4 churn.
*Fix:* pin versions (or commit the lockfile and switch back to `npm ci`).

### 🟡 Low

**L1. `/status` spawns a new thread on every request** — area 6 ⚡
`server/auto.py:111` — a fresh `threading.Timer` per poll (old one cancelled). With N clients polling every 5 s that's N threads created every 5 s. *Fix:* store `last_seen = time.monotonic()` and have one long-lived watchdog check it.

**L2. Status file written non-atomically** — area 6
`server/data.py:19` — `write_text` while the watchdog handler (`auto.py` `StatusFileHandler`) may read it can give truncated JSON. *Fix:* write to a temp file + `os.replace`.

**L3. `default_cpm` defined twice; initial tempo is inconsistent** — area 10
`server/src/main/main.js:38-45` — `App.tempo` is set from `default_cpm = 60`, then `default_cpm` becomes `30`. Pick one.

**L4. GitHub login `message` listener leaks** — area 5
`server/src/main/gists.js:20` — added on every login click, removed only on success. Closing the popup and retrying stacks listeners. The log line says "Retrying save..." but no retry happens.

**L5. Gradients allocated per orb per frame** — area 1 ⚡
`server/src/main/visual.js:416,523` — `createRadialGradient` for every orb, every frame. Cheap at 30 fps / 0.5 scale, so only worth fixing if profiling shows it (pre-render orb sprites to an offscreen canvas).

**L6. `requests` missing from `requirements.txt`** — area 10
`server/github.py` imports it; it only installs because `litellm` pulls it in transitively.

**L7. Docs/tooling drift** — area 10
- `AGENTS.md` mentions `flake.nix`, but there is none in the repo.
- `utils/check.sh` exits 0 even when `node` is missing (just prints `env: 'node': No such file`), so "lint passed" can be a false signal.
- `server/src/main/dummy.txt` is an unused tracked file.

---

## Areas checked and found healthy

These are already solid; no action needed.

| Area | What's good |
|---|---|
| 1. Animation loops ⚡ | Visual, scope, mirror loops are all fps-capped (30/15 Hz), stop on `visibilitychange`, cancel before restarting, run the background canvas at 0.5 scale, and coalesce resize events through rAF. `None`/`Auto` visuals stop the loop entirely. |
| 2. Audio graph ⚡ | `mixer.js` builds the master chain once per context; all param changes use `setTargetAtTime`; the reverb impulse is lazy and cached; reverb and delay are physically disconnected when off (the delay feedback loop is opened so it can go idle); `close()` is neutralised so superdough 1.4 can't kill the shared context. |
| 3. Strudel 1.3/1.4 | Installed: core/draw/mini/hydra/transpiler 1.3.0, webaudio/soundfonts 1.4.0. Patched internals still exist: `Drawer.framer.onFrame`, `lastFrame`, `visibleHaps`, `cleanupDraw`, `aliasBank` (re-exported via superdough), hydra `sandbox`/`timeSinceLastUpdate`. The `window.open` capture in `gists.js` handles the `open` export clobber. *Not verified at runtime:* each song in `server/songs/` should be played once. |
| 5. Leaks | Modal lists are rebuilt via `innerHTML = ''` (old listeners go with the nodes); tooltips guard against double binding; Hydra instances are disposed on stop, WebGL context included. |
| 7. Client-side DOM | User/song/snapshot text is rendered via `textContent`; `innerHTML` is only used with static strings. `?code=`/`?url=` load into the editor but don't auto-play. |
| 9. Editor | Per-keystroke work is just `stop_drawer` + clearing highlights; mirror dispatches are deduplicated by signature and throttled; auto-scroll caches `scrollHeight`. Escape order (context menu → filter → modal → pause → stop) matches the README. |

---

## Coverage

| # | Area | Depth |
|---|---|---|
| 1 | Animation loops | Deep |
| 2 | Web Audio graph | Deep |
| 3 | Strudel 1.3/1.4 compat | Partial (static check only, songs not played) |
| 4 | Bundle & load path | Deep |
| 5 | Listeners / leaks | Partial (no heap profiling) |
| 6 | Auto mode | Deep |
| 7 | Security | Deep |
| 8 | Persistence | Partial (IDB upgrade/quota paths only skimmed) |
| 9 | Editor responsiveness | Partial (autocomplete not reviewed) |
| 10 | Code health & tooling | Partial (linters couldn't run) |

## Suggested fix order

1. **H1** XSS: one line, do it now.
2. **H2** gist auto-upload, then **M1** localStorage guards (both small, both user-facing).
3. **M2** parallel sample loading + **M4** fetch timeout (small perf/robustness wins).
4. **M5** OAuth state, **M6** pin deps.
5. Low items as cleanup; **M3** when deploying.
6. Then a runtime pass: play every song, and do a 30-min soak with auto + visuals while watching heap/CPU.
