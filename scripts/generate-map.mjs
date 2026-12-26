// Genera src/map-dots.json: una grilla de puntos sobre tierra, agrupada por país (ISO 3166-1 alfa-2), y las fronteras.
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { geoBounds, geoCentroid, geoContains, geoNaturalEarth1 } from 'd3-geo'
import { feature, mesh } from 'topojson-client'
import iso from 'i18n-iso-countries'

const require = createRequire(import.meta.url)
const topo = JSON.parse(readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8'))
const WIDTH = 1000
const STEP = 5
const projection = geoNaturalEarth1().fitWidth(WIDTH, { type: 'Sphere' })

const BY_NAME = { Kosovo: 'XK', Somaliland: 'SO', 'N. Cyprus': 'CY' }
// Territorios con código propio que el atlas no separa.
const EXTRA = {
  GF: [-53, 4], GP: [-61.5, 16.2], MQ: [-61, 14.6], RE: [55.5, -21.1], YT: [45.2, -12.8],
  TV: [179.2, -8.5], GI: [-5.35, 36.14], BQ: [-68.3, 12.2], SJ: [16, 78.5], TK: [-171.8, -9.2],
  CX: [105.7, -10.5], CC: [96.8, -12.2],
}
const countries = feature(topo, topo.objects.countries).features
  .map((f) => ({
    f,
    code: BY_NAME[f.properties.name] ?? iso.numericToAlpha2(f.id ?? '') ?? '',
    bounds: geoBounds(f),
  }))
  .filter((c) => c.code !== 'AQ')

const inBounds = ([[w, s], [e, n]], [lon, lat]) =>
  lat >= s && lat <= n && (w <= e ? lon >= w && lon <= e : lon >= w || lon <= e)

const cells = new Map()
const count = {}
const put = (key, code) => {
  const old = cells.get(key)
  if (old !== undefined) count[old]--
  cells.set(key, code)
  count[code] = (count[code] ?? 0) + 1
}
const rows = Math.ceil(520 / STEP)
for (let row = 0; row < rows; row++) {
  for (let col = 0; col < WIDTH / STEP; col++) {
    const xy = [(col + 0.5) * STEP, (row + 0.5) * STEP]
    const point = projection.invert(xy)
    if (!point || Math.abs(point[1]) > 84) continue
    // Fuera del contorno del globo, invert() da la vuelta y repetiría Alaska y Siberia.
    const back = projection(point)
    if (Math.hypot(back[0] - xy[0], back[1] - xy[1]) > 0.5) continue
    const hit = countries.find((c) => inBounds(c.bounds, point) && geoContains(c.f, point))
    if (!hit) continue
    const guiana = hit.code === 'FR' && point[1] < 10 && point[0] < -50
    put(`${col},${row}`, guiana ? 'GF' : hit.code)
  }
}

// Los países chicos también tienen que poder encenderse: les damos el punto libre más cercano.
const small = new Map(Object.entries(EXTRA))
for (const c of countries) if (c.code && !small.has(c.code)) small.set(c.code, geoCentroid(c.f))
for (const [code, lonLat] of small) {
  if (count[code]) continue
  const [x, y] = projection(lonLat)
  const near = []
  for (let dc = -3; dc <= 3; dc++) for (let dr = -3; dr <= 3; dr++) {
    const col = Math.floor(x / STEP) + dc
    const row = Math.floor(y / STEP) + dr
    const owner = cells.get(`${col},${row}`)
    if (owner && count[owner] < 4) continue
    near.push({ key: `${col},${row}`, d: Math.hypot((col + 0.5) * STEP - x, (row + 0.5) * STEP - y) })
  }
  near.sort((a, b) => a.d - b.d)
  if (near[0]) put(near[0].key, code)
}

// Fronteras terrestres (las costas ya se leen por los puntos), simplificadas a TOLERANCE unidades del mapa.
const TOLERANCE = 0.5
const codeOf = (g) => BY_NAME[g.properties.name] ?? iso.numericToAlpha2(g.id ?? '') ?? ''
function simplify(line) {
  if (line.length < 3) return line
  const [a, b] = [line[0], line.at(-1)]
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  let far = 0
  let max = 0
  for (let i = 1; i < line.length - 1; i++) {
    const [x, y] = line[i]
    const d = length
      ? Math.abs((b[0] - a[0]) * (a[1] - y) - (a[0] - x) * (b[1] - a[1])) / length
      : Math.hypot(x - a[0], y - a[1])
    if (d > max) [far, max] = [i, d]
  }
  return max <= TOLERANCE ? [a, b] : [...simplify(line.slice(0, far + 1)).slice(0, -1), ...simplify(line.slice(far))]
}
const borders = mesh(topo, topo.objects.countries, (a, b) => a !== b && codeOf(a) !== codeOf(b)).coordinates
  .map((line) => `M${simplify(line.map((p) => projection(p))).map((p) => p.map((n) => Number(n.toFixed(1))).join(' ')).join('L')}`)
  .join('')

const dots = {}
let maxY = 0
for (const [key, code] of cells) {
  const [col, row] = key.split(',').map(Number)
  maxY = Math.max(maxY, row)
  ;(dots[code] ??= []).push([col, row])
}
const sorted = Object.fromEntries(Object.entries(dots).sort(([a], [b]) => a.localeCompare(b)))
writeFileSync(new URL('../src/map-dots.json', import.meta.url),
  JSON.stringify({ step: STEP, cols: Math.ceil(WIDTH / STEP), rows: maxY + 1, borders, dots: sorted }))
const missing = Object.keys(iso.getAlpha2Codes()).filter((c) => !dots[c])
console.log(`${cells.size} puntos, ${Object.keys(dots).length} países. Sin punto: ${missing.join(' ')}`)
