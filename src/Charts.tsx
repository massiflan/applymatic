import { useState } from 'react'
import { shortDate } from './format.ts'
import { STATUS_LABEL, STATUSES, type Application } from './types.ts'

export function DailyChart({ days }: { days: { date: string; count: number }[] }) {
  const [active, setActive] = useState<number | null>(null)
  const peak = Math.max(...days.map((d) => d.count))
  const total = days.reduce((sum, d) => sum + d.count, 0)
  const shown = active === null ? null : days[active]
  return (
    <section className="panel">
      <h2>Últimos 30 días</h2>
      <p className="muted" aria-live="polite">
        {shown ? `${shortDate(shown.date)}: ${shown.count}` : `${total} en total${peak ? `, hasta ${peak} en un día` : ''}`}
      </p>
      <div className="columns" onPointerLeave={() => setActive(null)}>
        {days.map((d, i) => (
          <button key={d.date} type="button" className="column" aria-label={`${shortDate(d.date)}: ${d.count}`}
            tabIndex={d.count ? 0 : -1} onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}>
            <span style={{ height: d.count ? `${Math.max(4, (d.count / peak) * 100)}%` : 0 }} />
          </button>
        ))}
      </div>
      <div className="axis"><span>{shortDate(days[0].date)}</span><span>Hoy</span></div>
    </section>
  )
}

export function StatusChart({ applications }: { applications: Application[] }) {
  const rows = STATUSES.map((s) => ({ s, count: applications.filter((a) => a.status === s).length }))
  const peak = Math.max(1, ...rows.map((r) => r.count))
  return (
    <section className="panel">
      <h2>En qué estado están</h2>
      <dl className="bars">
        {rows.map(({ s, count }) => (
          <div key={s}>
            <dt>{STATUS_LABEL[s]}</dt>
            <dd><i style={{ width: `${(count / peak) * 100}%` }} /><span>{count}</span></dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
