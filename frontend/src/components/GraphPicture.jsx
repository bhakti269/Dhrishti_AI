// A large, high-contrast picture of the graph for low-vision students.
// It shows the playhead, the current reading and the marked section,
// and never labels what the line means: that is the student's job.

import { labelEvery, ticks } from '../lib/ticks.js'
import { unitName } from '../lib/words.js'

const W = 640
const H = 360
// Room for the numbers to stay clear of the ring around the current reading.
const PAD = { left: 88, right: 24, top: 24, bottom: 64 }

export default function GraphPicture({ graph, lang, label, index, playheadX, mark }) {
  // English keeps the unit as the teacher typed it, such as "min"
  const unit = (axis) => (lang === 'en' ? axis.unit : unitName(axis.unit, lang))
  const xa = graph.x_axis
  const ya = graph.y_axis
  const sx = (x) => PAD.left + ((x - xa.min) / (xa.max - xa.min)) * (W - PAD.left - PAD.right)
  const sy = (y) => H - PAD.bottom - ((y - ya.min) / (ya.max - ya.min)) * (H - PAD.top - PAD.bottom)
  const pts = graph.points
  const line = pts.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')
  const yStep = ya.tick_step || 1
  const xTicks = ticks(xa.min, xa.max, xa.tick_step)
  const xEvery = labelEvery(xTicks, W - PAD.left - PAD.right)
  const current = pts[index]
  const hasSection = mark.start !== null && mark.end !== null && mark.end > mark.start

  return (
    <svg className="graph" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {hasSection && (
        <rect
          className="section-band"
          x={sx(pts[mark.start].x)}
          y={PAD.top}
          width={sx(pts[mark.end].x) - sx(pts[mark.start].x)}
          height={H - PAD.top - PAD.bottom}
        />
      )}

      {xTicks.map((x, i) => (
        <g key={`x${x}`}>
          <line className="grid" x1={sx(x)} y1={PAD.top} x2={sx(x)} y2={H - PAD.bottom} />
          {i % xEvery === 0 && (
            <text className="tick" x={sx(x)} y={H - PAD.bottom + 34} textAnchor="middle">{x}</text>
          )}
        </g>
      ))}
      {ticks(ya.min, ya.max, yStep).map((y) => (
        <g key={`y${y}`}>
          <line className="grid" x1={PAD.left} y1={sy(y)} x2={W - PAD.right} y2={sy(y)} />
          <text className="tick" x={PAD.left - 22} y={sy(y) + 7} textAnchor="end">{y}</text>
        </g>
      ))}

      <line className="axis" x1={PAD.left} y1={H - PAD.bottom} x2={W - PAD.right} y2={H - PAD.bottom} />
      <line className="axis" x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={H - PAD.bottom} />
      <text className="axis-title" x={(PAD.left + W - PAD.right) / 2} y={H - 8} textAnchor="middle">
        {xa.label[lang]} ({unit(xa)})
      </text>
      <text
        className="axis-title"
        x={18}
        y={(PAD.top + H - PAD.bottom) / 2}
        textAnchor="middle"
        transform={`rotate(-90 18 ${(PAD.top + H - PAD.bottom) / 2})`}
      >
        {ya.label[lang]} ({unit(ya)})
      </text>

      <polyline className="data-line" points={line} />
      {pts.map((p, i) => (
        <circle key={i} className="dot" cx={sx(p.x)} cy={sy(p.y)} r={7} />
      ))}
      {current && <circle className="current" cx={sx(current.x)} cy={sy(current.y)} r={14} />}
      {playheadX !== null && (
        <line className="playhead" x1={sx(playheadX)} y1={PAD.top} x2={sx(playheadX)} y2={H - PAD.bottom} />
      )}
    </svg>
  )
}
