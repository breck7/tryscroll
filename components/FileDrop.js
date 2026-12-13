const { importDroppedFiles, FileKinds } = require("./FileImport.js")

// Page-wide drag and drop. The overlay is deliberately created once and then
// toggled with a class so drag events stay cheap. Preview iframes forward their
// file drops to us (see Showcase.js) so "anywhere" really means anywhere.
class FileDropController {
  constructor(app) {
    this.app = app
    this._hideTimer = null
    this._toastTimer = null
    this._importToken = 0
  }

  install() {
    if (this.app.isNodeJs() || typeof document === "undefined" || this.installed) return
    this.installed = true
    this._buildElements()
    this._onWindowDragEnter = (event) => this._handleDragEnter(event)
    this._onWindowDragOver = (event) => this._handleDragOver(event)
    this._onWindowDragLeave = (event) => this._handleDragLeave(event)
    this._onWindowDrop = (event) => this._handleDrop(event)
    this._onMessage = (event) => this._handleMessage(event)
    this._onPaste = (event) => this._handlePaste(event)

    window.addEventListener("dragenter", this._onWindowDragEnter, true)
    window.addEventListener("dragover", this._onWindowDragOver, true)
    window.addEventListener("dragleave", this._onWindowDragLeave, true)
    window.addEventListener("drop", this._onWindowDrop, true)
    window.addEventListener("message", this._onMessage)
    window.addEventListener("paste", this._onPaste, true)

    this.overlay.addEventListener("dragover", (event) => {
      if (!this._hasFiles(event)) return
      event.preventDefault()
      this._setDropEffect(event)
    })
    this.overlay.addEventListener("drop", this._onWindowDrop)
    this.overlay.addEventListener("dragleave", this._onWindowDragLeave)
  }

  _buildElements() {
    this.overlay = document.createElement("div")
    this.overlay.className = "FileDropOverlay"
    this.overlay.innerHTML = `<div class="FileDropOverlay-card">
  <div class="FileDropOverlay-icon">⤓</div>
  <div class="FileDropOverlay-title">Drop to open</div>
  <div class="FileDropOverlay-subtitle">Scroll, data, HTML, CSS, JS, text, code, or any other file</div>
</div>`
    document.body.appendChild(this.overlay)

    this.toast = document.createElement("div")
    this.toast.className = "FileDropToast"
    this.toast.setAttribute("role", "status")
    this.toast.setAttribute("aria-live", "polite")
    document.body.appendChild(this.toast)
  }

  _hasFiles(event) {
    const types = event && event.dataTransfer && event.dataTransfer.types
    if (!types) return false
    return Array.from(types).includes("Files")
  }

  _setDropEffect(event) {
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"
  }

  _handleDragEnter(event) {
    if (!this._hasFiles(event)) return
    event.preventDefault()
    this._setDropEffect(event)
    this._cancelHide()
    this._showOverlay()
  }

  _handleDragOver(event) {
    if (!this._hasFiles(event)) return
    event.preventDefault()
    this._setDropEffect(event)
    this._cancelHide()
    this._showOverlay()
  }

  _handleDragLeave(event) {
    if (!this.overlay.classList.contains("is-active") && !this._hasFiles(event)) return
    // Leave the overlay up for a beat. Moving between child elements fires
    // dragleave/dragenter pairs and we do not want it to flicker.
    clearTimeout(this._hideTimer)
    this._hideTimer = setTimeout(() => this._hideOverlay(), 150)
  }

  _handleDrop(event) {
    const files = event && event.dataTransfer && event.dataTransfer.files
    if (!files || !files.length) return
    event.preventDefault()
    this._cancelHide()
    this._hideOverlay()
    this._importFiles(files)
  }

  // Pasting onto the page works like dropping a file. Pasted files (images,
  // copied files) always go through the drop importer. Pasted text does too,
  // unless you're pasting into the editor or another text field, where a
  // normal paste is what you want.
  _handlePaste(event) {
    const clipboard = event && event.clipboardData
    if (!clipboard) return
    const files = Array.from(clipboard.files || []).filter(Boolean)
    if (files.length) {
      event.preventDefault()
      this._importFiles(files.map((file, index) => this._namePastedFile(file, index)))
      return
    }
    if (this._isEditableTarget(event.target)) return
    const text = clipboard.getData("text/plain")
    if (!text || !text.trim()) return
    event.preventDefault()
    this._importFiles([pastedTextToFile(text)])
  }

  _isEditableTarget(target) {
    if (!target || typeof target.closest !== "function") return false
    return Boolean(target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true'], .CodeMirror"))
  }

  // Screenshots come off the clipboard as "image.png" with no useful name.
  _namePastedFile(file, index) {
    if (file.name && file.name !== "image.png") return file
    const ext = (file.type && file.type.split("/")[1]) || "bin"
    const name = `pasted${index ? index + 1 : ""}.${ext.replace("jpeg", "jpg").replace(/\+.*/, "")}`
    try {
      return new File([file], name, { type: file.type })
    } catch (err) {
      return file
    }
  }

  _handleMessage(event) {
    const data = event && event.data
    if (!data || typeof data !== "object") return
    if (data.type === "tryscroll-drop-drag") {
      if (data.active) {
        this._cancelHide()
        this._showOverlay()
      } else {
        this._handleDragLeave({ dataTransfer: { types: ["Files"] } })
      }
    } else if (data.type === "tryscroll-drop-files") {
      this._cancelHide()
      this._hideOverlay()
      this._importFiles(data.files)
    }
  }

  async _importFiles(fileList) {
    const files = Array.from(fileList || []).filter(Boolean)
    if (!files.length) return

    const token = ++this._importToken
    const label = files.length === 1 ? files[0].name : `${files.length} files`
    this._showToast(`Reading ${label}…`, { duration: 10000 })

    let imported
    try {
      imported = await importDroppedFiles(files, {
        storage: this._storage(),
        getBased64Codec: () => this.app.scrollFileEditor.getBased64Codec(),
      })
    } catch (err) {
      console.error(err)
      if (token === this._importToken) this._showToast("Could not read that file.", { error: true })
      return
    }

    if (token !== this._importToken) return
    try {
      await this.app.pasteCodeCommand(imported.scroll)
    } catch (err) {
      console.error(err)
      if (token === this._importToken) this._showToast("Could not open that file in the editor.", { error: true })
      return
    }
    const summary = imported.results.map((result) => this._summaryFor(result)).join(" · ")
    if (imported.warnings.length) {
      imported.warnings.forEach((warning) => console.warn(warning))
      this._showToast(`${summary} · ${imported.warnings.join(" · ")}`, { error: true, duration: 7000 })
    } else this._showToast(summary || `Loaded ${label}.`)
  }

  _summaryFor(result) {
    if (result.kind === FileKinds.data) {
      return result.datasets && result.datasets.length
        ? `${result.name}: stored locally, with a scatter plot and table`
        : `${result.name}: scatter plot and table`
    }
    if (result.kind === FileKinds.scroll) return `${result.name}: loaded into the editor`
    if (result.kind === FileKinds.text) return `${result.name}: loaded as text`
    if (result.kind === FileKinds.binary) {
      if (result.based64) return `${result.name}: loaded as Based64`
      if (result.localFile)
        return `${result.name}: ${result.stored ? "stored locally with a download card" : "could not fit in local storage"}`
      return `${result.name}: binary file`
    }
    if (result.kind === FileKinds.html) return `${result.name}: HTML block`
    if (result.kind === FileKinds.css) return `${result.name}: CSS block`
    if (result.kind === FileKinds.javascript) return `${result.name}: JS block`
    return `${result.name}: code block`
  }

  _storage() {
    try {
      return typeof localStorage !== "undefined" ? localStorage : null
    } catch (err) {
      return null
    }
  }

  _showOverlay() {
    this.overlay.classList.add("is-active")
  }

  _hideOverlay() {
    this.overlay.classList.remove("is-active")
  }

  _cancelHide() {
    clearTimeout(this._hideTimer)
    this._hideTimer = null
  }

  _showToast(message, options = {}) {
    if (!this.toast) return
    clearTimeout(this._toastTimer)
    this.toast.textContent = message
    this.toast.classList.toggle("is-error", Boolean(options.error))
    this.toast.classList.add("is-active")
    this._toastTimer = setTimeout(() => this.toast.classList.remove("is-active"), options.duration || 4500)
  }
}

// Guess what kind of text was pasted so the importer treats it like the
// matching dropped file.
const sniffPastedText = (text) => {
  const trimmed = text.trim()
  if (/^[\[{]/.test(trimmed)) {
    try {
      JSON.parse(trimmed)
      return "json"
    } catch (err) {}
  }
  const lines = trimmed.split(/\r?\n/).filter((line) => line.trim())
  if (lines.length >= 2) {
    const sameCount = (sep) => {
      const count = lines[0].split(sep).length
      return count > 1 && lines.every((line) => line.split(sep).length === count)
    }
    if (sameCount("\t")) return "tsv"
    if (sameCount(",")) return "csv"
  }
  return "txt"
}

const pastedTextToFile = (text) => {
  const ext = sniffPastedText(text)
  const types = { json: "application/json", tsv: "text/tab-separated-values", csv: "text/csv", txt: "text/plain" }
  return new File([text], `pasted.${ext}`, { type: types[ext] })
}

module.exports = { FileDropController, sniffPastedText }
