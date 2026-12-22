// Elige dónde se guardan los datos: el repo conectado, los archivos locales (npm start) o la demo.
import guide from '../data-guide.md?raw'
import { createDemoBackend } from './demo.ts'
import { createGitHubBackend, type Backend, type Connection } from './github.ts'
import type { Application, Draft } from './types.ts'

export type Source = 'github' | 'local' | 'demo'
export interface Store {
  applications: Application[]
  issues: string[]
  source: Source
  repo?: string
}

const KEY = 'applymatic-github'
export function savedConnection(): Connection | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return value?.repo && value?.token ? value : null
  } catch {
    return null
  }
}

async function request(path: string, init?: RequestInit) {
  const res = await fetch(`./api/${path}`, init).catch(() => null)
  if (res?.ok) return res
  const body = await res?.json().catch(() => null)
  throw new Error(body?.error ?? 'Applymatic no responde. Fijate si sigue abierto en la terminal.')
}
const send = (path: string, method: string, body: Draft) =>
  request(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json())
const local: Backend = {
  load: async () => (await request('applications', { cache: 'no-store' })).json(),
  create: (draft) => send('applications', 'POST', draft),
  update: (id, draft) => send(`applications/${id}`, 'PATCH', draft),
  remove: async (id) => { await request(`applications/${id}`, { method: 'DELETE' }) },
  uploadLetter: async (id, file) =>
    (await request(`applications/${id}/letter?name=${encodeURIComponent(file.name)}`, { method: 'PUT', body: file })).json(),
  getLetter: async (name) => (await request(`letters/${encodeURIComponent(name)}`)).blob(),
}

let current: Promise<{ source: Source; backend: Backend; repo?: string }> | null = null
async function choose() {
  const connection = savedConnection()
  if (connection) return { source: 'github' as const, backend: createGitHubBackend(connection), repo: connection.repo }
  const res = await fetch('./api/applications', { cache: 'no-store' }).catch(() => null)
  if (res?.headers.get('content-type')?.includes('json')) return { source: 'local' as const, backend: local }
  return { source: 'demo' as const, backend: createDemoBackend() }
}
const active = () => (current ??= choose())
const backend = async () => (await active()).backend

export async function connect(connection: Connection) {
  const next = createGitHubBackend(connection)
  await next.connect(guide)
  localStorage.setItem(KEY, JSON.stringify(connection))
  current = Promise.resolve({ source: 'github', backend: next, repo: connection.repo })
}
export function disconnect() {
  localStorage.removeItem(KEY)
  current = null
}

export async function load(): Promise<Store> {
  const { source, backend: b, repo } = await active()
  return { ...(await b.load()), source, repo }
}
export const create = async (draft: Draft) => (await backend()).create(draft)
export const update = async (id: string, draft: Draft) => (await backend()).update(id, draft)
export const remove = async (id: string) => (await backend()).remove(id)
export const uploadLetter = async (id: string, file: File) => (await backend()).uploadLetter(id, file)
export async function downloadLetter(a: Application) {
  const name = a.coverLetterFile!
  const url = URL.createObjectURL(await (await backend()).getLetter(name))
  const link = document.createElement('a')
  link.href = url
  link.download = `Carta ${a.company.replace(/[\\/:*?"<>|]/g, ' ')}${name.slice(name.lastIndexOf('.'))}`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
