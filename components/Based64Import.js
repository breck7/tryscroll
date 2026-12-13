// Browser-side helpers that turn image/audio files into Based64 source.
//
// Based64 is the Scroll microlanguage that stores a lossy 64-ish pixel image,
// animation, or short audio clip as readable text. The actual codec lives in
// Scroll's `microlangs/based64.scroll`; callers pass it in so this file stays
// free of parser internals and works alongside the bundled parsers.

const BASED64_EDGE = 64
const BASED64_MAX_SECONDS = 4
const BASED64_FPS = 2
const BASED64_AUDIO_RATE = 8000

const BASED64_MIME_BY_EXTENSION = {
  avif: "image/avif",
  bmp: "image/bmp",
  gif: "image/gif",
  ico: "image/x-icon",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  svg: "image/svg+xml",
  tif: "image/tiff",
  tiff: "image/tiff",
  webp: "image/webp",
  aac: "audio/aac",
  aiff: "audio/aiff",
  flac: "audio/flac",
  m4a: "audio/mp4",
  mp3: "audio/mpeg",
  oga: "audio/ogg",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  wav: "audio/wav",
  pdf: "application/pdf",
  zip: "application/zip",
  gz: "application/gzip",
  tar: "application/x-tar",
  "7z": "application/x-7z-compressed",
  rar: "application/vnd.rar",
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  epub: "application/epub+zip",
  wasm: "application/wasm",
}

const based64Extension = (name = "") => {
  const clean = String(name).split(/[?#]/)[0]
  const index = clean.lastIndexOf(".")
  return index > 0 ? clean.slice(index + 1).toLowerCase() : ""
}

const mimeOf = (file) => {
  const type = String((file && file.type) || "").toLowerCase()
  if (type && type !== "application/octet-stream") return type
  return BASED64_MIME_BY_EXTENSION[based64Extension(file && file.name)] || type
}

const isBased64Media = (file) => {
  const mime = mimeOf(file)
  return mime.startsWith("image/") || mime.startsWith("audio/")
}

const canvasFor = (sourceWidth, sourceHeight) => {
  const width = Math.max(1, sourceWidth || BASED64_EDGE)
  const height = Math.max(1, sourceHeight || BASED64_EDGE)
  const scale = Math.min(1, BASED64_EDGE / Math.max(width, height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) throw new Error("Based64: canvas is unavailable.")
  return { canvas, context, width: canvas.width, height: canvas.height }
}

const pixelsOf = (layout, image) => {
  layout.context.clearRect(0, 0, layout.width, layout.height)
  layout.context.drawImage(image, 0, 0, layout.width, layout.height)
  return layout.context.getImageData(0, 0, layout.width, layout.height).data
}

const loadImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => resolve({ image, revoke: () => URL.revokeObjectURL(url) })
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("Based64: could not decode this image."))
    }
    image.src = url
  })

const tryEncodeGif = async (file, codec) => {
  if (typeof ImageDecoder === "undefined") return null
  if (!(await ImageDecoder.isTypeSupported("image/gif"))) return null

  const decoder = new ImageDecoder({ data: await file.arrayBuffer(), type: "image/gif" })
  try {
    await decoder.tracks.ready
    const track = decoder.tracks.selectedTrack
    if (!track || track.frameCount <= 1) return null

    let layout = null
    const frames = []
    let time = 0
    let next = 0

    for (let index = 0; index < track.frameCount && next < BASED64_MAX_SECONDS && frames.length < 120; index++) {
      const { image } = await decoder.decode({ frameIndex: index })
      try {
        if (!layout) layout = canvasFor(image.displayWidth, image.displayHeight)
        const end = time + Math.max(0.01, (image.duration || 100000) / 1e6)
        while (next < end && next < BASED64_MAX_SECONDS && frames.length < 120) {
          frames.push(pixelsOf(layout, image))
          next += 1 / BASED64_FPS
        }
        time = end
      } finally {
        if (image.close) image.close()
      }
    }

    if (frames.length <= 1 || !layout) return null
    return codec.encodeAnimation(frames, layout.width, layout.height, Math.round(1000 / BASED64_FPS))
  } finally {
    if (decoder.close) decoder.close()
  }
}

const encodeImage = async (file, mime, codec) => {
  if (mime === "image/gif") {
    try {
      const animation = await tryEncodeGif(file, codec)
      if (animation) return animation
    } catch (err) {
      console.warn("Based64: could not sample the GIF, using its first frame.", err)
    }
  }

  const { image, revoke } = await loadImage(file)
  try {
    const layout = canvasFor(image.naturalWidth || image.width, image.naturalHeight || image.height)
    const pixels = pixelsOf(layout, image)
    return codec.encodeRaster(pixels, layout.width, layout.height)
  } finally {
    revoke()
  }
}

const encodeAudio = async (file, codec) => {
  const AudioCtor =
    typeof AudioContext !== "undefined" ? AudioContext : typeof window !== "undefined" ? window.webkitAudioContext : null
  const OfflineCtor =
    typeof OfflineAudioContext !== "undefined"
      ? OfflineAudioContext
      : typeof window !== "undefined"
        ? window.webkitOfflineAudioContext
        : null
  if (!AudioCtor || !OfflineCtor) throw new Error("Based64: audio decoding is unavailable in this browser.")

  const context = new AudioCtor()
  try {
    const audio = await context.decodeAudioData((await file.arrayBuffer()).slice(0))
    const seconds = Math.min(BASED64_MAX_SECONDS, Math.max(0, audio.duration || 0))
    const length = Math.max(1, Math.floor(seconds * BASED64_AUDIO_RATE))
    const offline = new OfflineCtor(1, length, BASED64_AUDIO_RATE)
    const source = offline.createBufferSource()
    source.buffer = audio
    source.connect(offline.destination)
    source.start(0)
    const rendered = await offline.startRendering()
    return codec.encodeAudio(rendered.getChannelData(0), BASED64_AUDIO_RATE, BASED64_EDGE)
  } finally {
    if (context.close) context.close()
  }
}

const encodeMediaToBased64 = async (file, codec) => {
  if (!codec || typeof codec.encodeRaster !== "function" || typeof codec.encodeAudio !== "function")
    throw new Error("Based64: the codec is unavailable.")
  const mime = mimeOf(file)
  if (mime.startsWith("audio/")) return encodeAudio(file, codec)
  if (mime.startsWith("image/")) return encodeImage(file, mime, codec)
  throw new Error("Based64 supports image and audio files.")
}

module.exports = { isBased64Media, mimeOf, encodeMediaToBased64 }
