import * as strudelMini from "@strudel/mini"
import {aliasBank} from "@strudel/webaudio"
import {getSound, getSampleBuffer} from "superdough"
App.play_state = `stopped`
App.play_running = false
App.last_playing = ``

// Samples used in the first `wait` cycles are awaited before starting; the rest of the
// `cycles` window keeps loading in the background while those first cycles play
App.sample_preload_cycles = 4
App.sample_preload_wait_cycles = 1
App.sample_preload_timeout_ms = 6 * 1000

App.setup_player = () => {
  App.setup_drawer()
}

App.reset_playing = () => {
  App.play_running = false
}

App.play_action = async (code = ``, args = {}) => {
  console.info(`🔮 Play Action`)

  let def_args = {
    force: false,
    fresh: false,
  }

  App.def_args(def_args, args)

  if (App.play_running) {
    return
  }

  App.play_running = true

  // Wrap everything in a try/finally to ensure the lock is ALWAYS released
  try {
    if (!code) {
      code = App.get_input_value()
    }

    if (!code) {
      App.last_code = ``
      App.current_song = ``
      App.stop_action()
      return
    }

    if (!args.fresh && (code === App.last_code)) {
      return
    }

    if (args.fresh) {
      App.restart_code_scroll(true)
    }

    // These are now safe inside the try block
    // (e.g. localStorage full won't kill the loop forever)
    App.clear_draw_context()
    App.update_title()
    App.stop_queue()

    let success = await App.strudel_update(code)

    // Only set state to playing if the update actually succeeded
    if (success) {
      // Save after evaluation: run_eval sets App.last_code to the code that actually played
      App.stor_save_code()
      await App.resume_audio()
      App.set_playing(`playing`)
      App.update_effects()
      App.update_url()
      App.start_queue()
    }
  }
  catch (e) {
    App.last_code = ``
    App.set_status(`Error: ${e.message}`)
  }
  finally {
    // This runs even if a return happened or an error was thrown above
    App.reset_playing()
  }
}

App.stop_action = () => {
  console.info(`🔮 Stop Action`)

  if (App.is_stopped()) {
    App.stop_auto()
    return
  }

  App.set_playing(`stopped`)
  App.stop_strudel()
  App.stop_code_scroll()
  App.clear_draw_context()
  App.set_song_context(``)
  App.suspend_audio()
  App.stop_queue()
  App.playing()
}

App.stop_strudel = async () => {
  App.stop_drawer()
  App.clean_mirror()
  App.clear_draw_context()
  App.scheduler.stop()
  await App.scheduler.setPattern(null)

  if (window.clearHydra) {
    try {
      await window.clearHydra()
    }
    catch (err) {
      console.warn(`Failed to clear Hydra`, err)
    }

    // clearHydra removed the canvas, so the next initHydra builds a new instance:
    // stop the old one's rendering and free its WebGL context
    App.dispose_hydra_instances()

    try {
      window.hush()
    }
    catch (err) {
      // Hushn't
    }
  }
}

App.pause_action = () => {
  if (!App.is_playing()) {
    return
  }

  console.info(`🔮 Pause Action`)
  App.set_playing(`paused`)
  App.pause_strudel()
  App.suspend_audio()
  App.stop_code_scroll()
  App.stop_queue()
}

App.pause_strudel = () => {
  App.scheduler.pause()
  App.stop_drawer()
}

App.strudel_update = async (code) => {
  await App.init_player()

  if (!App.audio_started) {
    console.warn(`Audio not started yet. Call init_player() first.`)
    return false
  }

  console.info(`Updating 💨`)
  App.set_song_tempo(code)
  App.update_url()
  let full_result = await App.run_eval(code)

  if (full_result.ok) {
    App.playing()
    return true
  }

  if (App.do_partial_updates) {
    let partial_applied = await App.apply_partial_update(code)

    if (partial_applied) {
      return true
    }
  }

  App.report_eval_failure(full_result.error)
  return false
}

App.playing = (extra) => {
  App.set_play_status(extra)
}

App.set_play_status = (extra) => {
  let msg = ``
  let song_name = App.get_song_name(true)

  msg = App.cond([
    [() => App.beat_title, App.beat_title],
    [() => song_name, song_name],
    [true, `Untitled`],
  ])

  App.last_playing = msg

  if (extra) {
    msg = `${msg} - ${extra}`.trim()
  }

  App.set_status(msg)
}

App.load_last_code = () => {
  if (!App.last_code) {
    return
  }

  App.set_input(App.last_code)
}

App.init_player = async () => {
  if (App.audio_started) {
    console.info(`Audio already initialized`)
    return
  }

  console.info(`Initializing Audio...`)

  try {
    await App.setup_eval()
    await initAudio()
    strudelMini.miniAllStrings()
    let sd = `/samples`
    await registerSynthSounds()
    await registerSoundfonts()

    // The sample maps share no sound names, so load order doesn't matter between them
    await Promise.all([
      samples(`${sd}/tidal-drum-machines.json`),
      samples(`${sd}/piano.json`),
      samples(`${sd}/Dirt-Samples.json`),
      samples(`${sd}/vcsl.json`),
      samples(`${sd}/mridangam.json`),
      samples(`${sd}/strudel.json`),
    ])

    // Aliases are copied from already registered sounds, so this must run last
    await aliasBank(`${sd}/tidal-drum-machines-alias.json`)

    App.audio_started = true
    App.apply_volume()
    App.init_scope()
    console.info(`Audio Ready.`)
    App.playing()
  }
  catch (err) {
    console.error(`Audio Failed:`, err)
    throw err
  }
}

App.run_eval = async (code) => {
  App.reset_eval_state()
  code = App.filter_code(code)
  App.set_input(code, false)

  // When starting from a stopped/paused scheduler, hold off the clock until the samples
  // are loaded: superdough silently drops notes whose sample isn't ready in time
  let fresh_start = !App.scheduler.started

  try {
    App.pattern = await App.evaluate(code, !fresh_start)

    if (App.pattern && fresh_start) {
      await App.preload_samples(App.pattern)
      await App.scheduler.start()
    }

    if (App.pattern) {
      App.last_code = code

      if (App.is_stopped()) {
        // scheduler.now() already returns cycles
        App.seek_offset = App.scheduler.now()
      }

      if (App.mirror_enabled) {
        App.start_drawer()
      }
    }
    else {
      App.last_code = ``
      App.seek_offset = 0

      if (App.stoppable()) {
        App.stop_action()
      }
    }
  }
  catch (err) {
    App.seek_offset = 0

    if (App.stoppable()) {
      App.stop_action()
    }

    return {ok: false, error: err}
  }

  if (App.has_error) {
    return {ok: false, error: new Error(App.last_eval_error || `Evaluation error`)}
  }

  return {ok: true}
}

// Fetch and decode the samples the first few cycles will trigger, in parallel.
// Uses superdough's own loader so the playback path later hits its buffer cache.
App.preload_samples = async (pattern) => {
  let haps = []

  try {
    haps = pattern.queryArc(0, App.sample_preload_cycles)
  }
  catch (err) {
    console.warn(`Sample preload query failed`, err)
    return
  }

  let jobs = new Map()
  let urgent = new Set()

  for (let hap of haps) {
    let value = hap.value

    if (!value || (typeof value !== `object`) || (typeof value.s !== `string`)) {
      continue
    }

    // Same name resolution superdough does when the note plays
    let s = value.bank ? `${value.bank}_${value.s}` : value.s
    let sound = getSound(s)

    if (sound?.data?.type !== `sample`) {
      continue
    }

    let key = `${s}|${value.n ?? 0}|${value.note ?? ``}|${value.freq ?? ``}`

    if (!jobs.has(key)) {
      let job = getSampleBuffer({...value, s}, sound.data.samples).catch((err) => {
        console.warn(`Failed to preload sample ${s}`, err)
      })

      jobs.set(key, job)
    }

    let begin = hap.whole ? hap.whole.begin.valueOf() : 0

    if (begin < App.sample_preload_wait_cycles) {
      urgent.add(jobs.get(key))
    }
  }

  if (!urgent.size) {
    return
  }

  App.set_status(`Loading samples...`)
  let timeout_id

  let timeout = new Promise((resolve) => {
    timeout_id = setTimeout(resolve, App.sample_preload_timeout_ms)
  })

  await Promise.race([Promise.all(urgent), timeout])
  clearTimeout(timeout_id)
}

App.rewind_player = (seconds = 1) => {
  let current_cps = App.scheduler.cps || 1
  let cycles_to_shift = seconds * current_cps
  App.seek_offset += cycles_to_shift
  App.update_playback()
}

App.forward_player = (seconds = 1) => {
  let current_cps = App.scheduler.cps || 1
  let cycles_to_shift = seconds * current_cps
  App.seek_offset -= cycles_to_shift
  App.update_playback()
}

App.update_playback = () => {
  if (App.pattern) {
    App.scheduler.setPattern(App.pattern.late(App.seek_offset))
  }
}

App.is_playing = () => {
  return App.play_state === `playing`
}

App.is_paused = () => {
  return App.play_state === `paused`
}

App.is_stopped = () => {
  return App.play_state === `stopped`
}

App.copy_play = async () => {
  try {
    let clipboard_text = await navigator.clipboard.readText()

    if (clipboard_text && (clipboard_text.length > 0)) {
      App.play_action(clipboard_text, {fresh: true})
    }
  }
  catch (error) {
    console.error(`Clipboard access denied or failed: ${error}`)
  }
}

App.set_playing = (what) => {
  App.play_state = what
  let btn = DOM.el(`#btn-play`)

  if (App.is_playing()) {
    btn.classList.add(`active`)
  }
  else {
    btn.classList.remove(`active`)
  }

  btn = DOM.el(`#btn-pause`)

  if (App.is_paused()) {
    btn.classList.add(`active`)
  }
  else {
    btn.classList.remove(`active`)
  }
}

App.stoppable = () => {
  if (App.auto_started) {
    return false
  }

  return true
}