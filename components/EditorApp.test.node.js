#!/usr/bin/env node

const { Particle } = require("scrollsdk/products/Particle.js")
const path = require("path")
const { ScrollFileSystem } = require("scrollsdk/products/ScrollFileSystem.js")
const parsersParser = require("scrollsdk/products/parsers.nodejs.js")
const { EditorApp } = require("./EditorApp.js")
const { LocalStorageKeys } = require("./Types.js")
const { parseUrlPayload, decodeUrlComponent } = require("../BrowserGlue.js")
const parsersCode = new ScrollFileSystem(undefined, path.join(path.dirname(require.resolve("scroll/package.json")), "parsers")).defaultParserCode

const testParticles = {}

testParticles.parsers = (areEqual) => {
	const errs = new parsersParser(parsersCode)
		.getAllErrors()
		.map((err) => err.toObject())
	if (errs.length) console.log(new Particle(errs).toFormattedTable(60))
	areEqual(errs.length, 0, "no parsers errors")
}

testParticles.EditorApp = async (areEqual) => {
	const app = await EditorApp.setupApp("title Test\nprintTitle", parsersCode)
	areEqual(!!app, true)
	areEqual((await app.scrollFileEditor.scrollToHtml("title Test\nprintTitle")).includes("Test"), true, "compiles Scroll to HTML")
}


testParticles.urlHashIsVerbatim = async (areEqual) => {
	const source = "title Test\nprintTitle"
	const app = await EditorApp.setupApp(source, parsersCode)
	areEqual(app.urlHash, "#" + encodeURIComponent(source), "share hash is the editor text, encoded")
}

testParticles.parseUrlPayload = (areEqual) => {
	const verbatim = (hash, search, text, label) => {
		const parsed = parseUrlPayload(hash, search)
		areEqual(parsed.type, "verbatim", label + " type")
		areEqual(parsed.text, text, label)
	}

	verbatim("#hello%20world", "", "hello world", "hash is decoded verbatim")
	verbatim("", "?foo%20bar", "foo bar", "query is decoded verbatim when hash is empty")
	verbatim("#from-hash", "?from-query", "from-hash", "hash wins over query")
	const multiline = "line one\nline two\n# heading"
	verbatim("#" + encodeURIComponent(multiline), "", multiline, "multiline hash decodes exactly")
	verbatim("", "?" + encodeURIComponent(multiline), multiline, "multiline query decodes exactly")
	verbatim("#from-hash", "?scroll=" + encodeURIComponent("ignored"), "from-hash", "hash wins over a legacy scroll query")
	areEqual(parseUrlPayload("#", "?fallback").type, "verbatim")
	areEqual(parseUrlPayload("#", "?fallback").text, "fallback", "empty hash body falls through to query")
	areEqual(parseUrlPayload("", "").type, "empty", "empty url has no editor text")
	areEqual(decodeUrlComponent("%E0%A4%A"), "%E0%A4%A", "invalid percent-encoding is kept as-is")

	const queryScroll = parseUrlPayload("", "?scroll=" + encodeURIComponent("title Hello\nprintTitle"))
	areEqual(queryScroll.type, "scroll", "?scroll= is legacy")
	areEqual(queryScroll.text, "title Hello\nprintTitle", "?scroll= extracts the code")

	const oldShare = encodeURIComponent("scroll\n title Hello\n printTitle")
	const hashScroll = parseUrlPayload("#" + oldShare, "")
	areEqual(hashScroll.type, "scroll", "old share hash is legacy")
	areEqual(hashScroll.text, "title Hello\nprintTitle", "old share hash un-indents the body")

	const onlyCue = parseUrlPayload("#" + encodeURIComponent("scroll"), "")
	areEqual(onlyCue.type, "scroll", "hash whose only line is scroll is legacy")
	areEqual(onlyCue.text, "", "a bare scroll cue has an empty body")

	const queryUrl = parseUrlPayload("", "?url=" + encodeURIComponent("https://scroll.surf/tutorial.scroll"))
	areEqual(queryUrl.type, "url", "?url= is legacy")
	areEqual(queryUrl.url, "https://scroll.surf/tutorial.scroll", "?url= extracts the link")

	const hashUrl = parseUrlPayload("#" + encodeURIComponent("url https://scroll.surf/tutorial.scroll"), "")
	areEqual(hashUrl.type, "url", "#url LINK is legacy")
	areEqual(hashUrl.url, "https://scroll.surf/tutorial.scroll", "#url extracts the link")

	// Tight detection: these look similar but must stay verbatim.
	verbatim("#" + encodeURIComponent("scroll is a language"), "", "scroll is a language", "first line starting with 'scroll ' is verbatim")
	verbatim("#scrolling", "", "scrolling", "first line 'scrolling' is verbatim")
	verbatim("#url", "", "url", "hash 'url' with no space is verbatim")
	verbatim("#url=", "", "url=", "hash 'url=' with no space is verbatim")
	verbatim("", "?scrolling=x", "scrolling=x", "query 'scrolling=' is verbatim")
	verbatim("", "?url", "url", "query 'url' without '=' is verbatim")
}

testParticles.editorVisibility = async (areEqual) => {
	areEqual(LocalStorageKeys.editorVisible, "tryscroll-editorVisible", "localStorage key follows the tryscroll- prefix")
	const app = await EditorApp.setupApp("title Test\nprintTitle", parsersCode)
	areEqual(!!app.getParticle("TopBarComponent").getParticle("EditorToggleComponent"), true, "top bar includes the editor toggle")
	areEqual(!!app.getParticle("TopBarComponent").getParticle("ShareComponent"), false, "share input is no longer in the top bar")
	app.syncUrl()
	app.scheduleUrlSync()
	areEqual(typeof app._getKeyboardShortcuts().e, "function", "e toggles the editor")
	areEqual(app.editorVisible, true, "editor is visible when localStorage is unavailable")
	app.toggleEditorCommand()
	areEqual(app.editorVisible, true, "toggle is a no-op in node")

	const store = { [LocalStorageKeys.editorVisible]: "hidden" }
	global.localStorage = {
		getItem: (k) => (k in store ? store[k] : null),
		setItem: (k, v) => {
			store[k] = String(v)
		},
	}
	try {
		const stored = await EditorApp.setupApp("title Test\nprintTitle", parsersCode)
		areEqual(stored.editorVisible, false, "hidden is restored from localStorage")
		store[LocalStorageKeys.editorVisible] = "visible"
		areEqual(stored.editorVisible, true, "visible is restored from localStorage")
	} finally {
		delete global.localStorage
	}
}

testParticles.topBarVisibility = async (areEqual) => {
	areEqual(LocalStorageKeys.topBarVisible, "tryscroll-topBarVisible", "localStorage key is tryscroll-topBarVisible")
	const app = await EditorApp.setupApp("title Test\nprintTitle", parsersCode)
	areEqual(!!app.getParticle("TopBarComponent").getParticle("TopBarToggleComponent"), true, "top bar includes the hide-bar toggle")
	areEqual(!!app.getParticle("TopBarRevealComponent"), true, "a reveal button is in the app tree")
	areEqual(typeof app._getKeyboardShortcuts().t, "function", "t toggles the top bar")
	areEqual(app.topBarVisible, true, "top bar is visible when localStorage is unavailable")
	app.toggleTopBarCommand()
	areEqual(app.topBarVisible, true, "toggle is a no-op in node")

	const store = { [LocalStorageKeys.topBarVisible]: "hidden" }
	global.localStorage = {
		getItem: (k) => (k in store ? store[k] : null),
		setItem: (k, v) => {
			store[k] = String(v)
		},
	}
	try {
		const stored = await EditorApp.setupApp("title Test\nprintTitle", parsersCode)
		areEqual(stored.topBarVisible, false, "hidden is restored from localStorage")
		store[LocalStorageKeys.topBarVisible] = "visible"
		areEqual(stored.topBarVisible, true, "visible is restored from localStorage")
	} finally {
		delete global.localStorage
	}
}

module.exports = { testParticles }
const runTests = (testParticles) => {
	const tap = require("tap")
	Object.keys(testParticles).forEach(key => tap.test(key, async t => testParticles[key](t.equal.bind(t))))
}
if (module && !module.parent) runTests(testParticles)
