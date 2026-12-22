import type { Application, Draft } from './types.ts'

export interface Store {
  applications: Application[]
  issues: string[]
  /** El sitio publicado trae una copia de los datos y no puede guardar cambios. */
  readOnly: boolean
}

async function request(path: string, init?: RequestInit) {
  const res = await fetch(`./api/${path}`, init)
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new Error(body?.error ?? 'No se pudo guardar. Fijate si Applymatic sigue abierto en la terminal.')
  return body
}
const json = (method: string, body: Draft): RequestInit => ({
  method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})
const isJson = (res: Response) => res.headers.get('content-type')?.includes('json')

export async function load(): Promise<Store> {
  const live = await fetch('./api/applications', { cache: 'no-store' }).catch(() => null)
  if (live && isJson(live)) {
    const body = await live.json()
    if (live.ok) return { ...body, readOnly: false }
    if (body?.error) throw new Error(body.error)
  }
  const copy = await fetch('./data.json', { cache: 'no-cache' }).catch(() => null)
  if (copy?.ok && isJson(copy)) return { ...(await copy.json()), readOnly: true }
  throw new Error('No se pudieron leer tus postulaciones. Fijate si Applymatic sigue abierto en la terminal.')
}

export const create = (draft: Draft): Promise<Application> => request('applications', json('POST', draft))
export const update = (id: string, draft: Draft): Promise<Application> => request(`applications/${id}`, json('PATCH', draft))
export const remove = (id: string) => request(`applications/${id}`, { method: 'DELETE' })
export const uploadLetter = (id: string, file: File): Promise<Application> =>
  request(`applications/${id}/letter?name=${encodeURIComponent(file.name)}`, { method: 'PUT', body: file })
export const letterUrl = (name: string, readOnly: boolean) => `./${readOnly ? '' : 'api/'}letters/${encodeURIComponent(name)}`
