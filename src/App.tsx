import { useCallback, useEffect, useMemo, useState } from 'react'
import { ApplicationDetail } from './ApplicationDetail.tsx'
import { ApplicationForm } from './ApplicationForm.tsx'
import { disconnect, load, type Store } from './api.ts'
import { ConnectDialog } from './ConnectDialog.tsx'
import { DailyChart, StatusChart } from './Charts.tsx'
import { shortDate } from './format.ts'
import { getMetrics, isoDay, isSent } from './metrics.ts'
import { countryName, flag, localTime, utcLabel } from './places.ts'
import { matcher, parseQuery } from './search.ts'
import { StatusSelect } from './StatusSelect.tsx'
import { MODE_LABEL, STATUS_LABEL, STATUSES } from './types.ts'
import { WorldMap } from './WorldMap.tsx'

export function App() {
  const [store, setStore] = useState<Store | null>(null)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => new Date())
  const [country, setCountry] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState<'new' | 'edit' | 'connect' | null>(null)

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
  const source = store?.source
  // Así aparece solo lo que cargue un agente mientras la página está abierta.
  useEffect(() => {
    refresh()
    const tick = () => document.visibilityState === 'visible' && refresh()
    const timer = setInterval(tick, source === 'github' ? 30_000 : 10_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [refresh, source])

  const applications = useMemo(() => store?.applications ?? [], [store])
  const day = isoDay(now)
  const m = useMemo(() => getMetrics(applications, new Date(`${day}T12:00:00`)), [applications, day])
  const list = useMemo(() => {
    return applications
      .filter((a) => !country || (a.country === country && isSent(a)))
      .filter((a) => !status || a.status === status)
      .filter(matcher(query))
      .sort((a, b) => (b.appliedAt ?? '9').localeCompare(a.appliedAt ?? '9') || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
  }, [applications, country, status, query])
  const toggleCountry = useCallback((code: string) => setCountry((c) => (c === code ? null : code)), [])
  const searching = query.trim() !== ''
  const related = parseQuery(query).terms.flatMap((group) => group.slice(1))
  const open = applications.find((a) => a.id === openId)
  const countries = [...m.byCountry].sort((a, b) => b[1] - a[1] || countryName(a[0]).localeCompare(countryName(b[0]), 'es'))

  const connecting = form === 'connect' && <ConnectDialog fromLocal={source === 'local'} onClose={() => setForm(null)} onConnected={() => { setForm(null); refresh() }} />
  if (!store) {
    return (
      <main>
        <div className="loading">
          <p role="status">{error || 'Cargando tus postulaciones…'}</p>
          {error && <button onClick={() => setForm('connect')}>Revisar la conexión con GitHub</button>}
        </div>
        {connecting}
      </main>
    )
  }

  const stat = (label: string, value: string | number, hint?: string) => (
    <div><dt>{label}</dt><dd>{value}{hint && <small>{hint}</small>}</dd></div>
  )
  return (
    <main>
      <header className="top">
        <h1>Applymatic</h1>
        {applications.length > 0 && (
          <input type="search" aria-label="Buscar postulaciones" placeholder="Buscar puesto, empresa o país" value={query} onChange={(e) => setQuery(e.target.value)} />
        )}
        <button className="primary" onClick={() => setForm('new')}>Nueva postulación</button>
      </header>
      {source === 'demo' && (
        <div className="demo">
          <p><strong>Estás viendo una demo con datos ficticios.</strong> Podés probar todo: los cambios se borran al recargar.</p>
          <button onClick={() => setForm('connect')}>Usar con mis datos</button>
        </div>
      )}
      {error && (
        <div className="notice" role="alert">
          <p>{error}</p>
          {source === 'github' && <button onClick={() => setForm('connect')}>Revisar la conexión</button>}
        </div>
      )}
      {store.issues.length > 0 && (
        <div className="notice" role="alert">
          <strong>Hay entradas con errores en applications.json. No se muestran hasta corregirlas:</strong>
          <ul>{store.issues.map((i) => <li key={i}>{i}</li>)}</ul>
        </div>
      )}

      {/* Al buscar, los resultados quedan justo debajo del buscador. */}
      {!searching && <>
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
              <button key={code} aria-pressed={country === code} onClick={() => toggleCountry(code)}><span className="flag" aria-hidden="true">{flag(code)}</span> {countryName(code)} <b>{count}</b></button>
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

      </>}

      <section aria-labelledby="list-title">
        <div className="list-head">
          <div>
            <h2 id="list-title">{searching ? 'Resultados' : 'Postulaciones'}{country && ` en ${countryName(country)}`}</h2>
            <p className="muted" role="status">
              {searching && `${list.length} ${list.length === 1 ? 'postulación' : 'postulaciones'}${related.length ? `. También busca: ${related.slice(0, 6).join(', ')}${related.length > 6 ? '…' : ''}` : ''}`}
            </p>
          </div>
          {applications.length > 0 && (
            <div className="filters">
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
            <button className="primary" onClick={() => setForm('new')}>Registrar la primera</button>
          </div>
        )}
        {applications.length > 0 && !list.length && <p className="empty">Ninguna postulación coincide con estos filtros.</p>}
        <ul className="list">
          {list.map((a) => (
            <li key={a.id}>
              <button className="open" onClick={() => setOpenId(a.id)}><strong>{a.country && <><span className="flag" aria-hidden="true">{flag(a.country)}</span> </>}{a.company}</strong><span>{a.role}</span></button>
              <div className="where">
                <span>{[a.city, a.country && countryName(a.country)].filter(Boolean).join(', ') || 'Sin país'}</span>
                <span className="muted">{[a.workMode && MODE_LABEL[a.workMode], a.timezone && `${utcLabel(a.timezone, now)}, ${localTime(a.timezone, now)}`].filter(Boolean).join(' · ')}</span>
              </div>
              <div className="when">
                <StatusSelect application={a} onChanged={refresh} />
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
      <footer className="source muted">
        {source === 'github' && <><span>Guardando en <a href={`https://github.com/${store.repo}`} target="_blank" rel="noreferrer">{store.repo}</a></span>
          <button className="quiet" onClick={() => { disconnect(); setStore(null); setCountry(null); refresh() }}>Desconectar este dispositivo</button></>}
        {source === 'local' && <><span>Guardando en esta computadora</span>
          <button className="quiet" onClick={() => setForm('connect')}>Guardar en GitHub</button></>}
      </footer>

      {open && form !== 'edit' && (
        <ApplicationDetail key={open.id} application={open} keepsHistory={source === 'github'} onClose={() => setOpenId(null)} onEdit={() => setForm('edit')} onChanged={refresh} />
      )}
      {connecting}
      {(form === 'new' || (form === 'edit' && open)) && (
        <ApplicationForm initial={form === 'edit' ? open : undefined} onClose={() => { setForm(null); refresh() }} onSaved={() => { setForm(null); refresh() }} />
      )}
    </main>
  )
}
