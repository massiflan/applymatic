// Reglas de los datos, sin dependencias: las comparten la página, el servidor local y scripts/app.mjs.
export const STATUSES = ['saved', 'applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn']
export const WORK_MODES = ['remote', 'hybrid', 'onsite']
export const LETTER_TYPES = ['.pdf', '.docx', '.md', '.txt']
export const MAX_LETTER = 10 * 1024 * 1024
const TEXT_FIELDS = ['company', 'role', 'url', 'city', 'salary', 'source', 'contact', 'coverLetter', 'notes', 'nextStep']
const FIELDS = [...TEXT_FIELDS, 'country', 'timezone', 'workMode', 'status', 'appliedAt', 'nextStepDate']

export class StoreError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

/** Fecha local en formato AAAA-MM-DD. */
export function today(now = new Date()) {
  const two = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}

const isDate = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v)
}
const isZone = (v) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: v })
    return typeof v === 'string'
  } catch {
    return false
  }
}
const isWebUrl = (v) => {
  try {
    return ['http:', 'https:'].includes(new URL(v).protocol)
  } catch {
    return false
  }
}

/** Devuelve la lista de problemas de una postulación (vacía si está bien). */
export function validate(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return ['no es un objeto']
  const errors = []
  const optional = (key, ok, message) => {
    if (a[key] !== undefined && a[key] !== null && a[key] !== '' && !ok(a[key])) errors.push(`${key}: ${message}`)
  }
  if (typeof a.id !== 'string' || !/^[\w-]{1,64}$/.test(a.id)) errors.push('id: falta o tiene caracteres no permitidos')
  for (const key of ['company', 'role']) {
    if (typeof a[key] !== 'string' || !a[key].trim()) errors.push(`${key}: es obligatorio`)
  }
  for (const key of TEXT_FIELDS) optional(key, (v) => typeof v === 'string', 'tiene que ser texto')
  optional('url', isWebUrl, 'tiene que ser un link http o https')
  optional('country', (v) => /^[A-Z]{2}$/.test(v), 'usá el código ISO de dos letras, por ejemplo AR')
  optional('timezone', isZone, 'usá una zona IANA, por ejemplo America/New_York')
  optional('workMode', (v) => WORK_MODES.includes(v), `tiene que ser ${WORK_MODES.join(', ')}`)
  optional('appliedAt', isDate, 'usá AAAA-MM-DD')
  optional('nextStepDate', isDate, 'usá AAAA-MM-DD')
  optional('coverLetterFile', (v) => typeof v === 'string' && /^[\w-]+\.(pdf|docx|md|txt)$/.test(v), 'nombre de archivo no válido')
  if (!STATUSES.includes(a.status)) errors.push(`status: tiene que ser ${STATUSES.join(', ')}`)
  else if (a.status !== 'saved' && !a.appliedAt) errors.push('appliedAt: falta la fecha de postulación')
  if (a.history !== undefined && !(Array.isArray(a.history) && a.history.every((h) =>
    h && isDate(h.date) && STATUSES.includes(h.status) && (h.note === undefined || typeof h.note === 'string')))) {
    errors.push('history: cada entrada necesita date, status y, si querés, note en texto')
  }
  return errors
}

/** Interpreta applications.json. Si está mal escrito, falla en lugar de pisarlo. */
export function parseStore(text) {
  if (text === null) return { version: 1, applications: [] }
  let parsed
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch (e) {
    throw new StoreError(`applications.json no es JSON válido: ${e.message}`, 500)
  }
  if (!Array.isArray(parsed?.applications)) {
    throw new StoreError('applications.json necesita una lista "applications"', 500)
  }
  return parsed
}
export const formatStore = (data) => `${JSON.stringify(data, null, 2)}\n`

/** Las entradas con errores no se muestran, pero tampoco se borran: se informan en `issues`. */
export function splitStore(data) {
  const seen = new Set()
  const applications = []
  const issues = []
  for (const [i, a] of data.applications.entries()) {
    const errors = validate(a)
    if (seen.has(a?.id)) errors.push('id: está repetido')
    seen.add(a?.id)
    if (errors.length) issues.push(`${a?.company || `Entrada ${i + 1}`}: ${errors.join('; ')}`)
    else applications.push({ history: [], ...a })
  }
  return { applications, issues }
}

function pick(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new StoreError('Se esperaba un objeto JSON')
  const unknown = Object.keys(input).filter((k) => !FIELDS.includes(k) && k !== 'event')
  if (unknown.length) throw new StoreError(`Campos desconocidos: ${unknown.join(', ')}`)
  const out = {}
  for (const key of FIELDS) {
    if (input[key] === undefined) continue
    const value = typeof input[key] === 'string' ? input[key].trim() : input[key]
    out[key] = value === '' ? null : value
  }
  return out
}

function assertValid(a) {
  const errors = validate(a)
  if (errors.length) throw new StoreError(errors.join('; '))
}

const note = (event) => (event?.note ? { note: event.note } : {})

/** Agrega una postulación a `data` y la devuelve.
 * @returns {any} */
export function addTo(data, input) {
  const a = { id: crypto.randomUUID(), status: 'applied', ...pick(input), createdAt: new Date().toISOString() }
  if (a.status !== 'saved') a.appliedAt ??= today()
  a.history = [{ date: a.appliedAt ?? today(), status: a.status, ...note(input.event) }]
  assertValid(a)
  data.applications.push(a)
  return a
}

function indexIn(data, id) {
  const i = data.applications.findIndex((a) => a?.id === id)
  if (i < 0) throw new StoreError('No existe esa postulación', 404)
  return i
}

/** `event: { date, note }` agrega una entrada al historial; un cambio de estado la agrega siempre.
 * @returns {any} */
export function updateIn(data, id, input) {
  const i = indexIn(data, id)
  const old = data.applications[i]
  const next = { ...old, ...pick(input) }
  if (next.status !== 'saved') next.appliedAt ??= today()
  if (next.status !== old.status || input.event) {
    next.history = [...(old.history ?? []), { date: input.event?.date ?? today(), status: next.status, ...note(input.event) }]
  }
  assertValid(next)
  data.applications[i] = next
  return next
}

/** Quita una postulación y la devuelve. */
export const removeFrom = (data, id) => data.applications.splice(indexIn(data, id), 1)[0]

export function letterName(id, name, size) {
  const ext = /\.[^.]+$/.exec(name)?.[0].toLowerCase() ?? ''
  if (!LETTER_TYPES.includes(ext)) throw new StoreError(`La carta tiene que ser ${LETTER_TYPES.join(', ')}`)
  if (!size) throw new StoreError('El archivo está vacío')
  if (size > MAX_LETTER) throw new StoreError('El archivo supera los 10 MB', 413)
  return `${id}${ext}`
}

/** Anota el archivo de la carta y devuelve la postulación y el nombre del archivo anterior. */
export function setLetter(data, id, coverLetterFile) {
  const i = indexIn(data, id)
  const previous = data.applications[i].coverLetterFile
  data.applications[i] = { ...data.applications[i], coverLetterFile }
  return { application: data.applications[i], previous: previous === coverLetterFile ? null : previous }
}
