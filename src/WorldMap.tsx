import { memo, useState } from 'react'
import map from './map-dots.json' with { type: 'json' }
import { lightLevel } from './metrics.ts'
import { countryName } from './places.ts'

const S = map.step
// Cada país es un solo trazo: segmentos de largo cero con puntas redondas dibujan los puntos.
const paths = Object.entries(map.dots).map(([code, dots]) => ({
  code,
  d: dots.map(([x, y]) => `M${(x + 0.5) * S} ${(y + 0.5) * S}h0`).join(''),
}))
const plural = (n: number) => `${n} ${n === 1 ? 'postulación' : 'postulaciones'}`

interface Props {
  counts: Map<string, number>
  selected: string | null
  onSelect(code: string): void
}

export const WorldMap = memo(function WorldMap({ counts, selected, onSelect }: Props) {
  const [tip, setTip] = useState<{ code: string; x: number; y: number } | null>(null)
  return (
    <div className="map" onPointerLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${map.cols * S} ${map.rows * S}`} role="img"
        aria-label={`Mapa del mundo con ${counts.size} países iluminados. La lista de países está debajo.`}>
        {paths.map(({ code, d }) => {
          const count = counts.get(code) ?? 0
          return (
            <g key={code} className={`country l${lightLevel(count)}${selected === code ? ' selected' : ''}`}>
              {count > 0 && <path className="halo" d={d} />}
              <path className="dot" d={d} />
              {code && (
                <path className="hit" d={d}
                  onPointerMove={(e) => {
                    const box = e.currentTarget.ownerSVGElement!.parentElement!.getBoundingClientRect()
                    setTip({ code, x: e.clientX - box.left, y: e.clientY - box.top })
                  }}
                  onClick={() => count > 0 && onSelect(code)} />
              )}
            </g>
          )
        })}
      </svg>
      {tip && (
        <div className="tip" style={{ left: `clamp(80px, ${tip.x}px, calc(100% - 80px))`, top: tip.y }}>
          <strong>{countryName(tip.code)}</strong>
          <span>{counts.get(tip.code) ? plural(counts.get(tip.code)!) : 'Sin postulaciones'}</span>
        </div>
      )}
    </div>
  )
})
