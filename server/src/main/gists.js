// Strudel's evalScope copies its exports onto globalThis, and @strudel/pattern
// exports an `open` signal that replaces window.open once audio starts.
// Keep the browser's own version from bundle load time.
App.native_window_open = window.open.bind(window)

App.github_login = () => {
  // 1. Open the auth route in a small popup window
  let width = 600
  let height = 700
  let left = (window.innerWidth - width) / 2
  let top = (window.innerHeight - height) / 2

  App.native_window_open(
    `/github/login`,
    `GitHub Auth`,
    `width=${width},height=${height},top=${top},left=${left}`,
  )

  // 2. Listen for a message from that popup.
  // Replace any listener left over from a popup that was closed before
  // finishing, so retries don't stack listeners.
  if (App.github_message_listener) {
    window.removeEventListener(`message`, App.github_message_listener)
  }

  App.github_message_listener = (event) => {
    // Security check: ensure the message comes from your own domain
    if (event.origin !== window.location.origin) {
      return
    }

    if (event.data === `github_authorized`) {
      console.log(`GitHub Auth successful`)
      App.github_connected = true
      window.removeEventListener(`message`, App.github_message_listener)
      App.github_message_listener = undefined
    }
  }

  window.addEventListener(`message`, App.github_message_listener)
}

// Upload a snapshot as a private gist and show its share URL.
// Never throws: network and server errors are logged and return null.
App.save_gist = async (content, filename) => {
  let payload = {filename, content}
  let response

  try {
    response = await fetch(`/github/create_gist`, {
      method: `POST`,
      headers: {
        "Content-Type": `application/json`,
      },
      body: JSON.stringify(payload),
    })
  }
  catch (err) {
    console.error(`Error saving gist:`, err)
    return null
  }

  // Error pages may be HTML instead of JSON, so parse defensively
  let data = await response.json().catch(() => null)

  if (response.ok && data && data.raw_url) {
    console.log(`Gist created:`, data.raw_url)
    App.show_gist_url(data.raw_url)
    return data.raw_url
  }

  console.error(`Error saving gist:`, response.status, data)

  // The session expired or never existed, so stop uploading until reconnected
  if (response.status === 401) {
    App.github_connected = false
  }

  return null
}

App.show_gist_url = (url) => {
  let site_origin = window.location.origin
  let title_query = ``

  if (App.beat_title) {
    title_query = `&title=${encodeURIComponent(App.beat_title)}`
  }

  let encoded_url = encodeURIComponent(url)
  App.show_alert(`${site_origin}?url=${encoded_url}${title_query}`)
}