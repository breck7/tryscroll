


class BottomBarComponent extends AbstractParticleComponentParser {
  createParserPool() {
    return new Particle.ParserPool(undefined, {})
  }
}

window.BottomBarComponent = BottomBarComponent





class CodeMirrorShim {
  setSize() {}
  setValue(value) {
    this.value = value
  }
  getValue() {
    return this.value
  }
}

class CodeEditorComponent extends AbstractParticleComponentParser {
  toStumpCode() {
    return `div
 class ${CodeEditorComponent.name}
 style width:${this.width}px;
 textarea
  id EditorTextarea
 div &nbsp;
  id codeErrorsConsole`
  }

  createParserPool() {
    return new Particle.ParserPool(undefined, {
      value: Particle,
    })
  }

  get codeMirrorValue() {
    return this.codeMirrorInstance.getValue()
  }

  codeWidgets = []

  async _onCodeKeyUp() {
    const { willowBrowser } = this
    const code = this.codeMirrorValue
    if (this._code === code) return
    this._code = code
    const root = this.root
    root.updateLocalStorage(code)
    await root.buildMainProgram()
    const errs = root.mainProgram.getAllErrors()

    let errMessage = "&nbsp;"
    const errorCount = errs.length

    if (errorCount) {
      const plural = errorCount > 1 ? "s" : ""
      errMessage = `<div style="color:red;">${errorCount} error${plural}:</div>
${errs.map((err, index) => `${index}. ${err}`).join("<br>")}`
    }

    willowBrowser.setHtmlOfElementWithIdHack("codeErrorsConsole", errMessage)

    const cursor = this.codeMirrorInstance.getCursor()

    // todo: what if 2 errors?
    this.codeMirrorInstance.operation(() => {
      this.codeWidgets.forEach((widget) => this.codeMirrorInstance.removeLineWidget(widget))
      this.codeWidgets.length = 0

      errs
        .filter((err) => !err.isBlankLineError())
        .filter((err) => !err.isCursorOnAtom(cursor.line, cursor.ch))
        .slice(0, 1) // Only show 1 error at a time. Otherwise UX is not fun.
        .forEach((err) => {
          const el = err.getCodeMirrorLineWidgetElement(() => {
            this.codeMirrorInstance.setValue(root.mainProgram.asString)
            this._onCodeKeyUp()
          })
          this.codeWidgets.push(
            this.codeMirrorInstance.addLineWidget(err.lineNumber - 1, el, { coverGutter: false, noHScroll: false }),
          )
        })
      const info = this.codeMirrorInstance.getScrollInfo()
      const after = this.codeMirrorInstance.charCoords({ line: cursor.line + 1, ch: 0 }, "local").top
      if (info.top + info.clientHeight < after) this.codeMirrorInstance.scrollTo(null, after - info.clientHeight + 3)
    })

    clearTimeout(this._timeout)
    this._timeout = setTimeout(async () => {
      await this.root.loadNewDoc(this._code)
    }, 20)
  }

  get bufferValue() {
    return this.codeMirrorInstance ? this.codeMirrorValue : this.getParticle("value").subparticlesToString()
  }

  async particleComponentDidMount() {
    this._initCodeMirror()
    this._updateCodeMirror()
    super.particleComponentDidMount()
  }

  async particleComponentDidUpdate() {
    this._updateCodeMirror()
    super.particleComponentDidUpdate()
  }

  renderAndGetRenderReport(stumpParticle, index) {
    if (!this.isMounted()) return super.renderAndGetRenderReport(stumpParticle, index)
    this.setSize()
    return ""
  }

  setCodeMirrorValue(value) {
    this.codeMirrorInstance.setValue(value)
    this._code = value
  }

  _initCodeMirror() {
    if (this.isNodeJs()) return (this.codeMirrorInstance = new CodeMirrorShim())
    this.codeMirrorInstance = new ParsersCodeMirrorMode(
      "custom",
      () => this.root.scrollFileEditor.getParsedProgramForCodeMirror(this.codeMirrorInstance.getValue()),
      CodeMirror,
    )
      .register()
      .fromTextAreaWithAutocomplete(document.getElementById("EditorTextarea"), {
        lineWrapping: true,
        lineNumbers: false,
      })
    this.codeMirrorInstance.on("keyup", () => this._onCodeKeyUp())
    this.setSize()
  }

  get width() {
    return parseInt(this.getAtom(1))
  }

  get chromeHeight() {
    return parseInt(this.getAtom(2))
  }

  setSize() {
    if (this.isNodeJs() || !this.codeMirrorInstance) return
    const narrow = typeof document !== "undefined" && document.documentElement.classList.contains("is-narrow")
    const topBarHidden = typeof document !== "undefined" && document.documentElement.classList.contains("topbar-hidden")
    const top = document.querySelector(".TopBarComponent")
    const chrome = topBarHidden ? 0 : top ? top.offsetHeight : this.chromeHeight
    const width = narrow ? window.innerWidth : this.width
    const height = Math.max(120, window.innerHeight - chrome)
    this.codeMirrorInstance.setSize(width, height)
    if (this.codeMirrorInstance.setOption) this.codeMirrorInstance.setOption("lineWrapping", true)
  }

  _updateCodeMirror() {
    this.setCodeMirrorValue(this.getParticle("value").subparticlesToString())
  }
}

window.CodeEditorComponent = CodeEditorComponent


// prettier-ignore













class githubTriangleComponent extends AbstractParticleComponentParser {
  githubLink = `https://github.com/breck7/tryscroll`
  toHakonCode() {
    return `.AbstractGithubTriangleComponent
 display block
 position absolute
 top 0
 right 0
 z-index 3`
  }
  toStumpCode() {
    return `a
 class AbstractGithubTriangleComponent
 href ${this.githubLink}
 target _blank
 img
  height 40px
  src public/github-fork.svg`
  }
}

class ErrorParticle extends AbstractParticleComponentParser {
  _isErrorParser() {
    return true
  }
  toStumpCode() {
    console.error(`Warning: EditorApp does not have a Parser for "${this.getLine()}"`)
    return `span
 style display: none;`
  }
}

let _defaultSeed = Date.now()
const newSeed = () => {
  _defaultSeed++
  return _defaultSeed
}

class EditorApp extends AbstractParticleComponentParser {
  createParserPool() {
    return new Particle.ParserPool(ErrorParticle, {
      TopBarComponent,
      githubTriangleComponent,
      CodeEditorComponent,
      ParticleComponentFrameworkDebuggerComponent,
      BottomBarComponent,
      EditorHandleComponent,
      ShowcaseComponent,
      TopBarRevealComponent,
    })
  }

  verbose = true

  get leftStartPosition() {
    return this.editor.width
  }

  get mainOutput() {
    return this.scrollFileEditor.mainOutput
  }

  get mainProgram() {
    return this.scrollFileEditor.mainProgram
  }

  get editor() {
    return this.getParticle(CodeEditorComponent.name)
  }

  get bufferValue() {
    return this.editor.bufferValue
  }

  async loadNewDoc(bufferValue) {
    this.renderAndGetRenderReport()
    this.updateLocalStorage(bufferValue)
    await this.scrollFileEditor.buildMainProgram()
    this.refreshHtml()
  }

  async buildMainProgram() {
    await this.scrollFileEditor.buildMainProgram()
  }

  // todo: cleanup
  async pasteCodeCommand(bufferValue) {
    this.editor.setCodeMirrorValue(bufferValue)
    await this.loadNewDoc(bufferValue)
  }

  async formatScrollCommand() {
    const bufferValue = await this.scrollFileEditor.getFormatted()
    this.editor.setCodeMirrorValue(bufferValue)
    await this.loadNewDoc(bufferValue)
    await this.scrollFileEditor.buildMainProgram()
  }

  updateLocalStorage(bufferValue) {
    if (this.isNodeJs()) return // todo: tcf should shim this
    localStorage.setItem(LocalStorageKeys.scroll, bufferValue)
    this.scheduleUrlSync()
    console.log("Local storage updated...")
  }

  scheduleUrlSync() {
    if (this.isNodeJs()) return
    clearTimeout(this._urlSyncTimer)
    this._urlSyncTimer = setTimeout(() => this.syncUrl(), 400)
  }

  syncUrl() {
    if (this.isNodeJs() || typeof history === "undefined") return
    const next = window.location.pathname + this.urlHash
    if (next === window.location.pathname + window.location.hash) return
    try {
      history.replaceState("", document.title, next)
    } catch (err) {
      console.warn("Could not update the URL", err)
    }
  }

  get fileName() {
    return "tryscroll.scroll"
  }

  async initScrollFileEditor(parsersCode) {
    this.scrollFileEditor = new ScrollFileEditor(parsersCode, this)
    await this.scrollFileEditor.init()
  }

  refreshHtml() {
    this.getParticle(`${ShowcaseComponent.name}`).refresh()
    // todo: rehighlight?
  }

  async start() {
    const { willowBrowser } = this
    this._bindParticleComponentFrameworkCommandListenersOnBody()
    this.applyEditorVisibility()
    this.applyTopBarVisibility()
    this.renderAndGetRenderReport(willowBrowser.getBodyStumpParticle())

    if (!this.isNodeJs()) {
      this.fileDrop = new FileDropController(this)
      this.fileDrop.install()
    }

    const keyboardShortcuts = this._getKeyboardShortcuts()
    Object.keys(keyboardShortcuts).forEach((key) => {
      willowBrowser.getMousetrap().bind(key, function (evt) {
        keyboardShortcuts[key]()
        // todo: handle the below when we need to
        if (evt.preventDefault) evt.preventDefault()
        return false
      })
    })

    this.willowBrowser.setResizeEndHandler(() => this.syncLayout())
    if (typeof window !== "undefined") {
      window.addEventListener("resize", () => this.syncLayout())
      this.syncLayout()
      requestAnimationFrame(() => this.syncLayout())
      setTimeout(() => this.syncLayout(), 50)
    }

    await this.buildMainProgram()
    this.applyTheme()
    this.applyEditorVisibility()
    this.applyTopBarVisibility()
    this.syncUrl()
    // todo: rehighlight?
  }

  get theme() {
    if (typeof localStorage === "undefined") return "light"
    return localStorage.getItem(LocalStorageKeys.theme) === "dark" ? "dark" : "light"
  }

  applyTheme() {
    if (this.isNodeJs() || typeof document === "undefined") return
    const dark = this.theme === "dark"
    document.documentElement.classList.toggle("theme-dark", dark)
    const btn = document.querySelector(".ThemeToggle")
    if (btn) {
      btn.textContent = dark ? "☀" : "☾"
      const label = dark ? "Switch to light theme" : "Switch to dark theme"
      btn.title = label
      btn.setAttribute("aria-label", label)
      btn.setAttribute("aria-pressed", dark ? "true" : "false")
    }
  }

  toggleThemeCommand() {
    if (this.isNodeJs() || typeof localStorage === "undefined") return
    localStorage.setItem(LocalStorageKeys.theme, this.theme === "dark" ? "light" : "dark")
    this.applyTheme()
  }

  get editorVisible() {
    if (typeof localStorage === "undefined") return true
    return localStorage.getItem(LocalStorageKeys.editorVisible) !== "hidden"
  }

  applyEditorVisibility() {
    if (this.isNodeJs() || typeof document === "undefined") return
    const visible = this.editorVisible
    document.documentElement.classList.toggle("editor-hidden", !visible)
    const btn = document.querySelector(".EditorToggle")
    if (btn) {
      btn.textContent = visible ? "Hide editor" : "Show editor"
      const label = visible ? "Hide the editor (e)" : "Show the editor (e)"
      btn.title = label
      btn.setAttribute("aria-label", label)
      btn.setAttribute("aria-pressed", visible ? "true" : "false")
    }
  }

  toggleEditorCommand() {
    if (this.isNodeJs() || typeof localStorage === "undefined") return
    localStorage.setItem(LocalStorageKeys.editorVisible, this.editorVisible ? "hidden" : "visible")
    this.applyEditorVisibility()
    if (this.editorVisible) this.syncLayout()
  }

  get topBarVisible() {
    if (typeof localStorage === "undefined") return true
    return localStorage.getItem(LocalStorageKeys.topBarVisible) !== "hidden"
  }

  applyTopBarVisibility() {
    if (this.isNodeJs() || typeof document === "undefined") return
    const visible = this.topBarVisible
    document.documentElement.classList.toggle("topbar-hidden", !visible)
    if (!visible) document.documentElement.style.setProperty("--topBarHeight", "0px")
    const btn = document.querySelector(".TopBarToggle")
    if (btn) {
      const label = visible ? "Hide the top bar (t)" : "Show the top bar (t)"
      btn.title = label
      btn.setAttribute("aria-label", label)
      btn.setAttribute("aria-pressed", visible ? "true" : "false")
    }
  }

  toggleTopBarCommand() {
    if (this.isNodeJs() || typeof localStorage === "undefined") return
    localStorage.setItem(LocalStorageKeys.topBarVisible, this.topBarVisible ? "hidden" : "visible")
    this.applyTopBarVisibility()
    this.syncLayout()
  }

  log(message) {
    if (this.verbose) console.log(message)
  }

  get urlHash() {
    return "#" + encodeURIComponent(this.bufferValue ?? "")
  }

  _getKeyboardShortcuts() {
    return {
      d: () => this.toggleParticleComponentFrameworkDebuggerCommand(),
      w: () => this.resizeEditorCommand(),
      e: () => this.toggleEditorCommand(),
      t: () => this.toggleTopBarCommand(),
    }
  }

  get isNarrow() {
    return typeof window !== "undefined" && window.innerWidth < 720
  }

  get maxEditorWidth() {
    const width = typeof window !== "undefined" ? window.innerWidth : this.windowWidth || 1000
    return Math.max(SIZES.EDITOR_MIN_WIDTH, width - SIZES.EDITOR_MIN_WIDTH)
  }

  clampEditorWidth(size) {
    const width = Number(size)
    const fallback = typeof window !== "undefined" ? Math.floor(window.innerWidth / 2) : SIZES.EDITOR_WIDTH
    const n = Number.isFinite(width) ? width : fallback
    return Math.round(Math.min(this.maxEditorWidth, Math.max(SIZES.EDITOR_MIN_WIDTH, n)))
  }

  measureChrome() {
    if (this.isNodeJs()) return
    if (!this.topBarVisible) {
      document.documentElement.style.setProperty("--topBarHeight", "0px")
      return
    }
    const top = document.querySelector(".TopBarComponent")
    const topH = top ? top.offsetHeight : SIZES.TOP_BAR_HEIGHT
    document.documentElement.style.setProperty("--topBarHeight", topH + "px")
  }

  applyEditorWidth(width) {
    if (this.isNodeJs()) return
    this.measureChrome()
    const editorEl = document.querySelector(".CodeEditorComponent")
    const handle = document.querySelector(".EditorHandleComponent")
    const showcase = document.querySelector(".ShowcaseComponent")
    if (editorEl) editorEl.style.width = width + "px"
    if (handle) handle.style.left = width + "px"
    if (showcase) showcase.style.left = width + "px"
    this.editor.setSize()
  }

  setViewMode(mode) {
    if (this.isNodeJs()) return
    this.viewMode = mode === "preview" ? "preview" : "editor"
    document.documentElement.classList.toggle("show-preview", this.viewMode === "preview")
    document.documentElement.classList.toggle("show-editor", this.viewMode === "editor")
    if (this.viewMode === "preview") this.refreshHtml()
    this.editor.setSize()
  }

  syncLayout() {
    if (this.isNodeJs()) return
    const narrow = this.isNarrow
    document.documentElement.classList.toggle("is-narrow", narrow)
    document.body.classList.toggle("is-narrow", narrow)
    this.measureChrome()
    if (narrow) {
      if (!this.viewMode) this.setViewMode("preview")
      else this.setViewMode(this.viewMode)
    } else {
      document.documentElement.classList.remove("show-preview", "show-editor")
      this.applyEditorVisibility()
      if (this.editorVisible) {
        const width = this.clampEditorWidth(this.editor.width)
        this.editor.setAtom(1, width)
        this.applyEditorWidth(width)
      }
    }
    this.measureChrome()
    this.editor.setSize()
  }

  resizeEditorCommand(newSize = typeof window !== "undefined" ? Math.floor(window.innerWidth / 2) : SIZES.EDITOR_WIDTH, opts = {}) {
    const width = this.clampEditorWidth(newSize)
    this.editor.setAtom(1, width)
    if (!this.isNodeJs()) {
      if (!opts.live) localStorage.setItem(LocalStorageKeys.editorStartWidth, String(width))
      this.applyEditorWidth(width)
    } else this.renderAndGetRenderReport()
  }
}

const SIZES = {}

SIZES.BOARD_MARGIN = 0
SIZES.TOP_BAR_HEIGHT = 44
SIZES.BOTTOM_BAR_HEIGHT = 0
SIZES.CHROME_HEIGHT = SIZES.TOP_BAR_HEIGHT + SIZES.BOTTOM_BAR_HEIGHT
SIZES.TITLE_HEIGHT = 20
SIZES.EDITOR_MIN_WIDTH = 160

SIZES.EDITOR_WIDTH = Math.floor(typeof window !== "undefined" ? window.innerWidth / 2 : 400)
SIZES.RIGHT_BAR_WIDTH = 30

EditorApp.setupApp = async (bufferValue, parsersCode, windowWidth = 1000, windowHeight = 1000) => {
  let editorStartWidth = SIZES.EDITOR_WIDTH
  if (typeof localStorage !== "undefined") {
    const saved = parseInt(localStorage.getItem(LocalStorageKeys.editorStartWidth), 10)
    if (Number.isFinite(saved)) editorStartWidth = saved
  }
  if (typeof window !== "undefined") {
    const min = SIZES.EDITOR_MIN_WIDTH
    const max = Math.max(min, window.innerWidth - min)
    editorStartWidth = Math.round(Math.min(max, Math.max(min, editorStartWidth)))
  }
  const startState = new Particle(`${githubTriangleComponent.name}
${TopBarComponent.name}
 ${BrandComponent.name}
 ${ViewToggleComponent.name}
 ${ExportComponent.name}
 ${EditorToggleComponent.name}
 ${TopBarToggleComponent.name}
 ${ThemeToggleComponent.name}
${BottomBarComponent.name}
${CodeEditorComponent.name} ${editorStartWidth} ${SIZES.CHROME_HEIGHT}
 value
  ${bufferValue.replace(/\n/g, "\n  ")}
${EditorHandleComponent.name}
${ShowcaseComponent.name}
${TopBarRevealComponent.name}`)

  const app = new EditorApp(startState.asString)
  await app.initScrollFileEditor(parsersCode)
  app.windowWidth = windowWidth
  app.windowHeight = windowHeight
  return app
}

window.EditorApp = EditorApp




class EditorHandleComponent extends AbstractParticleComponentParser {
  get left() {
    return this.root.editor.width
  }

  makeDraggable() {
    if (this.isNodeJs()) return

    const handle = this.getStumpParticle().getShadow().element
    if (handle.dataset.dragBound) return
    handle.dataset.dragBound = "1"
    handle.setAttribute("role", "separator")
    handle.setAttribute("aria-orientation", "vertical")
    handle.setAttribute("title", "Drag to resize. Double-click to reset.")

    const root = this.root
    let startX = 0
    let startWidth = 0
    let dragging = false

    const onMove = (event) => {
      if (!dragging) return
      root.resizeEditorCommand(startWidth + (event.clientX - startX), { live: true })
    }

    const onUp = (event) => {
      if (!dragging) return
      dragging = false
      document.body.classList.remove("is-resizing")
      try {
        handle.releasePointerCapture(event.pointerId)
      } catch (err) {}
      handle.removeEventListener("pointermove", onMove)
      handle.removeEventListener("pointerup", onUp)
      handle.removeEventListener("pointercancel", onUp)
      root.resizeEditorCommand(root.editor.width)
    }

    handle.addEventListener("pointerdown", (event) => {
      if (document.documentElement.classList.contains("is-narrow")) return
      if (document.documentElement.classList.contains("editor-hidden")) return
      if (event.pointerType === "mouse" && event.button !== 0) return
      event.preventDefault()
      dragging = true
      startX = event.clientX
      startWidth = root.editor.width
      document.body.classList.add("is-resizing")
      handle.setPointerCapture(event.pointerId)
      handle.addEventListener("pointermove", onMove)
      handle.addEventListener("pointerup", onUp)
      handle.addEventListener("pointercancel", onUp)
    })

    handle.addEventListener("dblclick", () => {
      if (document.documentElement.classList.contains("is-narrow")) return
      if (document.documentElement.classList.contains("editor-hidden")) return
      root.resizeEditorCommand(Math.floor(window.innerWidth / 2))
    })
  }

  particleComponentDidMount() {
    this.makeDraggable()
  }

  particleComponentDidUpdate() {
    this.makeDraggable()
  }

  toStumpCode() {
    return `div
 class ${EditorHandleComponent.name}
 style left:${this.left}px;`
  }

  getDependencies() {
    return [this.root.editor]
  }
}

window.EditorHandleComponent = EditorHandleComponent




class ExportComponent extends AbstractParticleComponentParser {
  toStumpCode() {
    return `div
 class ExportComponent
 a Format
  clickCommand formatScrollCommand
 span  | 
 a Tutorial
  target _blank
  href index.html#${encodeURIComponent("url https://scroll.surf/tutorial.scroll")}
 span  | 
 a Reset
  clickCommand resetCommand
 span  | 
 a Copy Output
  clickCommand copyOutputToClipboardCommand
 span  | 
 a Download Output
  clickCommand downloadOutputCommand`
  }

  resetCommand() {
    if (!confirm("Are you sure you want to reset?")) return
    localStorage.clear()
    window.location = window.location.pathname
  }

  copyOutputToClipboardCommand() {
    this.root.willowBrowser.copyTextToClipboard(this.root.mainOutput.content)
  }

  formatScrollCommand() {
    this.root.formatScrollCommand()
  }

  downloadOutputCommand() {
    const program = this.root.mainProgram
    let mainOutput = this.root.mainOutput
    const filename = program.permalink
    let type = "text/" + mainOutput.type
    this.root.willowBrowser.downloadFile(mainOutput.content, filename, type)
  }

  get app() {
    return this.root
  }
}

window.ExportComponent = ExportComponent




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

    window.addEventListener("dragenter", this._onWindowDragEnter, true)
    window.addEventListener("dragover", this._onWindowDragOver, true)
    window.addEventListener("dragleave", this._onWindowDragLeave, true)
    window.addEventListener("drop", this._onWindowDrop, true)
    window.addEventListener("message", this._onMessage)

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
      imported = await importDroppedFiles(files, { storage: this._storage() })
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
    if (result.kind === FileKinds.binary) return `${result.name}: loaded as Base64`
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

window.FileDropController = FileDropController


// Turns dropped files into Scroll documents.
//
// The importer is intentionally a small registry of pure-ish helpers rather
// than a pile of special cases in the drop handler. Each file becomes a
// `DroppedFile` object:
//
//   {
//     kind: "scroll" | "data" | "html" | "css" | "javascript" | "text" | "code" | "binary",
//     name: string,
//     body: string,        // Scroll snippet, or the whole document for direct kinds
//     direct: boolean,     // true when body is the complete document (scroll/txt)
//     datasets: [],        // localStorage records written for large tables
//     warnings: []
//   }
//
// `composeDocument` is the only place that knows how multiple files become one
// document. Everything else can evolve independently.



const FileKinds = {
  scroll: "scroll",
  data: "data",
  html: "html",
  css: "css",
  javascript: "javascript",
  text: "text",
  code: "code",
  binary: "binary",
}

// Data files at or below this size are embedded inline. Larger tables are
// written to localStorage and referenced with `datatable <key>`.
const MAX_INLINE_DATA_BYTES = 10 * 1024

const DATA_EXTENSIONS = new Set(["csv", "tsv", "psv", "ssv", "json"])
const HTML_EXTENSIONS = new Set(["html", "htm", "xhtml"])
const CSS_EXTENSIONS = new Set(["css"])
const JAVASCRIPT_EXTENSIONS = new Set(["js", "mjs", "cjs"])
const TEXT_EXTENSIONS = new Set(["txt", "text"])
const BINARY_EXTENSIONS = new Set([
  // images
  "avif",
  "bmp",
  "gif",
  "heic",
  "ico",
  "jpeg",
  "jpg",
  "png",
  "psd",
  "tif",
  "tiff",
  "webp",
  // audio
  "aac",
  "aiff",
  "flac",
  "m4a",
  "mp3",
  "oga",
  "ogg",
  "opus",
  "wav",
  // video
  "avi",
  "m4v",
  "mkv",
  "mov",
  "mp4",
  "mpeg",
  "mpg",
  "webm",
  // archives and packages
  "7z",
  "apk",
  "bz2",
  "gz",
  "ipa",
  "jar",
  "rar",
  "tar",
  "tgz",
  "xz",
  "zip",
  // documents
  "doc",
  "docx",
  "epub",
  "key",
  "numbers",
  "odp",
  "ods",
  "odt",
  "pages",
  "pdf",
  "ppt",
  "pptx",
  "xls",
  "xlsx",
  // fonts
  "eot",
  "otf",
  "ttf",
  "woff",
  "woff2",
  // executables / databases / everything else
  "bin",
  "class",
  "dat",
  "db",
  "dll",
  "dmg",
  "dylib",
  "exe",
  "iso",
  "msi",
  "o",
  "obj",
  "pkg",
  "pyc",
  "so",
  "sqlite",
  "wasm",
])

const extensionOf = (name = "") => {
  const clean = String(name).split(/[?#]/)[0]
  const index = clean.lastIndexOf(".")
  return index > 0 ? clean.slice(index + 1).toLowerCase() : ""
}

const baseNameOf = (name = "") => String(name).split(/[\\/]/).pop() || "untitled"

const byteLength = (text = "") => {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(text).length
  return String(text).length
}

const normalizeNewlines = (text = "") => String(text).replace(/\r\n?/g, "\n")

const safeFileName = (name = "data") => {
  const base = baseNameOf(name)
    .replace(/\.[^.]+$/, "")
    .replace(/[^A-Za-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40)
  return base || "data"
}

const hashString = (text = "") => {
  let hash = 5381
  for (let index = 0; index < text.length; index++) hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0
  return (hash >>> 0).toString(36)
}

const datasetPrefix = () =>
  typeof LocalStorageKeys !== "undefined" && LocalStorageKeys.datasetPrefix
    ? LocalStorageKeys.datasetPrefix
    : "tryscroll-data-"

const datasetKeyFor = (name, csv) => `${datasetPrefix()}${hashString(csv)}-${safeFileName(name)}.csv`

const saveDataset = (storage, name, csv) => {
  if (!storage) return null
  const key = datasetKeyFor(name, csv)
  try {
    storage.setItem(key, csv)
    return key
  } catch (err) {
    console.warn(`Could not store ${name} in localStorage`, err)
    return null
  }
}

// ---------------------------------------------------------------------------
// Reading

const readFileText = async (file) => {
  if (typeof file.text === "function") return await file.text()
  return await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ""))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(file)
  })
}

const readArrayBuffer = async (file) => {
  if (typeof file.arrayBuffer === "function") return await file.arrayBuffer()
  return await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(file)
  })
}

const decodeText = (bytes) => {
  if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8").decode(bytes)
  let binary = ""
  for (let index = 0; index < bytes.length; index++) binary += String.fromCharCode(bytes[index])
  return decodeURIComponent(escape(binary))
}

const bytesToBase64 = (bytes) => {
  let binary = ""
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(index, index + chunkSize))
  }
  return btoa(binary)
}

const looksBinary = (bytes) => {
  if (!bytes || !bytes.length) return false
  let controlCount = 0
  const sampleSize = Math.min(bytes.length, 8192)
  for (let index = 0; index < sampleSize; index++) {
    const byte = bytes[index]
    if (byte === 0) return true
    if (byte < 7 || (byte > 13 && byte < 32)) controlCount++
  }
  return controlCount / sampleSize > 0.1
}

// ---------------------------------------------------------------------------
// Delimited data

const detectDelimiter = (text, extension) => {
  const explicit = { csv: ",", tsv: "\t", psv: "|", ssv: " " }[extension]
  const firstLine = normalizeNewlines(text).split("\n", 1)[0] || ""
  if (explicit === " " && firstLine.includes(" ")) return " "
  if (explicit && explicit !== " " && firstLine.includes(explicit)) return explicit

  let best = explicit || ","
  let bestCount = -1
  const candidates = [",", "\t", "|", ";"]
  candidates.forEach((delimiter) => {
    const count = firstLine.split(delimiter).length - 1
    if (count > bestCount) {
      bestCount = count
      best = delimiter
    }
  })
  return bestCount > 0 ? best : best || ","
}

const parseDelimited = (text, delimiter) => {
  const newlineNormalized = normalizeNewlines(text)
  if (delimiter === " ") {
    return newlineNormalized
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length)
      .map((line) => line.split(/\s+/))
  }

  const rows = []
  let row = []
  let field = ""
  let inQuotes = false

  for (let index = 0; index < newlineNormalized.length; index++) {
    const character = newlineNormalized[index]
    if (inQuotes) {
      if (character === '"') {
        if (newlineNormalized[index + 1] === '"') {
          field += '"'
          index++
        } else inQuotes = false
      } else field += character
    } else if (character === '"') inQuotes = true
    else if (character === delimiter) {
      row.push(field)
      field = ""
    } else if (character === "\n") {
      row.push(field)
      rows.push(row)
      row = []
      field = ""
    } else field += character
  }

  if (field.length || row.length) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter((cells) => cells.some((cell) => String(cell).trim() !== ""))
}

const sanitizeHeader = (value, index) => {
  let header = String(value ?? "")
    .trim()
    .replace(/[^A-Za-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
  if (!header) header = `column${index + 1}`
  if (/^[0-9]/.test(header)) header = `c_${header}`
  return header
}

const makeUniqueHeaders = (rawHeaders, width) => {
  const headers = []
  const used = new Set()
  for (let index = 0; index < width; index++) {
    const base = sanitizeHeader(rawHeaders[index], index)
    let header = base
    let suffix = 2
    while (used.has(header)) header = `${base}_${suffix++}`
    used.add(header)
    headers.push(header)
  }
  return headers
}

const matrixToTable = (matrix) => {
  const rows = matrix.filter((cells) => cells.some((cell) => String(cell ?? "").trim() !== ""))
  if (!rows.length) return null
  const width = Math.max(...rows.map((cells) => cells.length))
  const headers = makeUniqueHeaders(rows[0], width)
  const objects = rows.slice(1).map((cells) => {
    const row = {}
    headers.forEach((header, index) => {
      row[header] = cells[index] === undefined ? "" : cells[index]
    })
    return row
  })
  if (!objects.length) return null
  return { headers, rows: objects }
}

const objectsToTable = (objects) => {
  if (!objects.length) return null
  const keyOrder = []
  objects.forEach((object) => {
    Object.keys(object).forEach((key) => {
      if (!keyOrder.includes(key)) keyOrder.push(key)
    })
  })
  if (!keyOrder.length) return null
  const matrix = [keyOrder, ...objects.map((object) => keyOrder.map((key) => object[key]))]
  return matrixToTable(matrix)
}

const rowsFromJson = (value) => {
  if (Array.isArray(value)) {
    if (!value.length) return []
    return value.map((item) => (item && typeof item === "object" && !Array.isArray(item) ? item : { value: item }))
  }
  if (value && typeof value === "object") {
    const arrayKey = Object.keys(value).find((key) => {
      const candidate = value[key]
      return (
        Array.isArray(candidate) &&
        candidate.length &&
        candidate.some((item) => item && typeof item === "object" && !Array.isArray(item))
      )
    })
    if (arrayKey) return rowsFromJson(value[arrayKey])
    return Object.keys(value).map((key) => ({ key, value: value[key] }))
  }
  return [{ value }]
}

const parseDataFile = (text, extension) => {
  if (extension === "json") {
    let value
    try {
      value = JSON.parse(text)
    } catch (err) {
      return null
    }
    return objectsToTable(rowsFromJson(value))
  }
  const delimiter = detectDelimiter(text, extension)
  return matrixToTable(parseDelimited(text, delimiter))
}

const csvEscape = (value) => {
  if (value === null || value === undefined) return ""
  const string = typeof value === "string" ? value : typeof value === "object" ? JSON.stringify(value) : String(value)
  if (/[",\n\r]/.test(string)) return `"${string.replace(/"/g, '""')}"`
  return string
}

const csvFromTable = (table) => {
  const lines = [table.headers.map(csvEscape).join(",")]
  table.rows.forEach((row) => lines.push(table.headers.map((header) => csvEscape(row[header])).join(",")))
  return lines.join("\n")
}

const isNumericValue = (value) => {
  if (value === null || value === undefined) return false
  if (typeof value === "number") return Number.isFinite(value)
  const string = String(value).trim()
  if (!string) return false
  return Number.isFinite(Number(string))
}

const isNumericColumn = (header, rows) => {
  let seen = 0
  for (const row of rows) {
    const value = row[header]
    if (value === null || value === undefined || String(value).trim() === "") continue
    seen++
    if (!isNumericValue(value)) return false
  }
  return seen > 0
}

const uniqueHeader = (base, headers) => {
  let header = base
  let suffix = 2
  while (headers.includes(header)) header = `${base}_${suffix++}`
  return header
}

const chooseAxes = (headers, rows) => {
  if (!headers.length) return null
  const numericColumns = headers.filter((header) => isNumericColumn(header, rows))
  if (numericColumns.length >= 2) return { x: numericColumns[0], y: numericColumns[1] }
  if (numericColumns.length === 1) {
    const numeric = numericColumns[0]
    return { x: headers.find((header) => header !== numeric) || numeric, y: numeric }
  }
  return { x: headers[0], y: headers[1] || headers[0] }
}

const plotLines = (axes) => {
  const lines = [" scatterplot"]
  if (axes) {
    lines.push(`  x ${axes.x}`)
    lines.push(`  y ${axes.y}`)
  }
  lines.push(" printTable")
  return lines
}

const inlineDataBlock = (csv, axes) => {
  const indentedCsv = csv.split("\n").map((line) => `  ${line}`).join("\n")
  return ["datatable", ...plotLines(axes), " data"].join("\n") + "\n" + indentedCsv
}

const storedDataBlock = (key, axes) =>
  [
    "// This large table lives in this browser's localStorage, so the URL stays small.",
    "datatable " + key,
    ...plotLines(axes),
  ].join("\n")

// ---------------------------------------------------------------------------
// Scroll snippets

const indentLines = (text, prefix = " ") => {
  const normalized = normalizeNewlines(text).replace(/\n$/, "")
  return normalized
    .split("\n")
    .map((line) => prefix + line)
    .join("\n")
}

const codeBlock = (header, text) => {
  const safeHeader = String(header || "code")
    .replace(/\s+/g, " ")
    .trim()
  return `codeWithHeader ${safeHeader}\n${indentLines(text)}`
}

const plainTextBlock = (text) => `plainText\n${indentLines(text)}`

const fencedBlock = (cue, text) => `${cue}\n${indentLines(text)}`

const wrapBase64 = (text, width = 76) => String(text).replace(new RegExp(`(.{${width}})`, "g"), "$1\n").trim()

const textImport = (name, text) => ({
  kind: FileKinds.text,
  name,
  body: text,
  direct: true,
  datasets: [],
  warnings: [],
})

const scrollImport = (name, text) => ({
  kind: FileKinds.scroll,
  name,
  body: text,
  direct: true,
  datasets: [],
  warnings: [],
})

const codeImport = (name, text, note = "") => ({
  kind: FileKinds.code,
  name,
  body: (note ? note + "\n\n" : "") + codeBlock(name, text),
  direct: false,
  datasets: [],
  warnings: [],
})

const binaryImport = (name, bytes) => ({
  kind: FileKinds.binary,
  name,
  body: codeBlock("Base64", wrapBase64(bytesToBase64(bytes))),
  direct: false,
  datasets: [],
  warnings: [],
})

const dataImport = (name, extension, text, storage) => {
  const table = parseDataFile(text, extension)
  if (!table) return codeImport(name, text, "This file could not be read as a table, so it is shown as code.")

  // A one-column file still deserves a scatter plot. Add an index column so
  // the x-axis has something meaningful to plot against.
  if (table.headers.length < 2) {
    const rowHeader = uniqueHeader("row", table.headers)
    table.headers.unshift(rowHeader)
    table.rows.forEach((row, index) => {
      row[rowHeader] = index + 1
    })
  }

  const csv = csvFromTable(table)
  const axes = chooseAxes(table.headers, table.rows)
  const warnings = []
  let storedKey = null

  if (byteLength(csv) > MAX_INLINE_DATA_BYTES) {
    storedKey = saveDataset(storage, name, csv)
    if (!storedKey) warnings.push(`Could not save ${name} to local storage, so it was inlined instead.`)
  }

  const body = storedKey ? storedDataBlock(storedKey, axes) : inlineDataBlock(csv, axes)
  const datasets = storedKey ? [{ key: storedKey, name, text: csv }] : []

  return {
    kind: FileKinds.data,
    name,
    body,
    direct: false,
    datasets,
    warnings,
  }
}

// ---------------------------------------------------------------------------
// Classifying and importing

const kindFromFile = (file) => {
  const extension = extensionOf(file.name)
  if (extension === "scroll") return { kind: FileKinds.scroll, extension }
  if (DATA_EXTENSIONS.has(extension)) return { kind: FileKinds.data, extension }
  if (HTML_EXTENSIONS.has(extension)) return { kind: FileKinds.html, extension }
  if (CSS_EXTENSIONS.has(extension)) return { kind: FileKinds.css, extension }
  if (JAVASCRIPT_EXTENSIONS.has(extension)) return { kind: FileKinds.javascript, extension }
  if (TEXT_EXTENSIONS.has(extension)) return { kind: FileKinds.text, extension }
  if (BINARY_EXTENSIONS.has(extension)) return { kind: FileKinds.binary, extension }

  const mime = String(file.type || "").toLowerCase()

  // With no extension we can still make a good guess from the browser's MIME.
  if (!extension) {
    if (mime === "text/csv") return { kind: FileKinds.data, extension: "csv" }
    if (mime === "text/tab-separated-values") return { kind: FileKinds.data, extension: "tsv" }
    if (mime === "application/json" || mime === "text/json") return { kind: FileKinds.data, extension: "json" }
    if (mime === "text/html") return { kind: FileKinds.html, extension: "html" }
    if (mime === "text/css") return { kind: FileKinds.css, extension: "css" }
    if (mime === "text/javascript" || mime === "application/javascript") return { kind: FileKinds.javascript, extension: "js" }
    if (mime === "text/plain") return { kind: FileKinds.text, extension: "txt" }
  }

  if (
    mime.startsWith("image/") ||
    mime.startsWith("audio/") ||
    mime.startsWith("video/") ||
    mime === "application/octet-stream" ||
    mime === "application/pdf" ||
    mime === "application/zip"
  )
    return { kind: FileKinds.binary, extension }

  return { kind: "unknown", extension }
}

const importOneFile = async (file, options = {}) => {
  const name = baseNameOf(file.name || "untitled")
  const { kind, extension } = kindFromFile(file)

  if (kind === FileKinds.scroll) return scrollImport(name, await readFileText(file))
  if (kind === FileKinds.text) return textImport(name, await readFileText(file))
  if (kind === FileKinds.data) return dataImport(name, extension, await readFileText(file), options.storage)

  if (kind === FileKinds.html) return { kind, name, body: fencedBlock("html", await readFileText(file)), direct: false, datasets: [], warnings: [] }
  if (kind === FileKinds.css) return { kind, name, body: fencedBlock("css", await readFileText(file)), direct: false, datasets: [], warnings: [] }
  if (kind === FileKinds.javascript)
    return { kind, name, body: fencedBlock("script", await readFileText(file)), direct: false, datasets: [], warnings: [] }

  if (kind === FileKinds.binary) {
    const bytes = new Uint8Array(await readArrayBuffer(file))
    return binaryImport(name, bytes)
  }

  // Unknown extension: sniff the bytes so real binaries still become Base64.
  const bytes = new Uint8Array(await readArrayBuffer(file))
  if (looksBinary(bytes)) return binaryImport(name, bytes)
  return codeImport(name, decodeText(bytes))
}

const errorImport = (name, error) => ({
  kind: FileKinds.code,
  name,
  body: codeBlock(name, `Could not read this file.\n\n${error && error.message ? error.message : String(error)}`),
  direct: false,
  datasets: [],
  warnings: [`Could not read ${name}.`],
})

const composeDocument = (results) => {
  if (!results.length) return ""
  if (results.length === 1) {
    const result = results[0]
    return result.direct ? result.body : `# ${result.name}\n\n${result.body}\n`
  }

  // Multiple plain text files concatenate cleanly. Anything else gets a
  // heading, and direct scroll files are kept intact inside a code block.
  if (results.every((result) => result.direct && result.kind === FileKinds.text))
    return results.map((result) => result.body).join("\n\n***\n\n") + "\n"

  return (
    results
      .map((result) => {
        if (result.direct) {
          if (result.kind === FileKinds.scroll) return `## ${result.name}\n\n${codeBlock(result.name, result.body)}`
          return `## ${result.name}\n\n${plainTextBlock(result.body)}`
        }
        return `## ${result.name}\n\n${result.body}`
      })
      .join("\n\n***\n\n") + "\n"
  )
}

const importDroppedFiles = async (files, options = {}) => {
  const list = Array.from(files || []).filter(Boolean)
  const results = []
  for (const file of list) {
    try {
      results.push(await importOneFile(file, options))
    } catch (err) {
      console.error(err)
      results.push(errorImport(baseNameOf(file.name || "untitled"), err))
    }
  }
  return {
    scroll: composeDocument(results),
    results,
    warnings: results.reduce((all, result) => all.concat(result.warnings || []), []),
  }
}

window.FileKinds = FileKinds

window.MAX_INLINE_DATA_BYTES = MAX_INLINE_DATA_BYTES

window.importDroppedFiles = importDroppedFiles

window.importOneFile = importOneFile

window.composeDocument = composeDocument

window.parseDataFile = parseDataFile

window.csvFromTable = csvFromTable

window.detectDelimiter = detectDelimiter

window.looksBinary = looksBinary

window.byteLength = byteLength

window.datasetKeyFor = datasetKeyFor




class UrlWriter extends MemoryWriter {
  async read(fileName) {
    if (this.inMemoryFiles[fileName]) return this.inMemoryFiles[fileName]
    if (!isUrl(fileName)) fileName = this.getBaseUrl() + fileName
    return await super.read(fileName)
  }
  async exists(fileName) {
    if (this.inMemoryFiles[fileName]) return true
    if (!isUrl(fileName)) fileName = this.getBaseUrl() + fileName
    return await super.exists(fileName)
  }
}

/*
interface EditorParent {
  bufferValue: string
  fileName: string
  rootUrl: string
}
*/
class ScrollFileEditor {
  constructor(defaultParserCode, parent) {
    this.parent = parent
    this.fakeFs = {}
    this.fs = new ScrollFileSystem(this.fakeFs)
    this.fs.setDefaultParserFromString(defaultParserCode)
    const urlWriter = new UrlWriter(this.fakeFs)
    urlWriter.getBaseUrl = () => parent.rootUrl || ""
    this.fs._storage = urlWriter
  }
  async init() {
    await this.buildMainProgram()
  }
  async scrollToHtml(scrollCode) {
    const parsed = await this._parseScroll(scrollCode)
    return parsed.asHtml
  }
  async _parseScroll(scrollCode) {
    const file = this.fs.newFile(scrollCode)
    await file.singlePassFuse()
    return file.scrollProgram
  }
  async makeFusedFile(code, filename) {
    const { fs } = this
    this.fakeFs[filename] = code
    const file = this.fs.newFile(code, filename)
    await file.singlePassFuse()
    return file
  }
  async getFusedFile() {
    const file = await this.makeFusedFile(this.bufferValue, "/" + this.parent.fileName)
    this.fusedFile = file
    return file
  }
  async getFusedCode() {
    const fusedFile = await this.getFusedFile()
    return fusedFile.scrollProgram.toString()
  }
  get bufferValue() {
    return this.parent.bufferValue
  }
  get errors() {
    const errs = this.mainProgram.getAllErrors()
    return new Particle(errs.map((err) => err.toObject())).toFormattedTable(200)
  }
  async buildMainProgram() {
    const fusedFile = await this.getFusedFile()
    const fusedCode = await this.getFusedCode()
    this.mainProgram = fusedFile.scrollProgram
    try {
      await this.mainProgram.load()
    } catch (err) {
      console.error(err)
    }
    return this.mainProgram
  }
  async getFormatted() {
    const mainDoc = await this.buildMainProgram(false)
    return mainDoc.formatted
  }
  get mainOutput() {
    const { mainProgram } = this
    const particle = mainProgram.filter((particle) => particle.buildOutput)[0]
    if (!particle)
      return {
        type: "html",
        content: mainProgram.buildHtml(),
      }
    return {
      type: particle.extension.toLowerCase(),
      content: particle.buildOutput(),
    }
  }
  _cachedCode
  _cachedProgram
  getParsedProgramForCodeMirror(code) {
    // Note: this uses the latest loaded constructor and does a SYNC parse.
    // This allows us to use and loaded parsers, but gives sync, real time best
    // answers for highlighting and autocomplete.
    // It reparses the whole document. Actually seems to be fine for now.
    // Ideally we could also just run off mainProgram and not reparse, but
    // it gets tricky with the CodeMirror lib and async stuff. Maybe in the
    // future we can clean this up.
    if (code === this._cachedCode) return this._cachedProgram

    this._cachedCode = code
    this._cachedProgram = new this.mainProgram.latestConstructor(code)
    return this._cachedProgram
  }
}

if (typeof module !== "undefined" && module.exports) module.exports = { ScrollFileEditor }




class ShowcaseComponent extends AbstractParticleComponentParser {
  // Track which iframe is currently visible
  activeIframeId = "theIframe1"

  async refresh() {
    // Get both iframes
    const iframe1 = document.getElementById("theIframe1")
    const iframe2 = document.getElementById("theIframe2")

    // Determine active and buffer iframes
    const activeIframe = document.getElementById(this.activeIframeId)
    const bufferIframe = this.activeIframeId === "theIframe1" ? iframe2 : iframe1

    // Store scroll position from active iframe
    const scrollTop = activeIframe.contentWindow ? activeIframe.contentWindow.scrollY : 0
    const scrollLeft = activeIframe.contentWindow ? activeIframe.contentWindow.scrollX : 0

    // Prepare content
    await this.root.buildMainProgram()
    const { mainOutput } = this.root
    let content = mainOutput.content
    if (mainOutput.type !== "html") {
      content = `<pre>${content}</pre>`
    }

    // Always-on styles for rendered content. These survive the full-width
    // preview mode that disables the reading-measure frame style below.
    const baseStyle = `<style id="tryscroll-base">
      html { box-sizing: border-box; }
      img, svg, video, table, iframe, pre, .scrollCodeBlock, .scrollTable, [id^="plot"] { max-width: 100%; }
      [id^="plot"] { overflow-x: auto; }
      [id^="plot"] svg { max-width: 100%; height: auto; }
      .scrollTable { width: 100%; border-collapse: collapse; margin: 1.25em 0; }
      .scrollTable th, .scrollTable td { padding: 8px 10px; border-bottom: 1px solid rgba(0, 0, 0, 0.12); text-align: left; vertical-align: top; }
      .scrollTable thead th { border-bottom: 2px solid rgba(0, 0, 0, 0.35); font-weight: 700; }
      .scrollTable tbody tr:nth-child(even) { background: rgba(0, 0, 0, 0.035); }
      .dt-search, .dt-layout-row, .dt-container { max-width: 100%; overflow-x: auto; }
    </style>`

    // Comfortable reading measure for the preview iframe, regardless of theme.
    const frameStyle = `<style id="tryscroll-frame">
      body {
        padding: 32px 40px 80px !important;
        max-width: 46rem;
        margin-left: auto !important;
        margin-right: auto !important;
        box-sizing: border-box;
      }
      @media (max-width: 640px) {
        body { padding: 20px 18px 64px !important; }
      }
    </style>`
    const styles = baseStyle + frameStyle
    if (/<body\b[^>]*>/i.test(content)) content = content.replace(/<body\b[^>]*>/i, (m) => m + styles)
    else content = styles + content

    // Add scroll restoration script
    const scrollScript = `
      <script>
        function notifyParent() {
          try {
            if (window.katex) {
              document.querySelectorAll(".scrollKatex").forEach(function(el) {
                if (el.dataset.katexDone || el.querySelector(".katex")) return
                katex.render(el.innerText, el, { throwOnError: false })
                el.dataset.katexDone = "1"
              })
            }
            // Plot + d3.autoType formats years as 2,021. Restore 2021 when the tick is clearly a year.
            document.querySelectorAll('[id^="plot"] svg text').forEach(function(node) {
              var text = (node.textContent || "").trim()
              var match = text.match(/^([12]),([0-9]{3})$/)
              if (!match) return
              var year = match[1] + match[2]
              if (year >= 1900 && year <= 2100) node.textContent = year
            })
            // The scatterplot parser appends a text mark even without a label.
            // Hide that literal "undefined" so drops get a clean scatter plot.
            document.querySelectorAll('[id^="plot"] svg text').forEach(function(node) {
              if ((node.textContent || "").trim() === "undefined") node.remove()
            })
          } catch (err) {}
          window.scrollTo(${scrollLeft}, ${scrollTop});
          window.parent.postMessage('iframeReady', '*');
        }
        if (document.readyState === "complete") setTimeout(notifyParent, 50)
        else window.addEventListener('load', notifyParent)
        setTimeout(notifyParent, 600)
        setTimeout(notifyParent, 1200)

        // File drops inside the preview belong to the editor above us.
        function isFileDrag(event) {
          return Boolean(event.dataTransfer && Array.from(event.dataTransfer.types || []).indexOf("Files") > -1)
        }
        document.addEventListener("dragenter", function(event) {
          if (!isFileDrag(event)) return
          event.preventDefault()
          window.parent.postMessage({ type: "tryscroll-drop-drag", active: true }, "*")
        }, true)
        document.addEventListener("dragover", function(event) {
          if (!isFileDrag(event)) return
          event.preventDefault()
          if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"
        }, true)
        document.addEventListener("dragleave", function(event) {
          if (!isFileDrag(event)) return
          window.parent.postMessage({ type: "tryscroll-drop-drag", active: false }, "*")
        }, true)
        document.addEventListener("drop", function(event) {
          var files = event.dataTransfer && event.dataTransfer.files
          if (!files || !files.length) return
          event.preventDefault()
          try {
            window.parent.postMessage({ type: "tryscroll-drop-files", files: Array.from(files) }, "*")
          } catch (err) {}
        }, true)
      </script>
    `

    // Update the hidden buffer iframe
    bufferIframe.srcdoc = content + scrollScript

    // Set up message listener for one-time swap
    const swapHandler = (event) => {
      if (event.data === "iframeReady") {
        // Swap visibility
        activeIframe.style.display = "none"
        bufferIframe.style.display = "block"

        // Update active iframe tracking
        this.activeIframeId = bufferIframe.id

        // Force all links to open in a new tab.
        // todo: perhaps handle differently for # links?
        jQuery(bufferIframe).contents().find("a:not([target])").attr("target", "_blank")

        // Remove the message listener
        window.removeEventListener("message", swapHandler)
        this.syncFrameStyle()
      }
    }
    window.addEventListener("message", swapHandler)
  }

  // The reading-measure frame style is only for the preview beside an open editor.
  // When the preview is full width (editor hidden, or narrow preview mode), turn it off.
  syncFrameStyle() {
    const root = document.documentElement
    const narrow = root.classList.contains("is-narrow")
    const fullWidth = narrow ? !root.classList.contains("show-editor") : root.classList.contains("editor-hidden")
    for (const id of ["theIframe1", "theIframe2"]) {
      const iframe = document.getElementById(id)
      const style = iframe && iframe.contentDocument && iframe.contentDocument.getElementById("tryscroll-frame")
      if (style) style.disabled = fullWidth
    }
  }

  particleComponentDidMount() {
    this.refresh()
    new MutationObserver(() => this.syncFrameStyle()).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
  }

  toStumpCode() {
    return `div
 class ${ShowcaseComponent.name}
 style left:${this.root.leftStartPosition}px;
 iframe
  id theIframe1
  style display:block;width:100%;height:100%;border:none;
  srcdoc &nbsp;
 iframe
  id theIframe2
  style display:none;width:100%;height:100%;border:none;
  srcdoc &nbsp;`
  }
}

window.ShowcaseComponent = ShowcaseComponent






class BrandComponent extends AbstractParticleComponentParser {
  toStumpCode() {
    return `a Try Scroll
 class Brand
 href https://scroll.surf
 target _blank
 title Scroll`
  }
}

class ViewToggleComponent extends AbstractParticleComponentParser {
  toStumpCode() {
    return `div
 class ViewToggle
 button Editor
  class viewEditorButton
  clickCommand showEditorCommand
 button Preview
  class viewPreviewButton
  clickCommand showPreviewCommand`
  }

  showEditorCommand() {
    this.root.setViewMode("editor")
  }

  showPreviewCommand() {
    this.root.setViewMode("preview")
  }
}

class EditorToggleComponent extends AbstractParticleComponentParser {
  toStumpCode() {
    return `button Hide editor
 class EditorToggle
 title Hide the editor (e)
 clickCommand toggleEditorCommand`
  }

  toggleEditorCommand() {
    this.root.toggleEditorCommand()
  }

  particleComponentDidMount() {
    if (this.root.applyEditorVisibility) this.root.applyEditorVisibility()
  }
}

class TopBarToggleComponent extends AbstractParticleComponentParser {
  toStumpCode() {
    return `button ▴
 class TopBarToggle
 title Hide the top bar (t)
 clickCommand toggleTopBarCommand`
  }

  toggleTopBarCommand() {
    this.root.toggleTopBarCommand()
  }

  particleComponentDidMount() {
    if (this.root.applyTopBarVisibility) this.root.applyTopBarVisibility()
  }
}

class TopBarRevealComponent extends AbstractParticleComponentParser {
  toStumpCode() {
    return `button ▾
 class TopBarReveal
 title Show the top bar (t)
 clickCommand toggleTopBarCommand`
  }

  toggleTopBarCommand() {
    this.root.toggleTopBarCommand()
  }
}

class ThemeToggleComponent extends AbstractParticleComponentParser {
  toStumpCode() {
    return `button ☾
 class ThemeToggle
 title Switch to dark theme
 clickCommand toggleThemeCommand`
  }

  toggleThemeCommand() {
    this.root.toggleThemeCommand()
  }

  particleComponentDidMount() {
    if (this.root.applyTheme) this.root.applyTheme()
  }
}

class TopBarComponent extends AbstractParticleComponentParser {
  createParserPool() {
    return new Particle.ParserPool(undefined, {
      BrandComponent,
      ViewToggleComponent,
      ExportComponent,
      EditorToggleComponent,
      TopBarToggleComponent,
      ThemeToggleComponent,
    })
  }
}

window.TopBarComponent = TopBarComponent

window.BrandComponent = BrandComponent

window.ViewToggleComponent = ViewToggleComponent

window.EditorToggleComponent = EditorToggleComponent

window.TopBarToggleComponent = TopBarToggleComponent

window.TopBarRevealComponent = TopBarRevealComponent

window.ThemeToggleComponent = ThemeToggleComponent


const LocalStorageKeys = {}

LocalStorageKeys.scroll = "scroll"
LocalStorageKeys.editorStartWidth = "editorStartWidth"
LocalStorageKeys.theme = "tryscroll-theme"
LocalStorageKeys.editorVisible = "tryscroll-editorVisible"
LocalStorageKeys.topBarVisible = "tryscroll-topBarVisible"
LocalStorageKeys.datasetPrefix = "tryscroll-data-"

const UrlKeys = {}

UrlKeys.scroll = "scroll"
UrlKeys.url = "url"

window.LocalStorageKeys = LocalStorageKeys

window.UrlKeys = UrlKeys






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
  caption Through version 180.5.0 (December 8, 2026).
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
  2026 9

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

Edit this page. The address bar is the document you just wrote — copy that URL to send it.

^releases Counted from dated release headings in the Scroll release notes. 2026 is a partial year.

css
 body{padding:20px;}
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

window.BrowserGlue = BrowserGlue

window.parseUrlPayload = parseUrlPayload

window.decodeUrlComponent = decodeUrlComponent
