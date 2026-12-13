// Non-Based64 binaries live in localStorage and become a small HTML card.
//
// The card itself is tiny: it stores the data URL under a stable key and lets
// HTML do what HTML is good at — native download links, <video>, <audio>,
// <img>, and <object> PDF previews. The Base64 text is never shown to the user.

const { LocalStorageKeys } = require("./Types.js")

const MAX_LOCAL_FILE_BYTES = 16 * 1024 * 1024

const localBaseName = (name = "") => String(name).split(/[\\/]/).pop() || "file"

const safeName = (name = "file") => {
  const base = localBaseName(name)
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64)
  return base || "file"
}

const localHashString = (text = "") => {
  let hash = 5381
  for (let index = 0; index < text.length; index++) hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0
  return (hash >>> 0).toString(36)
}

const filePrefix = () =>
  typeof LocalStorageKeys !== "undefined" && LocalStorageKeys.filePrefix
    ? LocalStorageKeys.filePrefix
    : "tryscroll-file-"

const keyFor = (name, dataUrl) => `${filePrefix()}${localHashString(dataUrl)}-${safeName(name)}`

const saveLocalFile = (storage, name, dataUrl) => {
  if (!storage) return null
  const key = keyFor(name, dataUrl)
  try {
    storage.setItem(key, dataUrl)
    return key
  } catch (err) {
    console.warn(`Could not store ${name} in localStorage`, err)
    return null
  }
}

const escapeHtml = (value = "") =>
  String(value).replace(
    /[&<>"']/g,
    (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character],
  )

const jsLiteral = (value) => JSON.stringify(value).replace(/<\/script/gi, "<\\/script")

const formatBytes = (size = 0) => {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1).replace(/\.0$/, "")} KB`
  return `${(size / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} MB`
}

const iconFor = (mime = "", name = "") => {
  const extension = String(name).split(".").pop().toLowerCase()
  if (mime.startsWith("image/")) return "🖼️"
  if (mime.startsWith("audio/")) return "🎵"
  if (mime.startsWith("video/")) return "🎬"
  if (mime === "application/pdf") return "📄"
  if (mime.includes("zip") || ["zip", "gz", "tar", "7z", "rar"].includes(extension)) return "🗜️"
  return "📦"
}

const buildLocalFileBlock = ({ key, name, mime, size, stored }) => {
  const icon = iconFor(mime, name)
  const meta = `${mime || "application/octet-stream"} · ${formatBytes(size)}`
  const storedMeta = stored ? " · stored in this browser" : ""
  const script = `
(() => {
  const card = document.currentScript.previousElementSibling
  const preview = card.querySelector(".tryscroll-local-file-preview")
  const link = card.querySelector(".tryscroll-local-file-download")
  const meta = card.querySelector(".tryscroll-local-file-meta")
  const key = ${jsLiteral(key || "")}
  const name = ${jsLiteral(name)}
  const mime = ${jsLiteral(mime || "application/octet-stream")}
  const stored = ${stored ? "true" : "false"}
  if (!stored) {
    if (meta) meta.textContent = ${jsLiteral(meta)} + " · not stored"
    if (link) {
      link.textContent = "File too large for local storage"
      link.removeAttribute("href")
      link.removeAttribute("download")
      link.classList.add("is-disabled")
    }
    const note = document.createElement("p")
    note.className = "tryscroll-local-file-note"
    note.textContent = "Re-drop the original file to try again. Based64 is used for images and audio; other binaries need local storage."
    if (preview) preview.appendChild(note)
    return
  }
  let dataUrl = null
  try { dataUrl = localStorage.getItem(key) } catch (err) {}
  if (!dataUrl) {
    if (meta) meta.textContent = ${jsLiteral(meta)} + " · not available in this browser"
    if (link) {
      link.textContent = "File not available here"
      link.removeAttribute("href")
      link.removeAttribute("download")
      link.classList.add("is-disabled")
    }
    const note = document.createElement("p")
    note.className = "tryscroll-local-file-note"
    note.textContent = "This file was stored in another browser session. Re-drop the original file to restore it."
    if (preview) preview.appendChild(note)
    return
  }
  if (link) link.href = dataUrl
  if (mime.startsWith("video/")) {
    const video = document.createElement("video")
    video.controls = true
    video.playsInline = true
    video.preload = "metadata"
    video.src = dataUrl
    preview.appendChild(video)
  } else if (mime === "application/pdf") {
    const object = document.createElement("object")
    object.type = "application/pdf"
    object.data = dataUrl
    preview.appendChild(object)
  } else if (mime.startsWith("image/")) {
    const image = document.createElement("img")
    image.alt = name
    image.src = dataUrl
    preview.appendChild(image)
  } else if (mime.startsWith("audio/")) {
    const audio = document.createElement("audio")
    audio.controls = true
    audio.preload = "metadata"
    audio.src = dataUrl
    preview.appendChild(audio)
  } else {
    const note = document.createElement("p")
    note.className = "tryscroll-local-file-note"
    note.textContent = "No inline preview for this file type. Download it to open it."
    preview.appendChild(note)
  }
})()
`
  const safeScript = script.replace(/<\/script/gi, "<\\/script")

  return `<style>
.tryscroll-local-file { border: 1px solid rgba(0, 0, 0, 0.14); border-radius: 16px; padding: 18px; margin: 1.5em 0; background: rgba(0, 0, 0, 0.025); }
.tryscroll-local-file-head { display: flex; gap: 14px; align-items: center; }
.tryscroll-local-file-icon { font-size: 30px; line-height: 1; flex: 0 0 auto; }
.tryscroll-local-file-name { display: block; font-weight: 650; word-break: break-word; }
.tryscroll-local-file-meta { display: block; font-size: 12px; color: #666; margin-top: 3px; }
.tryscroll-local-file-preview { margin-top: 14px; }
.tryscroll-local-file-preview img, .tryscroll-local-file-preview video { max-width: 100%; border-radius: 10px; display: block; }
.tryscroll-local-file-preview audio { width: 100%; }
.tryscroll-local-file-preview object { width: 100%; height: 70vh; border: 0; border-radius: 10px; background: #fff; }
.tryscroll-local-file-actions { margin-top: 14px; }
.tryscroll-local-file-download { display: inline-block; padding: 8px 14px; border-radius: 999px; background: #18181b; color: #fff !important; text-decoration: none !important; font-size: 13px; font-weight: 600; }
.tryscroll-local-file-download.is-disabled { opacity: 0.45; pointer-events: none; }
.tryscroll-local-file-note { font-size: 13px; color: #666; margin: 0; }
</style>
<div class="tryscroll-local-file">
  <div class="tryscroll-local-file-head">
    <span class="tryscroll-local-file-icon">${icon}</span>
    <span>
      <span class="tryscroll-local-file-name">${escapeHtml(name)}</span>
      <span class="tryscroll-local-file-meta">${escapeHtml(meta)}${storedMeta}</span>
    </span>
  </div>
  <div class="tryscroll-local-file-preview"></div>
  <div class="tryscroll-local-file-actions"><a class="tryscroll-local-file-download" download="${escapeHtml(localBaseName(name))}">Download ${escapeHtml(localBaseName(name))}</a></div>
</div>
<script>${safeScript}</script>`
}

module.exports = { MAX_LOCAL_FILE_BYTES, buildLocalFileBlock, saveLocalFile, keyFor }
