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

const { LocalStorageKeys } = require("./Types.js")
const { isBased64Media, encodeMediaToBased64, mimeOf } = require("./Based64Import.js")
const { MAX_LOCAL_FILE_BYTES, buildLocalFileBlock, saveLocalFile } = require("./LocalFileImport.js")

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

const based64Import = (name, source) => ({
  kind: FileKinds.binary,
  name,
  body: source,
  based64: true,
  direct: false,
  datasets: [],
  warnings: [],
})

const localFileImport = (name, mime, size, key, stored) => ({
  kind: FileKinds.binary,
  name,
  body: fencedBlock("html", buildLocalFileBlock({ key, name, mime, size, stored })),
  based64: false,
  localFile: true,
  stored: Boolean(stored),
  direct: false,
  datasets: [],
  warnings: stored ? [] : [`Could not store ${name} in local storage.`],
})

const binaryImport = async (file, name, bytes, options = {}) => {
  const mime = mimeOf(file) || "application/octet-stream"

  if (isBased64Media(file) && options.getBased64Codec) {
    try {
      const codec = await options.getBased64Codec()
      if (codec) {
        const encode = options.encodeBased64Media || encodeMediaToBased64
        return based64Import(name, await encode(file, codec))
      }
    } catch (err) {
      console.warn(`Could not encode ${name} as Based64; using a local file card instead.`, err)
    }
  }

  if (bytes.length > MAX_LOCAL_FILE_BYTES) return localFileImport(name, mime, bytes.length, "", false)

  const dataUrl = `data:${mime};base64,${bytesToBase64(bytes)}`
  const key = saveLocalFile(options.storage, name, dataUrl)
  return localFileImport(name, mime, bytes.length, key || "", Boolean(key))
}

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
    return await binaryImport(file, name, bytes, options)
  }

  // Unknown extension: sniff the bytes so real binaries still become Based64.
  const bytes = new Uint8Array(await readArrayBuffer(file))
  if (looksBinary(bytes)) return await binaryImport(file, name, bytes, options)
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

module.exports = {
  FileKinds,
  MAX_INLINE_DATA_BYTES,
  importDroppedFiles,
  importOneFile,
  composeDocument,
  parseDataFile,
  csvFromTable,
  detectDelimiter,
  looksBinary,
  byteLength,
  datasetKeyFor
}
