import { useState } from 'react'
import * as api from './api.ts'
import { STATUS_LABEL, STATUSES, type Application, type Status } from './types.ts'

interface Props {
  application: Application
  onChanged(status: Status): Promise<void> | void
}

/** Cambia el estado en el momento. El modelo anota el cambio en el seguimiento con la fecha de hoy. */
export function StatusSelect({ application: a, onChanged }: Props) {
  const [saving, setSaving] = useState<Status | null>(null)
  const [error, setError] = useState('')
  async function save(status: Status) {
    setSaving(status)
    setError('')
    try {
      await api.update(a.id, { status })
      await onChanged(status)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(null)
    }
  }
  const shown = saving ?? a.status
  return (
    <>
      <span className={`status ${shown}`}>
        <select aria-label={`Estado de ${a.company}, ${a.role}`} value={shown} disabled={!!saving} onChange={(e) => save(e.target.value as Status)}>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </span>
      {error && <span className="error" role="alert">{error}</span>}
    </>
  )
}
