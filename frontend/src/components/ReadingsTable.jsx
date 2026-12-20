import { unitName } from '../lib/words.js'

function formatNumber(n) {
  return String(Math.round(n * 100) / 100)
}

// Table mode, the "spoken data table" of the pilot: the same verified
// readings as rows, with no sound graph. The current row is highlighted.
export default function ReadingsTable({ graph, lang, index }) {
  const xa = graph.x_axis
  const ya = graph.y_axis
  return (
    <table className="readings">
      <caption>{graph.title[lang]}</caption>
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">
            {xa.label[lang]} ({unitName(xa.unit, lang)})
          </th>
          <th scope="col">
            {ya.label[lang]} ({unitName(ya.unit, lang)})
          </th>
        </tr>
      </thead>
      <tbody>
        {graph.points.map((p, i) => (
          <tr key={i} className={i === index ? 'current' : undefined} aria-current={i === index ? 'true' : undefined}>
            <td>{i + 1}</td>
            <td>{formatNumber(p.x)}</td>
            <td>{formatNumber(p.y)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
