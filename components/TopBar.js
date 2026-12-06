const { AbstractParticleComponentParser } = require("scrollsdk/products/ParticleComponentFramework.node.js")
const { ShareComponent } = require("./Share.js")
const { ExportComponent } = require("./Export.js")
const { Particle } = require("scrollsdk/products/Particle.js")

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
      ShareComponent,
      ExportComponent,
      EditorToggleComponent,
      ThemeToggleComponent,
    })
  }
}

module.exports = { TopBarComponent, BrandComponent, ViewToggleComponent, EditorToggleComponent, ThemeToggleComponent }
