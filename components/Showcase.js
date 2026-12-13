const { AbstractParticleComponentParser } = require("scrollsdk/products/ParticleComponentFramework.node.js")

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

module.exports = { ShowcaseComponent }
