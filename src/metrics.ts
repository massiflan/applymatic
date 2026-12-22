import type { Application, Status } from './types.ts'

const two = (n: number) => String(n).padStart(2, '0')
export const isoDay = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`

/** Suma días en calendario local, sin errores por cambio de horario de verano. */
export const addDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12)

const RESPONSES: Status[] = ['screening', 'interview', 'offer', 'rejected']
export const isSent = (a: Application) => a.status !== 'saved' && !!a.appliedAt
export const gotResponse = (a: Application) =>
  RESPONSES.includes(a.status) || a.history.some((h) => RESPONSES.includes(h.status))

export function getMetrics(all: Application[], now = new Date()) {
  const sent = all.filter(isSent)
  const today = isoDay(now)
  const monday = isoDay(addDays(now, -((now.getDay() + 6) % 7)))
  const byCountry = new Map<string, number>()
  for (const a of sent) if (a.country) byCountry.set(a.country, (byCountry.get(a.country) ?? 0) + 1)
  const responses = sent.filter(gotResponse).length
  const perDay = new Map<string, number>()
  for (const a of sent) perDay.set(a.appliedAt!, (perDay.get(a.appliedAt!) ?? 0) + 1)
  return {
    total: sent.length,
    today: perDay.get(today) ?? 0,
    week: sent.filter((a) => a.appliedAt! >= monday && a.appliedAt! <= today).length,
    active: sent.filter((a) => ['screening', 'interview', 'offer'].includes(a.status)).length,
    responses,
    responseRate: sent.length ? Math.round((responses / sent.length) * 100) : null,
    byCountry,
    withoutCountry: sent.filter((a) => !a.country).length,
    days: Array.from({ length: 30 }, (_, i) => {
      const date = isoDay(addDays(now, i - 29))
      return { date, count: perDay.get(date) ?? 0 }
    }),
    upcoming: all
      .filter((a) => a.nextStepDate && !['rejected', 'withdrawn'].includes(a.status))
      .sort((a, b) => a.nextStepDate!.localeCompare(b.nextStepDate!)),
  }
}

/** Cuatro niveles de luz: 1, 2 a 4, 5 a 9, 10 o más. */
export const lightLevel = (count: number) => (count >= 10 ? 4 : count >= 5 ? 3 : count >= 2 ? 2 : count)
