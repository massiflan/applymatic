import { useCallback, useEffect, useMemo, useState } from 'react'
import { ApplicationDetail } from './ApplicationDetail.tsx'
import { ApplicationForm } from './ApplicationForm.tsx'
import { load, type Store } from './api.ts'
import { DailyChart, StatusChart } from './Charts.tsx'
import { shortDate } from './format.ts'
import { getMetrics, isoDay, isSent } from './metrics.ts'
import { countryName, localTime, utcLabel } from './places.ts'
import { MODE_LABEL, STATUS_LABEL, STATUSES } from './types.ts'
import { WorldMap } from './WorldMap.tsx'

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function App() {
  const [store, setStore] = useState<Store | null>(null)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => new Date())
  const [country, setCountry] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState<'new' | 'edit' | null>(null)

  const refresh = useCallback(async () => {
    try {
      const next = await load()
      setStore((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
      setError('')
    } catch (e) {
      setError((e as Error).message)
    }
    setNow(new Date())
  }, [])
  // Así aparece solo lo que cargue un agente mientras la página está abierta.
  useEffect(() => {
    refresh()
    const tick = () => document.visibilityState === 'visible' && refresh()
    const timer = setInterval(tick, 10_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [refresh])

  const applications = useMemo(() => store?.applications ?? [], [store])
  const day = isoDay(now)
  const m = useMemo(() => getMetrics(applications, new Date(`${day}T12:00:00`)), [applications, day])
  const list = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean)
    return applications
      .filter((a) => !country || (a.country === country && isSent(a)))
      .filter((a) => !status || a.status === status)
      .filter((a) => {
        const text = plain([a.company, a.role, a.city, a.country && countryName(a.country), a.source, a.notes].filter(Boolean).join(' '))
        return words.every((w) => text.includes(w))
      })
      .sort((a, b) => (b.appliedAt ?? '9').localeCompare(a.appliedAt ?? '9') || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
  }, [applications, country, status, query])
  const toggleCountry = useCallback((code: string) => setCountry((c) => (c === code ? null : code)), [])
  const open = applications.find((a) => a.id === openId)
  const readOnly = store?.readOnly ?? true
  const countries = [...m.byCountry].sort((a, b) => b[1] - a[1] || countryName(a[0]).localeCompare(countryName(b[0]), 'es'))

  if (!store) return <main><p className="loading" role="status">{error || 'Cargando tus postulaciones…'}</p></main>

  const stat = (label: string, value: string | number, hint?: string) => (
    <div><dt>{label}</dt><dd>{value}{hint && <small>{hint}</small>}</dd></div>
  )
  return (
    <main>
      <header className="top">
        <h1>Applymatic</h1>
        {!readOnly && <button className="primary" onClick={() => setForm('new')}>Nueva postulación</button>}
      </header>
      {error && <p className="notice" role="alert">{error}</p>}
      {store.issues.length > 0 && (
        <div className="notice" role="alert">
          <strong>Hay entradas con errores en data/applications.json. No se muestran hasta corregirlas:</strong>
          <ul>{store.issues.map((i) => <li key={i}>{i}</li>)}</ul>
        </div>
      )}

      <section className="hero" aria-label="Resumen">
        <div className="total"><strong>{m.total}</strong><span>{m.total === 1 ? 'postulación enviada' : 'postulaciones enviadas'}</span></div>
        <dl className="stats">
          {stat('Hoy', m.today)}
          {stat('Esta semana', m.week)}
          {stat('En proceso', m.active)}
          {stat('Respuestas', m.responseRate === null ? '–' : `${m.responseRate}%`, m.total ? `${m.responses} de ${m.total}` : undefined)}
          {stat('Países', m.byCountry.size)}
        </dl>
      </section>

      <WorldMap counts={m.byCountry} selected={country} onSelect={toggleCountry} />
      <div className="under-map">
        {countries.length > 0 ? (
          <div className="chips" role="group" aria-label="Filtrar por país">
            {countries.map(([code, count]) => (
              <button key={code} aria-pressed={country === code} onClick={() => toggleCountry(code)}>{countryName(code)} <b>{count}</b></button>
            ))}
            {m.withoutCountry > 0 && <span className="muted">{m.withoutCountry} sin país</span>}
          </div>
        ) : <p className="muted">Cada país se enciende cuando registrás una postulación ahí.</p>}
        <div className="legend" aria-label="Postulaciones por país">
          {['1', '2 a 4', '5 a 9', '10 o más'].map((label, i) => <span key={label}><i className={`l${i + 1}`} />{label}</span>)}
        </div>
      </div>

      {applications.length > 0 && (
        <div className="panels">
          <DailyChart days={m.days} />
          <StatusChart applications={applications} />
          <section className="panel">
            <h2>Próximos pasos</h2>
            {m.upcoming.length ? (
              <ul className="steps">
                {m.upcoming.slice(0, 5).map((a) => (
                  <li key={a.id}><button onClick={() => setOpenId(a.id)}>
                    <time>{shortDate(a.nextStepDate!)}{a.nextStepDate! < day && ' (vencido)'}{a.nextStepDate === day && ' (hoy)'}</time>
                    <span>{a.company}{a.nextStep && `: ${a.nextStep}`}</span>
                  </button></li>
                ))}
              </ul>
            ) : <p className="muted">Abrí una postulación para agendar cuándo volver a escribir.</p>}
          </section>
        </div>
      )}

      <section aria-labelledby="list-title">
        <div className="list-head">
          <h2 id="list-title">Postulaciones{country && ` en ${countryName(country)}`}</h2>
          {applications.length > 0 && (
            <div className="filters">
              <input type="search" aria-label="Buscar" placeholder="Buscar empresa, puesto o país" value={query} onChange={(e) => setQuery(e.target.value)} />
              <select aria-label="Filtrar por estado" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">Todos los estados</option>
                {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
              {(country || status || query) && <button className="quiet" onClick={() => { setCountry(null); setStatus(''); setQuery('') }}>Quitar filtros</button>}
            </div>
          )}
        </div>
        {applications.length === 0 && (
          <div className="empty">
            <p>Todavía no registraste ninguna postulación.</p>
            {!readOnly && <button className="primary" onClick={() => setForm('new')}>Registrar la primera</button>}
          </div>
        )}
        {applications.length > 0 && !list.length && <p className="empty">Ninguna postulación coincide con estos filtros.</p>}
        <ul className="list">
          {list.map((a) => (
            <li key={a.id}>
              <button className="open" onClick={() => setOpenId(a.id)}><strong>{a.company}</strong><span>{a.role}</span></button>
              <div className="where">
                <span>{[a.city, a.country && countryName(a.country)].filter(Boolean).join(', ') || 'Sin país'}</span>
                <span className="muted">{[a.workMode && MODE_LABEL[a.workMode], a.timezone && `${utcLabel(a.timezone, now)}, ${localTime(a.timezone, now)}`].filter(Boolean).join(' · ')}</span>
              </div>
              <div className="when">
                <span className={`status ${a.status}`}>{STATUS_LABEL[a.status]}</span>
                <span className="muted">{a.appliedAt ? shortDate(a.appliedAt) : 'Sin enviar'}</span>
              </div>
              <div className="links">
                {a.url && <a href={a.url} target="_blank" rel="noreferrer" aria-label={`Ver oferta de ${a.company}`}>Ver oferta</a>}
                {(a.coverLetter || a.coverLetterFile) && <span className="muted">Con carta</span>}
              </div>
            </li>
          ))}
        </ul>
      </section>
      {readOnly && <p className="muted">Esta es una copia publicada, en modo lectura.</p>}

      {open && form !== 'edit' && (
        <ApplicationDetail key={open.id} application={open} readOnly={readOnly} onClose={() => setOpenId(null)} onEdit={() => setForm('edit')} onChanged={refresh} />
      )}
      {(form === 'new' || (form === 'edit' && open)) && (
        <ApplicationForm initial={form === 'edit' ? open : undefined} onClose={() => { setForm(null); refresh() }} onSaved={() => { setForm(null); refresh() }} />
      )}
    </main>
  )
}
