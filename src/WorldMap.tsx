import { memo, useState } from 'react'
import map from './map-dots.json' with { type: 'json' }
import { lightLevel } from './metrics.ts'
import { countryName, flag } from './places.ts'

const S = map.step
// Cada país es un solo trazo: segmentos de largo cero con puntas redondas dibujan los puntos.
const paths = Object.entries(map.dots).map(([code, dots]) => ({
  code,
  d: dots.map(([x, y]) => `M${(x + 0.5) * S} ${(y + 0.5) * S}h0`).join(''),
}))
// Recortes del mapa: x, y, ancho, alto.
const REGIONS: [string, string][] = [
  ['Mundo', `0 0 ${map.cols * S} ${map.rows * S}`],
  ['Norte y Centroamérica', '110 0 270 225'],
  ['Sudamérica', '265 205 150 232'],
  ['Europa', '462 25 150 125'],
  ['África', '445 120 205 250'],
  ['Asia', '585 20 310 270'],
  ['Oceanía', '785 220 225 190'],
]
const plural = (n: number) => `${n} ${n === 1 ? 'postulación' : 'postulaciones'}`

interface Props {
  counts: Map<string, number>
  selected: string | null
  onSelect(code: string): void
}

export const WorldMap = memo(function WorldMap({ counts, selected, onSelect }: Props) {
  const [tip, setTip] = useState<{ code: string; x: number; y: number } | null>(null)
  const [region, setRegion] = useState(0)
  const showTip = (code: string, e: { currentTarget: SVGElement; clientX: number; clientY: number }) => {
    const box = e.currentTarget.ownerSVGElement!.parentElement!.getBoundingClientRect()
    setTip({ code, x: e.clientX - box.left, y: e.clientY - box.top })
  }
  return (
    <>
    <div className="regions" role="group" aria-label="Acercar el mapa">
      {REGIONS.map(([name], i) => <button key={name} type="button" aria-pressed={region === i} onClick={() => { setRegion(i); setTip(null) }}>{name}</button>)}
    </div>
    <div className={`map${region ? ' zoomed' : ''}`} onPointerLeave={() => setTip(null)}>
      <svg viewBox={REGIONS[region][1]} role="img"
        aria-label={`Mapa del mundo con ${counts.size} países iluminados. La lista de países está debajo.`}>
        {paths.map(({ code, d }) => {
          const count = counts.get(code) ?? 0
          return (
            <g key={code} className={`country l${lightLevel(count)}${selected === code ? ' selected' : ''}${tip?.code === code ? ' hover' : ''}`}>
              {count > 0 && <path className="halo" d={d} />}
              <path className="dot" d={d} />
              {code && (
                <path className="hit" d={d}
                  onPointerMove={(e) => showTip(code, e)}
                  onClick={(e) => { showTip(code, e); if (count > 0) onSelect(code) }} />
              )}
            </g>
          )
        })}
        <path className="borders casing" d={map.borders} />
        <path className="borders" d={map.borders} />
      </svg>
      {tip && (
        <div className="tip" style={{ left: `clamp(80px, ${tip.x}px, calc(100% - 80px))`, top: tip.y }}>
          <strong><span className="flag" aria-hidden="true">{flag(tip.code)}</span> {countryName(tip.code)}</strong>
          <span>{counts.get(tip.code) ? plural(counts.get(tip.code)!) : 'Sin postulaciones'}</span>
        </div>
      )}
    </div>
    </>
  )
})
