#!/usr/bin/env node

const { Particle } = require("scrollsdk/products/Particle.js")
const parsersParser = require("scrollsdk/products/parsers.nodejs.js")
const { EditorApp } = require("./EditorApp.js")
const { ScrollFileEditor } = require("./ScrollFileEditor.js")
const { LocalStorageKeys } = require("./Types.js")
const { importDroppedFiles, parseDataFile, looksBinary, MAX_INLINE_DATA_BYTES } = require("./FileImport.js")
const { isBased64Media, mimeOf } = require("./Based64Import.js")
const { getAppParsersCode } = require("../scripts/appParsers.js")
const { parseUrlPayload, decodeUrlComponent } = require("../BrowserGlue.js")
const parsersCode = getAppParsersCode()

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

const makeFakeFile = (name, content, type = "") => {
	const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content
	const slice = (start, end) => {
		const part = bytes.slice(start, end)
		return { arrayBuffer: async () => part.buffer.slice(part.byteOffset, part.byteOffset + part.byteLength) }
	}
	return {
		name,
		type,
		size: bytes.byteLength,
		text: async () => (typeof content === "string" ? content : new TextDecoder().decode(bytes)),
		arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
		slice,
	}
}

const makeMemoryStorage = () => {
	const map = new Map()
	return {
		map,
		getItem: (key) => (map.has(key) ? map.get(key) : null),
		setItem: (key, value) => map.set(key, String(value)),
		removeItem: (key) => map.delete(key),
	}
}

testParticles.fileImport = async (areEqual) => {
	const scrollText = "title Dropped\nprintTitle\n"
	const scroll = await importDroppedFiles([makeFakeFile("dropped.scroll", scrollText)], { storage: makeMemoryStorage() })
	areEqual(scroll.scroll, scrollText, "a dropped scroll file becomes the document verbatim")

	const text = "Hello from a text file.\n\nSecond paragraph."
	const textResult = await importDroppedFiles([makeFakeFile("notes.txt", text)], { storage: makeMemoryStorage() })
	areEqual(textResult.scroll, text, "a txt file is loaded as text")

	const csv = "name,a,b\none,1,2\ntwo,2,4\nthree,3,9"
	const smallData = await importDroppedFiles([makeFakeFile("points.csv", csv)], { storage: makeMemoryStorage() })
	areEqual(smallData.scroll.includes("datatable"), true, "small data gets a datatable")
	areEqual(smallData.scroll.includes("scatterplot"), true, "small data gets a scatter plot")
	areEqual(smallData.scroll.includes("x a"), true, "the first numeric column becomes x")
	areEqual(smallData.scroll.includes("y b"), true, "the second numeric column becomes y")
	areEqual(smallData.scroll.includes("printTable"), true, "small data gets a table")
	areEqual(smallData.scroll.includes("name,a,b"), true, "small data is inlined under data")
	areEqual(smallData.results[0].datasets.length, 0, "small data is not written to localStorage")

	const bigRows = Array.from({ length: 2500 }, (_, index) => `${index},${index * 2}`).join("\n")
	const bigCsv = "a,b\n" + bigRows
	areEqual(new TextEncoder().encode(bigCsv).length > MAX_INLINE_DATA_BYTES, true, "fixture is large")
	const storage = makeMemoryStorage()
	const bigData = await importDroppedFiles([makeFakeFile("big.csv", bigCsv)], { storage })
	areEqual(bigData.scroll.includes("datatable tryscroll-data-"), true, "big data references a localStorage dataset")
	areEqual(bigData.scroll.includes("scatterplot"), true, "big data still gets a scatter plot")
	areEqual(bigData.scroll.includes("printTable"), true, "big data still gets a table")
	areEqual(storage.map.size, 1, "big data writes one localStorage record")

	const json = JSON.stringify([{ name: "one", a: 1, b: 2 }, { name: "two", a: 2, b: 4 }])
	const jsonData = await importDroppedFiles([makeFakeFile("points.json", json)], { storage: makeMemoryStorage() })
	areEqual(jsonData.scroll.includes("name,a,b"), true, "json is normalized into a CSV table")
	areEqual(jsonData.scroll.includes("x a"), true, "json gets scatter axes")

	const tsv = "name\ta\tb\none\t1\t2\ntwo\t2\t4"
	const tsvData = await importDroppedFiles([makeFakeFile("points.tsv", tsv)], { storage: makeMemoryStorage() })
	areEqual(tsvData.scroll.includes("name,a,b"), true, "tsv is normalized into a CSV table")

	const single = await importDroppedFiles([makeFakeFile("values.csv", "value\n5\n9\n13")], { storage: makeMemoryStorage() })
	areEqual(single.scroll.includes("x row"), true, "a one-column table gets a row index for x")
	areEqual(single.scroll.includes("y value"), true, "a one-column table plots its value on y")

	const html = await importDroppedFiles([makeFakeFile("index.html", "<h1>Hello</h1>")], { storage: makeMemoryStorage() })
	areEqual(html.scroll.includes("html\n <h1>Hello</h1>"), true, "html is nested under an html block")

	const css = await importDroppedFiles([makeFakeFile("site.css", "body { color: red; }")], { storage: makeMemoryStorage() })
	areEqual(css.scroll.includes("css\n body { color: red; }"), true, "css is nested under a css block")

	const js = await importDroppedFiles([makeFakeFile("app.js", 'console.log("hi")')], { storage: makeMemoryStorage() })
	areEqual(js.scroll.includes('script\n console.log("hi")'), true, "javascript is nested under a script block")

	const python = await importDroppedFiles([makeFakeFile("main.py", 'print("hi")')], { storage: makeMemoryStorage() })
	areEqual(python.scroll.includes("codeWithHeader main.py"), true, "other text files are nested under code")

	const mysteryText = await importDroppedFiles([makeFakeFile("notes.mystery", "hello")], { storage: makeMemoryStorage() })
	areEqual(mysteryText.scroll.includes("codeWithHeader notes.mystery"), true, "unknown text files are nested under code")

	const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 1, 2, 3])
	const pngFile = makeFakeFile("pixel.png", pngBytes, "image/png")
	const based64Source = "based64\n colors ff0000ff\n bbbb\n bbbb\n bbbb"
	const based64Png = await importDroppedFiles([pngFile], {
		storage: makeMemoryStorage(),
		getBased64Codec: async () => ({}),
		encodeBased64Media: async () => based64Source,
	})
	areEqual(based64Png.results[0].based64, true, "image files use the Based64 path")
	areEqual(based64Png.scroll.includes(based64Source), true, "Based64 source is written into the document")

	const pngStorage = makeMemoryStorage()
	const pngLocal = await importDroppedFiles([pngFile], { storage: pngStorage })
	areEqual(pngLocal.results[0].based64, false, "images fall back to a local file card when Based64 is unavailable")
	areEqual(pngLocal.results[0].localFile, true, "the fallback is a local file card")
	areEqual(pngLocal.scroll.includes("tryscroll-local-file"), true, "the card has HTML")
	areEqual(pngLocal.scroll.includes("Download pixel.png"), true, "the card has a download link")
	areEqual(pngLocal.scroll.includes("Base64"), false, "the user-facing document never shows Base64")
	areEqual(pngLocal.scroll.includes("data:image/png"), false, "the data URL stays in local storage")
	const pngKey = [...pngStorage.map.keys()][0]
	areEqual(pngStorage.getItem(pngKey).startsWith("data:image/png;base64,"), true, "the data URL is stored locally")

	const pdfStorage = makeMemoryStorage()
	const pdf = await importDroppedFiles(
		[makeFakeFile("report.pdf", new Uint8Array([0x25, 0x50, 0x44, 0x46]), "application/pdf")],
		{ storage: pdfStorage },
	)
	areEqual(pdf.results[0].localFile, true, "pdf uses the local file card")
	areEqual(pdf.scroll.includes("application/pdf"), true, "the card shows the MIME type")
	areEqual(pdf.scroll.includes("Download report.pdf"), true, "the card offers the original file")
	areEqual(pdf.scroll.includes("localStorage.getItem"), true, "the card reads its data URL from local storage")
	areEqual(pdf.scroll.includes("data:application/pdf"), false, "pdf bytes are not pasted into the document")
	areEqual(pdfStorage.map.size, 1, "pdf writes one local storage record")

	const failingStorage = {
		setItem: () => {
			throw new Error("QuotaExceededError")
		},
	}
	const pdfNoStore = await importDroppedFiles(
		[makeFakeFile("huge.pdf", new Uint8Array([0x25, 0x50, 0x44, 0x46]), "application/pdf")],
		{ storage: failingStorage },
	)
	areEqual(pdfNoStore.results[0].stored, false, "a storage failure is reported")
	areEqual(pdfNoStore.warnings.length, 1, "a storage failure produces a warning")
	areEqual(pdfNoStore.scroll.includes("File too large for local storage"), true, "the card explains the storage failure")

	areEqual(isBased64Media(pngFile), true, "png is Based64 media")
	areEqual(isBased64Media(makeFakeFile("clip.mp3", new Uint8Array([1]), "audio/mpeg")), true, "audio is Based64 media")
	areEqual(isBased64Media(makeFakeFile("report.pdf", new Uint8Array([1]), "application/pdf")), false, "pdf is not Based64 media")
	areEqual(mimeOf(makeFakeFile("no-type.png", new Uint8Array([1]))), "image/png", "extension fills in missing MIME")
	areEqual(mimeOf(makeFakeFile("clip.mp4", new Uint8Array([1]))), "video/mp4", "video MIME comes from the extension")

	const unknownBinary = await importDroppedFiles([makeFakeFile("mystery", new Uint8Array([0, 1, 2, 3, 4]))], { storage: makeMemoryStorage() })
	areEqual(unknownBinary.results[0].kind, "binary", "unknown bytes are detected as binary")
	areEqual(unknownBinary.results[0].localFile, true, "unknown binary gets a local file card")
	areEqual(looksBinary(new Uint8Array([0])), true, "NUL bytes are binary")
	areEqual(looksBinary(new TextEncoder().encode("plain text")), false, "normal text is not binary")

	const parsed = parseDataFile('name,note\nalice,"hello, world"\nbob,"line one\nline two"', "csv")
	areEqual(parsed.rows.length, 2, "quoted newlines stay inside one row")
	areEqual(parsed.rows[0].note, "hello, world", "quoted commas stay in one cell")
	areEqual(parsed.rows[1].note, "line one\nline two", "quoted newlines stay in one cell")

	const multi = await importDroppedFiles(
		[makeFakeFile("one.csv", "a,b\n1,2"), makeFakeFile("two.csv", "a,b\n3,4")],
		{ storage: makeMemoryStorage() },
	)
	areEqual(multi.scroll.includes("## one.csv"), true, "multiple files get headings")
	areEqual(multi.scroll.includes("## two.csv"), true, "every dropped file gets a section")
	areEqual(multi.results.length, 2, "multiple files are all imported")
}

testParticles.droppedDataCompiles = async (areEqual) => {
	const csv = "name,a,b\none,1,2\ntwo,2,4\nthree,3,9"
	const imported = await importDroppedFiles([makeFakeFile("points.csv", csv)], { storage: makeMemoryStorage() })
	const editor = new ScrollFileEditor(parsersCode, { bufferValue: imported.scroll, fileName: "tryscroll.scroll", rootUrl: "" })
	await editor.buildMainProgram()
	const output = editor.mainOutput
	areEqual(output.type, "html", "dropped data compiles to html")
	areEqual(output.content.includes('<table id="table'), true, "dropped data renders a table")
	areEqual(output.content.includes("<td>one</td>"), true, "dropped data keeps its rows")
	areEqual(output.content.includes("Plot.dot"), true, "dropped data renders a scatter plot")
	areEqual(editor.mainProgram.getAllErrors().length, 0, "dropped data has no Scroll errors")
}

testParticles.based64Compiles = async (areEqual) => {
	const code = "title Test\n\nbased64\n ...$...\n ..$$$..\n .$$$$$.\n ...$..."
	const editor = new ScrollFileEditor(parsersCode, { bufferValue: code, fileName: "tryscroll.scroll", rootUrl: "" })
	await editor.buildMainProgram()
	const output = editor.mainOutput
	areEqual(output.content.includes('class="based64"'), true, "Based64 renders a figure")
	areEqual(output.content.includes("data:image/png;base64"), true, "Based64 renders a PNG data URL")
	areEqual(editor.mainProgram.getAllErrors().length, 0, "Based64 source has no Scroll errors")
}

testParticles.localFileCompiles = async (areEqual) => {
	const pdf = await importDroppedFiles(
		[makeFakeFile("report.pdf", new Uint8Array([0x25, 0x50, 0x44, 0x46]), "application/pdf")],
		{ storage: makeMemoryStorage() },
	)
	const editor = new ScrollFileEditor(parsersCode, { bufferValue: pdf.scroll, fileName: "tryscroll.scroll", rootUrl: "" })
	await editor.buildMainProgram()
	const output = editor.mainOutput
	areEqual(output.content.includes("tryscroll-local-file"), true, "local files render an HTML card")
	areEqual(output.content.includes("localStorage.getItem"), true, "the card reads its data URL at runtime")
	areEqual(editor.mainProgram.getAllErrors().length, 0, "local file source has no Scroll errors")
}

testParticles.examples = async (areEqual) => {
	// The examples live in examples.scroll, which buildJs compiles to dist/examples.js.
	const path = require("path")
	const fs = require("fs")
	const { ScrollFileSystem } = require("scrollsdk/products/ScrollFileSystem.js")
	const sourcePath = path.join(__dirname, "..", "examples.scroll")
	const sfs = new ScrollFileSystem()
	sfs.setDefaultParserFromString(parsersCode)
	const file = sfs.newFile(fs.readFileSync(sourcePath, "utf8"), sourcePath)
	await file.singlePassFuse()
	const program = file.scrollProgram
	areEqual(program.getAllErrors().length, 0, "examples.scroll has no Scroll errors")
	const js = program.compileTo("Js")
	const shim = { exports: {} }
	new Function("module", js)(shim)
	const EXAMPLES = shim.exports.TryScrollExamples
	areEqual(EXAMPLES.length >= 10, true, "at least 10 examples")
	const built = require("../dist/examples.js").TryScrollExamples
	areEqual(JSON.stringify(built), JSON.stringify(EXAMPLES), "dist/examples.js is up to date with examples.scroll (run npm run build)")
	areEqual(require("./Examples.js").EXAMPLES, built, "the sidebar reads the compiled examples")
	const multi = EXAMPLES.find((example) => example.code.includes("\n\n"))
	areEqual(!!multi, true, "blank lines inside an example source survive")
	areEqual(EXAMPLES.some((example) => /\n   +\S/.test(example.code)), true, "nested indentation inside an example source survives")
	for (const example of EXAMPLES) {
		areEqual(!!(example.title && example.description && example.code), true, "example has title, description and code: " + example.title)
		const editor = new ScrollFileEditor(parsersCode, { bufferValue: example.code, fileName: "tryscroll.scroll", rootUrl: "" })
		await editor.buildMainProgram()
		areEqual(editor.mainProgram.getAllErrors().length, 0, "example compiles with no errors: " + example.title)
		areEqual(editor.mainOutput.content.length > 200, true, "example renders HTML: " + example.title)
	}
	const app = await EditorApp.setupApp("title Test\nprintTitle", parsersCode)
	areEqual(!!app.getParticle("ExamplesSidebarComponent"), true, "the examples sidebar is in the app tree")
	areEqual(app.examplesOpen, true, "examples start open for new visitors")
	app.toggleExamplesCommand()
	areEqual(app.examplesOpen, false, "toggle closes examples")
	app.toggleExamplesCommand(true)
	areEqual(app.examplesOpen, true, "toggle opens examples")
}

testParticles.examplesDefaultOpen = async (areEqual) => {
	areEqual(LocalStorageKeys.examplesOpen, "tryscroll-examplesOpen", "localStorage key follows the tryscroll- prefix")
	const store = {}
	global.localStorage = {
		getItem: (k) => (k in store ? store[k] : null),
		setItem: (k, v) => {
			store[k] = String(v)
		},
	}
	try {
		const first = await EditorApp.setupApp("title Test\nprintTitle", parsersCode)
		areEqual(first.examplesOpen, true, "a first visit opens the examples")
		first.toggleExamplesCommand(false)
		areEqual(store[LocalStorageKeys.examplesOpen], "closed", "closing is remembered")
		const second = await EditorApp.setupApp("title Test\nprintTitle", parsersCode)
		areEqual(second.examplesOpen, false, "a closed sidebar stays closed on the next visit")
		second.toggleExamplesCommand()
		areEqual(store[LocalStorageKeys.examplesOpen], "open", "reopening is remembered")
		const third = await EditorApp.setupApp("title Test\nprintTitle", parsersCode)
		areEqual(third.examplesOpen, true, "a reopened sidebar starts open")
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
