// Get a graph photo ready to send. A phone photo is far bigger than the
// reader needs (12 to 200 megapixels, often over the backend's 10 MB limit),
// so it is made smaller on the phone first: the upload is quick on mobile
// data and is never refused for its size.

export const MAX_SIDE = 1600 // pixels; the backend shrinks to this anyway (images.py)
const SMALL_ENOUGH = 1.5 * 1024 * 1024 // a file under this that already fits is sent as it is
const READABLE = ['image/jpeg', 'image/png', 'image/webp'] // what the backend can open

// The largest width and height that fit in `max`, keeping the shape.
export function fitSize(width, height, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

// "240 KB" or "1.2 MB"
export function fileSize(bytes) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

// An <img> turns the photo upright from the phone's rotation note, and a
// canvas drawn from it stays upright.
function open(url) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('photoUnreadable'))
    img.src = url
  })
}

function draw(source, width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const pen = canvas.getContext('2d')
  pen.fillStyle = '#fff' // a see-through PNG must not turn black as a JPEG
  pen.fillRect(0, 0, width, height)
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(source, 0, 0, width, height)
  return canvas
}

function toJpeg(img, width, height) {
  // Two steps for a very big photo: one large step leaves jagged grid lines.
  const source = img.naturalWidth > width * 2 ? draw(img, width * 2, height * 2) : img
  return new Promise((resolve, reject) =>
    draw(source, width, height).toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('photoUnreadable'))),
      'image/jpeg',
      0.9,
    ),
  )
}

// A laptop has no camera app to hand over to, so the page shows the camera
// itself. Browsers allow this only on localhost or HTTPS.
export const canOpenCamera = () => Boolean(globalThis.navigator?.mediaDevices?.getUserMedia)

// The laptop's camera, at the most detail it offers (most give 1280 x 720).
export function openCamera() {
  return navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } } })
}

// What the camera shows right now, as a file like any other photo. A PNG, so
// the picture is not worsened twice when it is made smaller afterwards.
export function snapshot(video) {
  if (!video.videoWidth) return Promise.reject(new Error('photoUnreadable')) // the camera has not started yet
  return new Promise((resolve, reject) =>
    draw(video, video.videoWidth, video.videoHeight).toBlob(
      (blob) => (blob ? resolve(new File([blob], 'camera.png', { type: 'image/png' })) : reject(new Error('photoUnreadable'))),
      'image/png',
    ),
  )
}

// The file to send, with its size in pixels. A small picture is sent as it
// is; a big one becomes a JPEG of at most MAX_SIDE pixels. The error
// "photoUnreadable" means the browser cannot open it (not a picture, or a
// kind such as HEIC that this phone's browser does not know).
export async function preparePhoto(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = await open(url)
    const { width, height } = fitSize(img.naturalWidth, img.naturalHeight)
    const fits = width === img.naturalWidth && height === img.naturalHeight
    if (fits && READABLE.includes(file.type) && file.size <= SMALL_ENOUGH) return { file, width, height }
    const blob = await toJpeg(img, width, height)
    return { file: new File([blob], 'graph.jpg', { type: 'image/jpeg' }), width, height }
  } catch {
    throw new Error('photoUnreadable')
  } finally {
    URL.revokeObjectURL(url)
  }
}
