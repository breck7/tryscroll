// prettier-ignore
/*NODE_JS_ONLY*/ const { AbstractParticleComponentParser, ParticleComponentFrameworkDebuggerComponent } = require("scrollsdk/products/ParticleComponentFramework.node.js")
const { Particle } = require("scrollsdk/products/Particle.js")

const { TopBarComponent } = require("./TopBar.js")
const { CodeEditorComponent } = require("./CodeEditor.js")
const { BottomBarComponent } = require("./BottomBar.js")
const { ExportComponent } = require("./Export.js")
const { ScrollFileEditor } = require("./ScrollFileEditor.js")
const { EditorHandleComponent } = require("./EditorHandle.js")
const { BrandComponent, ViewToggleComponent, EditorToggleComponent, TopBarToggleComponent, TopBarRevealComponent, ThemeToggleComponent } = require("./TopBar.js")
const { ShowcaseComponent } = require("./Showcase.js")
const { ExamplesSidebarComponent, EXAMPLES } = require("./Examples.js")
const { FileDropController } = require("./FileDrop.js")
const { LocalStorageKeys } = require("./Types.js")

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
      ExamplesSidebarComponent,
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

    if (this.examplesOpen) this.toggleExamplesCommand(true, { persist: false })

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

  examplesOpen = false

  // The sidebar opens by default so new visitors see the examples right away.
  // Closing it is remembered. Phone-width screens always start closed, since there the panel covers the page.
  get examplesOpenOnStart() {
    if (this.isNarrow) return false
    if (typeof localStorage === "undefined") return true
    return localStorage.getItem(LocalStorageKeys.examplesOpen) !== "closed"
  }

  get sidebarOffset() {
    return this.examplesOpen && !this.isNarrow ? SIZES.SIDEBAR_WIDTH : 0
  }

  toggleExamplesCommand(force, opts = {}) {
    this.examplesOpen = typeof force === "boolean" ? force : !this.examplesOpen
    if (opts.persist !== false && !this.isNarrow && typeof localStorage !== "undefined")
      localStorage.setItem(LocalStorageKeys.examplesOpen, this.examplesOpen ? "open" : "closed")
    if (this.isNodeJs() || typeof document === "undefined") return
    // Keep the preview readable: shrink the editor while the sidebar is open, restore it on close.
    if (!this.isNarrow && this.editorVisible) {
      if (this.examplesOpen) {
        this._editorWidthBeforeExamples = this.editor.width
        const fair = Math.floor((window.innerWidth - SIZES.SIDEBAR_WIDTH) / 2)
        if (this.editor.width > fair) this.editor.setAtom(1, fair)
      } else if (this._editorWidthBeforeExamples) {
        this.editor.setAtom(1, this._editorWidthBeforeExamples)
        this._editorWidthBeforeExamples = undefined
      }
    }
    document.documentElement.classList.toggle("examples-open", this.examplesOpen)
    const sidebar = document.getElementById("ExamplesSidebar")
    if (sidebar) sidebar.setAttribute("aria-hidden", this.examplesOpen ? "false" : "true")
    const link = document.querySelector(".ExamplesToggle")
    if (link) {
      link.classList.toggle("is-active", this.examplesOpen)
      link.setAttribute("aria-expanded", this.examplesOpen ? "true" : "false")
    }
    this.syncLayout()
  }

  async loadExampleCommand(index) {
    const example = EXAMPLES[index]
    if (!example) return
    this.activeExampleIndex = index
    if (!this.isNodeJs() && typeof document !== "undefined")
      document.querySelectorAll(".ExampleItem").forEach((el) => el.classList.toggle("is-active", parseInt(el.dataset.index, 10) === index))
    if (this.isNarrow) {
      this.toggleExamplesCommand(false, { persist: false })
      this.setViewMode("preview")
    }
    await this.pasteCodeCommand(example.code)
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
    return Math.max(SIZES.EDITOR_MIN_WIDTH, width - this.sidebarOffset - SIZES.EDITOR_MIN_WIDTH)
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
    const offset = this.sidebarOffset
    if (editorEl) {
      editorEl.style.width = width + "px"
      editorEl.style.left = offset + "px"
    }
    if (handle) handle.style.left = offset + width + "px"
    if (showcase) showcase.style.left = offset + width + "px"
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
SIZES.SIDEBAR_WIDTH = 300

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
${ExamplesSidebarComponent.name}
${TopBarRevealComponent.name}`)

  const app = new EditorApp(startState.asString)
  app.examplesOpen = app.examplesOpenOnStart
  await app.initScrollFileEditor(parsersCode)
  app.windowWidth = windowWidth
  app.windowHeight = windowHeight
  return app
}

module.exports = { EditorApp }
