import { useState, type FormEvent, type ReactNode } from 'react'
import * as api from './api.ts'
import { Dialog } from './Dialog.tsx'
import { longDate, shortDate } from './format.ts'
import { isoDay } from './metrics.ts'
import { countryName, differenceLabel, flag, localTime, utcLabel, zoneCity } from './places.ts'
import { StatusSelect } from './StatusSelect.tsx'
import { MODE_LABEL, STATUS_LABEL, STATUSES, type Application, type Status } from './types.ts'

interface Props {
  application: Application
  keepsHistory: boolean
  onClose(): void
  onEdit(): void
  onChanged(): Promise<void>
}

export function ApplicationDetail({ application: a, keepsHistory, onClose, onEdit, onChanged }: Props) {
  const [status, setStatus] = useState<Status>(a.status)
  const [date, setDate] = useState(isoDay(new Date()))
  const [note, setNote] = useState('')
  const [nextStep, setNextStep] = useState(a.nextStep ?? '')
  const [nextStepDate, setNextStepDate] = useState(a.nextStepDate ?? '')
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<unknown>, after?: () => void) {
    setBusy(true)
    setError('')
    try {
      await action()
      after?.()
      await onChanged()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const track = (e: FormEvent) => {
    e.preventDefault()
    if (status === a.status && !note.trim()) return setError('Cambiá el estado o escribí una nota para registrar una novedad.')
    run(() => api.update(a.id, { status, ...(a.appliedAt || status === 'saved' ? {} : { appliedAt: date }), event: { date, note: note.trim() } }), () => setNote(''))
  }
  const plan = (e: FormEvent) => {
    e.preventDefault()
    run(() => api.update(a.id, { nextStep, nextStepDate }))
  }
  const row = (label: string, value: ReactNode) => value && <div><dt>{label}</dt><dd>{value}</dd></div>
  const history = a.history.map((h, i) => ({ ...h, i })).sort((x, y) => y.date.localeCompare(x.date) || y.i - x.i)

  return (
    <Dialog title={a.company} onClose={onClose}>
      <p className="role">{a.role}</p>
      {a.url && <p><a href={a.url} target="_blank" rel="noreferrer">Abrir la oferta laboral</a></p>}
      <dl className="facts">
        {row('Estado', <StatusSelect application={a} onChanged={(next) => { setStatus(next); return onChanged() }} />)}
        {row('Fecha de postulación', a.appliedAt && longDate(a.appliedAt))}
        {row('Lugar', <>{a.country && <><span className="flag" aria-hidden="true">{flag(a.country)}</span> </>}{[a.city, a.country && countryName(a.country)].filter(Boolean).join(', ') || 'Sin país'}</>)}
        {row('Modalidad', a.workMode && MODE_LABEL[a.workMode])}
        {row('Zona horaria', a.timezone && <>{utcLabel(a.timezone)} ({zoneCity(a.timezone)})<br /><span className="muted">Ahora son las {localTime(a.timezone)}, {differenceLabel(a.timezone)}</span></>)}
        {row('Sueldo', a.salary)}
        {row('Dónde la encontraste', a.source)}
        {row('Contacto', a.contact)}
      </dl>

      <h3>Carta de presentación</h3>
      {a.coverLetter && <details><summary>Leer la carta enviada</summary><p className="prose">{a.coverLetter}</p></details>}
      {a.coverLetterFile && <button type="button" disabled={busy} onClick={() => run(() => api.downloadLetter(a))}>Descargar la carta adjunta</button>}
      {!a.coverLetter && !a.coverLetterFile && <p className="muted">No hay ninguna carta registrada.</p>}

      {a.notes && <><h3>Notas</h3><p className="prose">{a.notes}</p></>}

      <h3>Próximo paso</h3>
      <form className="inline" onSubmit={plan}>
        <label>Qué<input value={nextStep} onChange={(e) => setNextStep(e.target.value)} placeholder="Escribir para preguntar novedades" /></label>
        <label>Cuándo<input type="date" value={nextStepDate} onChange={(e) => setNextStepDate(e.target.value)} /></label>
        <button disabled={busy}>Guardar próximo paso</button>
      </form>

      <h3>Seguimiento</h3>
      <form className="inline" onSubmit={track}>
          <label>Estado
            <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
              {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </label>
          <label>Fecha<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="wide">Nota<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Me escribieron para coordinar una llamada" /></label>
          <button disabled={busy}>Registrar novedad</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      <ol className="timeline">
        {history.map((h) => (
          <li key={h.i}><time>{shortDate(h.date)}</time><div>{STATUS_LABEL[h.status]}{h.note && <p className="muted">{h.note}</p>}</div></li>
        ))}
      </ol>

      <footer>
          {confirming
            ? <><span>¿Eliminar esta postulación y su carta? {keepsHistory ? 'Van a seguir en el historial de tu repo.' : 'No se puede deshacer.'}</span>
                <button type="button" className="quiet" onClick={() => setConfirming(false)}>Cancelar</button>
                <button type="button" className="danger" disabled={busy} onClick={() => run(() => api.remove(a.id), onClose)}>Eliminar</button></>
            : <><button type="button" className="quiet" onClick={() => setConfirming(true)}>Eliminar</button>
                <button type="button" onClick={onEdit}>Editar datos</button></>}
      </footer>
    </Dialog>
  )
}
