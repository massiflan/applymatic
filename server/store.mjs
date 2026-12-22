// Lectura, validación y escritura de data/applications.json.
// La usan la página (server/api.mjs) y los agentes (scripts/app.mjs).
import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const STATUSES = ['saved', 'applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn']
export const WORK_MODES = ['remote', 'hybrid', 'onsite']
export const LETTER_TYPES = ['.pdf', '.docx', '.md', '.txt']
const TEXT_FIELDS = ['company', 'role', 'url', 'city', 'salary', 'source', 'contact', 'coverLetter', 'notes', 'nextStep']
const FIELDS = [...TEXT_FIELDS, 'country', 'timezone', 'workMode', 'status', 'appliedAt', 'nextStepDate']

export class StoreError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

export const dataDir = () =>
  path.resolve(process.env.APPLYMATIC_DATA ?? fileURLToPath(new URL('../data', import.meta.url)))
export const lettersDir = () => path.join(dataDir(), 'cover-letters')
const file = () => path.join(dataDir(), 'applications.json')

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
  optional('coverLetterFile', (v) => typeof v === 'string' && v === path.basename(v) && LETTER_TYPES.includes(path.extname(v)), 'nombre de archivo no válido')
  if (!STATUSES.includes(a.status)) errors.push(`status: tiene que ser ${STATUSES.join(', ')}`)
  else if (a.status !== 'saved' && !a.appliedAt) errors.push('appliedAt: falta la fecha de postulación')
  if (a.history !== undefined && !(Array.isArray(a.history) && a.history.every((h) =>
    h && isDate(h.date) && STATUSES.includes(h.status) && (h.note === undefined || typeof h.note === 'string')))) {
    errors.push('history: cada entrada necesita date, status y, si querés, note en texto')
  }
  return errors
}

async function readRaw() {
  let text
  try {
    text = await readFile(file(), 'utf8')
  } catch (e) {
    if (e.code === 'ENOENT') return { version: 1, applications: [] }
    throw e
  }
  let parsed
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch (e) {
    throw new StoreError(`data/applications.json no es JSON válido: ${e.message}`, 500)
  }
  if (!Array.isArray(parsed?.applications)) {
    throw new StoreError('data/applications.json necesita una lista "applications"', 500)
  }
  return parsed
}

/** Las entradas con errores no se muestran, pero tampoco se borran: se informan en `issues`. */
export async function readStore() {
  const seen = new Set()
  const applications = []
  const issues = []
  for (const [i, a] of (await readRaw()).applications.entries()) {
    const errors = validate(a)
    if (seen.has(a?.id)) errors.push('id: está repetido')
    seen.add(a?.id)
    if (errors.length) issues.push(`${a?.company || `Entrada ${i + 1}`}: ${errors.join('; ')}`)
    else applications.push({ history: [], ...a })
  }
  return { applications, issues }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// La página y un agente pueden escribir a la vez desde procesos distintos.
async function withLock(fn) {
  await mkdir(dataDir(), { recursive: true })
  const lock = path.join(dataDir(), '.lock')
  const deadline = Date.now() + 5000
  for (;;) {
    try {
      await (await open(lock, 'wx')).close()
      break
    } catch (e) {
      if (!['EEXIST', 'EPERM', 'EBUSY'].includes(e.code)) throw e
      const info = await stat(lock).catch(() => null)
      if (info && Date.now() - info.mtimeMs > 15000) await unlink(lock).catch(() => {})
      else if (Date.now() > deadline) throw new StoreError('Los datos están ocupados. Probá de nuevo.', 503)
      else await wait(20)
    }
  }
  try {
    return await fn()
  } finally {
    await unlink(lock).catch(() => {})
  }
}

async function writeRaw(data) {
  const tmp = `${file()}.tmp`
  await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`)
  for (let attempt = 0; ; attempt++) {
    try {
      return await rename(tmp, file())
    } catch (e) {
      // En Windows, un antivirus o editor puede tener el archivo abierto un instante.
      if (attempt >= 10 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e
      await wait(30)
    }
  }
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

export const create = (input) => withLock(async () => {
  const data = await readRaw()
  const a = { id: randomUUID(), status: 'applied', ...pick(input), createdAt: new Date().toISOString() }
  if (a.status !== 'saved') a.appliedAt ??= today()
  a.history = [{ date: a.appliedAt ?? today(), status: a.status, ...note(input.event) }]
  assertValid(a)
  data.applications.push(a)
  await writeRaw(data)
  return a
})

const note = (event) => (event?.note ? { note: event.note } : {})

async function change(id, fn) {
  return withLock(async () => {
    const data = await readRaw()
    const i = data.applications.findIndex((a) => a?.id === id)
    if (i < 0) throw new StoreError('No existe esa postulación', 404)
    const next = await fn(data.applications[i])
    if (next) {
      assertValid(next)
      data.applications[i] = next
    } else data.applications.splice(i, 1)
    await writeRaw(data)
    return next
  })
}

/** `event: { date, note }` agrega una entrada al historial; un cambio de estado la agrega siempre. */
export const update = (id, input) => change(id, (old) => {
  const next = { ...old, ...pick(input) }
  if (next.status !== 'saved') next.appliedAt ??= today()
  if (next.status !== old.status || input.event) {
    next.history = [...(old.history ?? []), { date: input.event?.date ?? today(), status: next.status, ...note(input.event) }]
  }
  return next
})

const removeLetter = (name) => name && unlink(path.join(lettersDir(), path.basename(name))).catch(() => {})

export async function remove(id) {
  let letter
  await change(id, (old) => {
    letter = old.coverLetterFile
    return null
  })
  await removeLetter(letter)
}

export async function saveLetter(id, name, content) {
  const ext = path.extname(name).toLowerCase()
  if (!LETTER_TYPES.includes(ext)) throw new StoreError(`La carta tiene que ser ${LETTER_TYPES.join(', ')}`)
  if (!content.length) throw new StoreError('El archivo está vacío')
  let previous
  const next = await change(id, async (old) => {
    previous = old.coverLetterFile
    const coverLetterFile = `${id}${ext}`
    await mkdir(lettersDir(), { recursive: true })
    await writeFile(path.join(lettersDir(), coverLetterFile), content)
    return { ...old, coverLetterFile }
  })
  if (previous !== next.coverLetterFile) await removeLetter(previous)
  return next
}
