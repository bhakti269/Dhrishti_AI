import { toNumber } from './review.js'

// Corners in image pixels, beginning at (x min, y min), then travelling
// along +x, +y and -x. Reject crossed, nearly collinear or tiny plots.
export function validCorners(corners, width, height) {
  if (corners.length !== 4 || width <= 0 || height <= 0) return false
  return corners.every(([x, y], i) => {
    const [a, b] = corners[(i + 1) % 4]
    const [c, d] = corners[(i + 2) % 4]
    return x >= 0 && x <= width && y >= 0 && y <= height &&
      (a - x) * (d - b) - (b - y) * (c - a) < -0.02 * width * height
  }) && corners[0][0] < corners[1][0] && corners[3][0] < corners[2][0] &&
    corners[0][1] > corners[3][1] && corners[1][1] > corners[2][1]
}

export function detectedCorners(image, width, height) {
  if (image?.reason !== 'markers' || !image.bounds) return null
  const [l, t, r, b] = image.bounds
  const corners = [[l, b], [r, b], [r, t], [l, t]]
  return validCorners(corners, width, height) ? corners : null
}

// Project the unit square onto a planar quadrilateral. Perspective makes
// equal distances on the page appear unequal in the photograph.
export function projector(corners, form) {
  if (!corners) return null
  const [xmin, xmax, ymin, ymax] = [form.x.min, form.x.max, form.y.min, form.y.max].map(toNumber)
  if (!(xmax > xmin && ymax > ymin && Number.isFinite(xmax - xmin) && Number.isFinite(ymax - ymin))) return null
  const [[x0,y0], [x1,y1], [x2,y2], [x3,y3]] = corners
  const dx = x0 - x1 + x2 - x3
  const dy = y0 - y1 + y2 - y3
  const det = (x1-x2)*(y3-y2) - (x3-x2)*(y1-y2)
  if (!det) return null
  const g = (dx*(y3-y2) - (x3-x2)*dy) / det
  const h = ((x1-x2)*dy - dx*(y1-y2)) / det
  return ({ x, y }) => {
    const u = (toNumber(x) - xmin) / (xmax - xmin)
    const v = (toNumber(y) - ymin) / (ymax - ymin)
    if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return null
    const pixel = (a, b, c) => (a*(1-u-v) + b*(1+g)*u + c*(1+h)*v) / (1+g*u+h*v)
    return [pixel(x0,x1,x3), pixel(y0,y1,y3)]
  }
}
