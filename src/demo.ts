// Demo para quien entra sin conectar sus datos: vive en memoria y se reinicia al recargar.
import { addTo, letterName, removeFrom, setLetter, splitStore, updateIn } from '../shared/model.mjs'
import type { Backend } from './github.ts'
import { addDays, isoDay } from './metrics.ts'
import type { Status } from './types.ts'

const PLACES: [string | null, string | null, string | null, number][] = [
  ['AR', 'Buenos Aires', 'America/Argentina/Buenos_Aires', 10], ['ES', 'Madrid', 'Europe/Madrid', 5],
  ['US', 'Austin', 'America/Chicago', 5], ['BR', 'São Paulo', 'America/Sao_Paulo', 3], ['UY', 'Montevideo', 'America/Montevideo', 2],
  ['MX', 'Ciudad de México', 'America/Mexico_City', 2], ['DE', 'Berlín', 'Europe/Berlin', 2], ['CA', 'Toronto', 'America/Toronto', 1],
  ['AU', 'Sídney', 'Australia/Sydney', 1], ['JP', 'Tokio', 'Asia/Tokyo', 1], [null, null, null, 2],
]
const ROLES = ['Desarrollo frontend', 'Soporte técnico', 'Analista Power BI', 'Diseño de producto', 'QA Engineer', 'Desarrollo backend', 'Tester de software', 'Business Intelligence Analyst']
const STATES: Status[] = ['applied', 'applied', 'interview', 'applied', 'rejected', 'applied', 'screening', 'applied', 'offer', 'withdrawn', 'applied']

function sample() {
  const now = new Date()
  const places = PLACES.flatMap((p) => Array.from({ length: p[3] }, () => p))
  return places.map(([country, city, timezone], i) => {
    const age = (i * i * 3) % 31
    const appliedAt = isoDay(addDays(now, -age))
    const status = STATES[i % STATES.length]
    return {
      id: `demo-${i + 1}`, company: `Empresa ficticia ${i + 1}`, role: ROLES[i % ROLES.length], url: `https://example.com/empleo/${i + 1}`,
      country, city, timezone, workMode: country ? ['hybrid', 'remote', 'onsite'][i % 3] : 'remote', status, appliedAt,
      salary: i % 3 ? null : 'USD 2.000 por mes', source: i % 2 ? 'LinkedIn' : 'Web de la empresa',
      coverLetter: i % 2 ? null : 'Hola:\n\nLes escribo porque me interesa el puesto. Adjunto mi CV.\n\nGracias.',
      ...(i % 8 === 2 ? { nextStep: 'Escribir para preguntar novedades', nextStepDate: isoDay(addDays(now, i % 5)) } : {}),
      history: [{ date: appliedAt, status: 'applied' },
        ...(status === 'applied' ? [] : [{ date: isoDay(addDays(now, -Math.floor(age / 2))), status, note: 'Ejemplo de novedad' }])],
    }
  })
}

export function createDemoBackend(): Backend {
  const data: any = { version: 1, applications: sample() }
  const letters = new Map<string, Blob>()
  return {
    load: async () => splitStore(data),
    create: async (draft) => addTo(data, draft),
    update: async (id, draft) => updateIn(data, id, draft),
    remove: async (id) => { removeFrom(data, id) },
    uploadLetter: async (id, file) => {
      const name = letterName(id, file.name, file.size)
      letters.set(name, file)
      return setLetter(data, id, name).application
    },
    getLetter: async (name) => letters.get(name)!,
  }
}
