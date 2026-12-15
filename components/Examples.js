const { AbstractParticleComponentParser } = require("scrollsdk/products/ParticleComponentFramework.node.js")

// The examples live in examples.scroll. npm run build compiles them to dist/examples.js
// (with buildJs), which defines TryScrollExamples. Edit examples.scroll, not this file.
/*NODE_JS_ONLY*/ const { TryScrollExamples } = require("../dist/examples.js")
const EXAMPLES = TryScrollExamples

const escapeExampleHtml = (str) =>
  String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])

class ExamplesSidebarComponent extends AbstractParticleComponentParser {
  toStumpCode() {
    return "div\n class ExamplesSidebarComponent\n id ExamplesSidebar"
  }

  particleComponentDidMount() {
    this.populate()
  }

  particleComponentDidUpdate() {
    this.populate()
  }

  populate() {
    if (this.isNodeJs() || typeof document === "undefined") return
    const el = document.getElementById("ExamplesSidebar")
    if (!el || el.dataset.ready) return
    el.dataset.ready = "1"
    el.setAttribute("aria-label", "Examples")
    el.setAttribute("aria-hidden", this.root.examplesOpen ? "false" : "true")
    const items = EXAMPLES.map(
      (example, index) =>
        '<li><button type="button" class="ExampleItem" data-index="' +
        index +
        '"><span class="ExampleNumber">' +
        String(index + 1).padStart(2, "0") +
        '</span><span class="ExampleText"><span class="ExampleTitle">' +
        escapeExampleHtml(example.title) +
        '</span><span class="ExampleDescription">' +
        escapeExampleHtml(example.description) +
        "</span></span></button></li>",
    ).join("")
    el.innerHTML =
      '<div class="ExamplesHeader"><div><div class="ExamplesHeading">Examples</div><div class="ExamplesSubheading">Click one to load it. Then edit anything.</div></div>' +
      '<button type="button" class="ExamplesClose" title="Close examples" aria-label="Close examples">&times;</button></div>' +
      '<ol class="ExamplesList">' +
      items +
      "</ol>"
    el.querySelector(".ExamplesClose").addEventListener("click", () => this.root.toggleExamplesCommand(false))
    el.querySelectorAll(".ExampleItem").forEach((btn) =>
      btn.addEventListener("click", () => this.root.loadExampleCommand(parseInt(btn.dataset.index, 10))),
    )
  }
}

module.exports = { ExamplesSidebarComponent, EXAMPLES }
