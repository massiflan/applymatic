import { useState, type FormEvent } from 'react'
import * as api from './api.ts'
import { Dialog } from './Dialog.tsx'
import { isoDay } from './metrics.ts'
import { COUNTRIES, utcLabel, zoneCity, zonesFor } from './places.ts'
import { MODE_LABEL, STATUS_LABEL, STATUSES, type Application, type Draft, type Status, type WorkMode } from './types.ts'

const KEYS = ['company', 'role', 'url', 'country', 'city', 'timezone', 'workMode', 'status', 'appliedAt', 'salary',
  'source', 'contact', 'coverLetter', 'notes'] as const
type Values = Record<(typeof KEYS)[number], string>

interface Props {
  initial?: Application
  onClose(): void
  onSaved(a: Application): void
}

export function ApplicationForm({ initial, onClose, onSaved }: Props) {
  const [values, setValues] = useState<Values>(() => ({
    ...(Object.fromEntries(KEYS.map((k) => [k, initial?.[k] ?? ''])) as Values),
    status: initial?.status ?? 'applied',
    appliedAt: initial?.appliedAt ?? (initial ? '' : isoDay(new Date())),
  }))
  // Si la postulación se guardó pero falló la carta, reintentar no debe duplicarla.
  const [saved, setSaved] = useState(initial)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (key: keyof Values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }))
  const text = (key: keyof Values, label: string, extra: object = {}) => (
    <label>{label}<input value={values[key]} onChange={set(key)} {...extra} /></label>
  )
  const isSaved = values.status === 'saved'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const draft: Draft = { ...values, status: values.status as Status, workMode: (values.workMode || null) as WorkMode | null,
        appliedAt: isSaved ? null : values.appliedAt }
      let result = saved ? await api.update(saved.id, draft) : await api.create(draft)
      setSaved(result)
      if (file) result = await api.uploadLetter(result.id, file)
      onSaved(result)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <Dialog title={initial ? 'Editar postulación' : 'Nueva postulación'} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="fields">
          {text('company', 'Empresa', { required: true, autoFocus: true })}
          {text('role', 'Puesto', { required: true })}
          <div className="wide">{text('url', 'Link de la oferta', { type: 'url', placeholder: 'https://' })}</div>
          <label>Estado
            <select value={values.status} onChange={set('status')}>
              {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </label>
          {!isSaved && text('appliedAt', 'Fecha de postulación', { type: 'date', required: true })}
          <label>País
            <select value={values.country} onChange={(e) => {
              const country = e.target.value
              const zones = zonesFor(country)
              setValues((v) => ({ ...v, country, timezone: country && zones.length === 1 ? zones[0] : '' }))
            }}>
              <option value="">Sin país (remoto global)</option>
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </label>
          {text('city', 'Ciudad')}
          <label>Zona horaria
            <select value={values.timezone} onChange={set('timezone')}>
              <option value="">Sin definir</option>
              {zonesFor(values.country, values.timezone).map((z) => <option key={z} value={z}>{utcLabel(z)} · {zoneCity(z)}</option>)}
            </select>
          </label>
          <label>Modalidad
            <select value={values.workMode} onChange={set('workMode')}>
              <option value="">Sin definir</option>
              {Object.entries(MODE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          {text('salary', 'Sueldo', { placeholder: 'USD 2.000 por mes' })}
          {text('source', 'Dónde la encontraste', { placeholder: 'LinkedIn, web de la empresa…' })}
          <div className="wide">{text('contact', 'Contacto', { placeholder: 'Nombre o email de quien recluta' })}</div>
          <label className="wide">Carta de presentación
            <textarea rows={5} value={values.coverLetter} onChange={set('coverLetter')} placeholder="Pegá el texto que enviaste. Si no enviaste carta, dejalo vacío." />
          </label>
          <label className="wide">O adjuntá el archivo (PDF, DOCX, MD o TXT)
            <input type="file" accept=".pdf,.docx,.md,.txt" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            {initial?.coverLetterFile && <small className="muted">Ya hay un archivo adjunto. Si elegís otro, lo reemplaza.</small>}
          </label>
          <label className="wide">Notas<textarea rows={3} value={values.notes} onChange={set('notes')} /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <footer><button className="primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar postulación'}</button></footer>
      </form>
    </Dialog>
  )
}
