const path = require("path")
const { Disk } = require("scrollsdk/products/Disk.node.js")
const { ScrollFileSystem } = require("scrollsdk/products/ScrollFileSystem.js")

// Try Scroll needs the standard parsers plus the Based64 microlanguage.
// Keeping this in one place means the build and the tests agree.
const getAppParsersCode = () => {
  const scrollRoot = path.dirname(require.resolve("scroll/package.json"))
  const standard = new ScrollFileSystem(undefined, path.join(scrollRoot, "parsers")).defaultParserCode
  const based64 = Disk.read(path.join(scrollRoot, "microlangs", "based64.scroll"))
  return standard + "\n\n" + based64
}

module.exports = { getAppParsersCode }
