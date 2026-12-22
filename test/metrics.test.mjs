import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getMetrics, lightLevel } from '../src/metrics.ts'

const now = new Date(2026, 11, 22, 23, 30) // martes
const app = (over) => ({ id: 'x', company: 'c', role: 'r', status: 'applied', appliedAt: '2026-12-22', history: [], ...over })

test('cuenta hoy, semana, países y respuestas sin incluir las guardadas', () => {
  const m = getMetrics([
    app({ country: 'AR' }), app({ country: 'AR', appliedAt: '2026-12-21' }),
    app({ country: 'ES', appliedAt: '2026-12-20', status: 'interview' }),
    app({ status: 'withdrawn', appliedAt: '2026-12-01', history: [{ date: '2026-12-03', status: 'screening' }] }),
    app({ status: 'saved', appliedAt: null, country: 'US' }),
  ], now)
  assert.deepEqual([m.total, m.today, m.week, m.active, m.responses, m.responseRate, m.withoutCountry], [4, 1, 2, 1, 2, 50, 1])
  assert.deepEqual([...m.byCountry], [['AR', 2], ['ES', 1]])
  assert.equal(m.days.length, 30)
  assert.deepEqual(m.days.at(-1), { date: '2026-12-22', count: 1 })
})

test('sin postulaciones no inventa un porcentaje', () => assert.equal(getMetrics([], now).responseRate, null))
test('niveles de luz', () => assert.deepEqual([0, 1, 2, 4, 5, 9, 10].map(lightLevel), [0, 1, 2, 2, 3, 3, 4]))
