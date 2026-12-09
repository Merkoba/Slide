import {EditorView} from "codemirror"
import {Decoration} from "@codemirror/view"
import {StateField, StateEffect} from "@codemirror/state"
App.mirror_enabled = true
App.last_mirror_signature = ``

// Highlights don't need display refresh rate; ~30Hz is visually identical and far cheaper
App.mirror_frame_interval = 1000 / 30
App.mirror_last_frame_ts = 0

App.setup_drawer = () => {
  let max_haps = 1000

  App.cancel_mirror_render = () => {
    App.last_mirror_signature = ``
  }

  App.drawer = new Drawer((active_haps) => {
    if (!App.mirror_enabled || !App.editor || (active_haps.length > max_haps)) {
      return
    }

    let doc_length = App.editor.state.doc.length

    if (doc_length === 0) {
      return
    }

    let raw_locations = []

    for (let hap of active_haps) {
      if (hap.context && hap.context.locations) {
        raw_locations.push(...hap.context.locations)
      }
      else if (hap.context && hap.context.location) {
        raw_locations.push(hap.context.location)
      }
    }

    // Filter invalid spans and deduplicate so identical frames skip CodeMirror dispatch
    let valid_locations = []

    for (let loc of raw_locations) {
      if (
        loc &&
        (typeof loc.start === `number`) &&
        (typeof loc.end === `number`) &&
        (loc.start >= 0) &&
        (loc.end > loc.start) &&
        (loc.end <= doc_length)
      ) {
        valid_locations.push(loc)
      }
    }

    valid_locations.sort((a, b) => (a.start - b.start) || (a.end - b.end))
    let locations = []
    let sig_parts = []
    let prev_start = -1
    let prev_end = -1

    for (let loc of valid_locations) {
      if ((loc.start === prev_start) && (loc.end === prev_end)) {
        continue
      }

      prev_start = loc.start
      prev_end = loc.end
      locations.push(loc)
      sig_parts.push(`${loc.start}:${loc.end}`)
    }

    let signature = sig_parts.join(`,`)

    if (signature === App.last_mirror_signature) {
      return
    }

    App.last_mirror_signature = signature

    App.editor.dispatch({
      effects: App.set_highlight.of(locations),
    })
  }, [0, 0])

  // Throttle the Drawer's rAF loop (which runs queryArc + our callback every frame).
  // Each query only looks back 0.1 cycles, so at fast tempos the interval shrinks to
  // stay under 0.08 cycles and no onsets fall into the skipped frames.
  let framer = App.drawer.framer
  let on_frame = framer.onFrame

  framer.onFrame = (time) => {
    let elapsed = time - App.mirror_last_frame_ts
    let cps = App.scheduler?.cps || 1
    let interval = Math.min(App.mirror_frame_interval, 80 / cps)

    if (App.mirror_last_frame_ts && (elapsed >= 0) && (elapsed < (interval - 1))) {
      return
    }

    App.mirror_last_frame_ts = time
    on_frame(time)
  }
}

App.setup_strudel_mirror = () => {
  App.set_highlight = StateEffect.define()

  App.highlight_extension = StateField.define({
    create() {
      return Decoration.none
    },
    update(decorations, transaction) {
      decorations = decorations.map(transaction.changes)

      for (let effect of transaction.effects) {
        if (effect.is(App.set_highlight)) {
          let doc_length = transaction.newDoc.length

          if (doc_length === 0) {
            return Decoration.none
          }

          let new_marks = effect.value
            .filter(loc => {
              // Ensure the highlight range is valid and non-empty within the document
              return loc && (loc.start >= 0) && (loc.end > loc.start) && (loc.end <= doc_length)
            })
            .map(loc => {
              return Decoration.mark({class: `sh-executing`}).range(loc.start, loc.end)
            })

          return Decoration.set(new_marks, true)
        }
      }

      return decorations
    },
    provide: field => EditorView.decorations.from(field),
  })
}

App.clean_mirror = () => {
  App.last_mirror_signature = ``

  if (App.editor) {
    App.editor.dispatch({
      effects: App.set_highlight.of([]),
    })
  }
}

App.toggle_mirror = () => {
  App.mirror_enabled = !App.mirror_enabled

  if (App.mirror_enabled) {
    if (App.is_playing()) {
      App.start_drawer()
    }
  }
  else {
    App.stop_drawer()
    App.clean_mirror()
  }

  App.stor_save_mirror()
}

App.start_drawer = () => {
  if (!App.mirror_enabled || !App.drawer) {
    return
  }

  if (!App.draw_started) {
    App.drawer.lastFrame = null
    App.drawer.visibleHaps = []
    App.mirror_last_frame_ts = 0
    App.drawer.start(App.scheduler)
    App.draw_started = true
  }
  else if (App.scheduler && App.scheduler.pattern) {
    App.drawer.invalidate(App.scheduler)
  }
}

App.stop_drawer = () => {
  if (App.drawer) {
    App.drawer.stop()
    App.drawer.lastFrame = null
    App.drawer.visibleHaps = []
  }

  App.draw_started = false
}