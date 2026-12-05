const { Particle } = require("scrollsdk/products/Particle.js")
const { AbstractParticleComponentParser } = require("scrollsdk/products/ParticleComponentFramework.node.js")
const { LocalStorageKeys } = require("./components/Types.js")

const decodeUrlComponent = (value) => {
  try {
    return decodeURIComponent(value)
  } catch (err) {
    return value
  }
}

const interpretDecodedHash = (decoded) => {
  const firstLine = decoded.split("\n", 1)[0]
  if (firstLine === "scroll") {
    const node = new Particle(decoded).getParticle("scroll")
    return { type: "scroll", text: node ? node.subparticlesToString() : "" }
  }
  if (decoded.startsWith("url ")) {
    return { type: "url", url: firstLine.slice(4) }
  }
  return { type: "verbatim", text: decoded }
}

const interpretQuery = (queryBody) => {
  if (queryBody.startsWith("scroll=")) {
    return { type: "scroll", text: new URLSearchParams(queryBody).get("scroll") ?? "" }
  }
  if (queryBody.startsWith("url=")) {
    return { type: "url", url: new URLSearchParams(queryBody).get("url") ?? "" }
  }
  return { type: "verbatim", text: decodeUrlComponent(queryBody) }
}

// Hash wins when both are present. Detects legacy scroll= / url= links tightly,
// otherwise the fragment is editor text verbatim.
const parseUrlPayload = (hash = "", search = "") => {
  const hashBody = hash.startsWith("#") ? hash.slice(1) : hash
  if (hashBody !== "") return interpretDecodedHash(decodeUrlComponent(hashBody))
  const queryBody = search.startsWith("?") ? search.slice(1) : search
  if (queryBody !== "") return interpretQuery(queryBody)
  return { type: "empty" }
}

const DEFAULT_PROGRAM = String.raw`title Write once. Watch it come alive.
printTitle
theme prestige
tableSearch

Scroll is a language for scientists of all ages. This whole page is a Scroll document — change a word or a number on the left, and the preview updates as you type.

# Edit a number. The chart moves.

Scroll's own shipping history, counted from the official release notes.^releases
 https://scroll.surf/releaseNotes.html official release notes.

datatable
 barchart
  title Scroll releases per year
  subtitle Try changing 388 to 100.
  caption Through version 180.3.0 (December 1, 2026).
  x year
  y releases
  width 600
  height 280
 printTable
 data
  year releases
  2021 55
  2022 90
  2023 94
  2024 388
  2025 70
  2026 7

***

thinColumns 2

## Links come after the words
_Edit the URL._
You put the URL _after_ the sentence, like this.
 https://scroll.surf this.

## Math, when you need it
_Edit the formula._
katex
 e^{i\pi} + 1 = 0

***

## A code block is just text
_Edit this snippet._
code
 title Hello from Scroll
 printTitle

counter 2.5 ideas per second

expander Open me, then change anything on the left.
That's the hook. Prose, data, charts, math, and code live in one plain-text file.

? Why do people get hooked?
- It stays _plain text_, so it lasts
- Data and words live together
- The language grows when you do

# Now make it yours.

Edit this page. Then copy the share link in the header — that URL is the document you just wrote, ready to send.

^releases Counted from dated release headings in the Scroll release notes. 2026 is a partial year.

css
 .dt-info, .dt-buttons { display: none; }
 [id^="plot"] svg rect { fill: #1c1917; }
`

class BrowserGlue extends AbstractParticleComponentParser {
  getFromLocalStorage() {
    return localStorage.getItem(LocalStorageKeys.scroll)
  }

  async fetchText(url) {
    const result = await fetch(url)
    return result.text()
  }

  async fetchCode() {
    const payload = parseUrlPayload(window.location.hash, window.location.search)
    let code = ""
    if (payload.type === "url") code = await this.fetchText(payload.url)
    else if (payload.type === "scroll" || payload.type === "verbatim") code = payload.text
    else {
      const localStorageCode = this.getFromLocalStorage()
      if (localStorageCode) return localStorageCode
      return DEFAULT_PROGRAM
    }

    history.replaceState("", document.title, window.location.pathname + "#" + encodeURIComponent(code))
    return code
  }

  async init(parsersCode) {
    const scrollCode = await this.fetchCode()

    window.app = await EditorApp.setupApp(scrollCode, parsersCode, window.innerWidth, window.innerHeight)
    window.app.start()
    return window.app
  }
}

module.exports = { BrowserGlue, parseUrlPayload, decodeUrlComponent }
