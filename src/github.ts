// Guarda los datos en un repo privado de GitHub, directo desde el navegador.
import { addTo, formatStore, letterName, parseStore, removeFrom, setLetter, splitStore, updateIn } from '../shared/model.mjs'
import type { Application, Draft } from './types.ts'

export interface Connection {
  repo: string
  token: string
}
interface Version {
  sha?: string
  text: string | null
}
const DATA = 'applications.json'

export class GitHubError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** Acepta "usuario/repo" o el link completo. */
export function parseRepo(value: string) {
  const m = /^(?:https?:\/\/github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(value.trim())
  return m ? `${m[1]}/${m[2]}` : null
}

export function encode(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}
const encodeText = (text: string) => encode(new TextEncoder().encode(text))
const decodeText = (base64: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(base64.replace(/\s/g, '')), (c) => c.charCodeAt(0)))

export function createGitHubBackend(connection: Connection, wait = (ms: number) => new Promise((r) => setTimeout(r, ms))) {
  const root = `https://api.github.com/repos/${connection.repo}`

  async function send(path: string, init: RequestInit = {}, accept = 'application/vnd.github+json') {
    const res = await fetch(root + path, {
      ...init,
      cache: 'no-store',
      headers: { accept, authorization: `Bearer ${connection.token}`, 'x-github-api-version': '2022-11-28' },
    }).catch(() => {
      throw new GitHubError('No se pudo conectar con GitHub. Revisá tu conexión a internet.', 0)
    })
    if (res.ok) return res
    const limited = res.status === 429 || res.headers.get('x-ratelimit-remaining') === '0'
    throw new GitHubError(
      limited ? 'GitHub pidió esperar por exceso de pedidos. Probá de nuevo en unos minutos.'
        : res.status === 401 ? 'La clave de GitHub no es válida o venció. Creá una nueva y volvé a conectar.'
        : res.status === 403 ? 'La clave no tiene permiso para guardar en ese repo. Necesita "Contents: Read and write".'
        : res.status === 404 ? 'No se encontró el repo, o la clave no tiene acceso a él.'
        : `GitHub respondió con un error (${res.status}).`,
      limited ? 429 : res.status)
  }
  const write = (path: string, method: string, body: object) => send(path, { method, body: JSON.stringify(body) })

  // GitHub puede seguir devolviendo la versión anterior unos segundos después de guardar.
  let latest: Version | null = null
  const replaced = new Map<string, number>()

  async function fetchVersion(): Promise<Version> {
    try {
      const file = await (await send(`/contents/${DATA}`)).json()
      // Más de 1 MB: el contenido se pide aparte.
      const content = file.encoding === 'base64' ? file.content : (await (await send(`/git/blobs/${file.sha}`)).json()).content
      return { sha: file.sha, text: decodeText(content) }
    } catch (e) {
      if (!(e instanceof GitHubError) || e.status !== 404) throw e
      await send('') // Si el repo tampoco responde, falla acá en vez de mostrar una lista vacía.
      return { text: null }
    }
  }
  async function read() {
    const found = await fetchVersion()
    const at = replaced.get(found.sha ?? '')
    if (latest && at && Date.now() - at < 60_000) return latest
    return (latest = found)
  }

  // Los cambios se guardan de a uno. Si otro dispositivo guardó antes, se vuelve a aplicar sobre su versión.
  let queue: Promise<unknown> = Promise.resolve()
  function inOrder<T>(task: () => Promise<T>): Promise<T> {
    const result = queue.then(task)
    queue = result.catch(() => {})
    return result
  }
  async function change<T>(message: string, fn: (data: ReturnType<typeof parseStore>) => T): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const current = await read()
      const data = parseStore(current.text)
      const result = fn(data)
      const text = formatStore(data)
      try {
        const saved = await (await write(`/contents/${DATA}`, 'PUT', { message, content: encodeText(text), sha: current.sha })).json()
        replaced.set(current.sha ?? '', Date.now())
        latest = { sha: saved.content.sha, text }
        replaced.delete(saved.content.sha)
        return result
      } catch (e) {
        const conflict = e instanceof GitHubError && (e.status === 409 || e.status === 422)
        if (!conflict) throw e
        if (attempt >= 5) throw new GitHubError('Otro dispositivo está guardando cambios. Probá de nuevo.', 409)
        await wait(400 * (attempt + 1))
      }
    }
  }

  const letterPath = (name: string) => `/contents/cover-letters/${encodeURIComponent(name)}`
  const letterSha = async (name: string): Promise<string | undefined> => {
    const files: { name: string; sha: string }[] = await send('/contents/cover-letters').then((r) => r.json(), (e) => {
      if (e.status === 404) return []
      throw e
    })
    return files.find((f) => f.name === name)?.sha
  }
  // La postulación ya se guardó: si no se puede borrar el archivo viejo, no se pierde nada.
  const deleteLetter = async (name?: string | null) => {
    if (!name) return
    try {
      const sha = await letterSha(name)
      if (sha) await write(letterPath(name), 'DELETE', { message: 'Quitar carta', sha })
    } catch (e) {
      console.warn('No se pudo borrar la carta anterior', e)
    }
  }

  return {
    /** Comprueba repo, privacidad y permiso de escritura; en un repo nuevo crea los archivos iniciales. */
    async connect(guide: string) {
      const info = await (await send('')).json()
      if (!info.private) throw new GitHubError('Ese repo es público y cualquiera vería tus postulaciones. Hacelo privado y volvé a intentar.', 400)
      const current = await read()
      if (current.text === null) {
        await inOrder(() => change('Preparar datos de Applymatic', () => null))
        await write('/contents/AGENTS.md', 'PUT', { message: 'Agregar guía para agentes de IA', content: encodeText(guide) })
          .catch((e) => { if (e.status !== 422 && e.status !== 409) throw e }) // Ya existía.
      } else {
        parseStore(current.text)
        await write('/git/blobs', 'POST', { content: 'prueba de permiso', encoding: 'utf-8' }) // No crea ningún commit.
      }
    },
    async load() {
      return splitStore(parseStore((await read()).text))
    },
    create: (draft: Draft): Promise<Application> => inOrder(() => change('Registrar postulación', (d) => addTo(d, draft))),
    update: (id: string, draft: Draft): Promise<Application> => inOrder(() => change('Actualizar postulación', (d) => updateIn(d, id, draft))),
    remove: (id: string): Promise<void> => inOrder(async () => {
      const removed = await change('Eliminar postulación', (d) => removeFrom(d, id))
      await deleteLetter(removed.coverLetterFile)
    }),
    uploadLetter: (id: string, file: File): Promise<Application> => inOrder(async () => {
      const name = letterName(id, file.name, file.size)
      const content = encode(new Uint8Array(await file.arrayBuffer()))
      await write(letterPath(name), 'PUT', { message: 'Adjuntar carta', content, sha: await letterSha(name) })
      const { application, previous } = await change('Anotar carta adjunta', (d) => setLetter(d, id, name))
      await deleteLetter(previous)
      return application
    }),
    async getLetter(name: string) {
      return (await send(letterPath(name), {}, 'application/vnd.github.raw+json')).blob()
    },
  }
}
export type Backend = Omit<ReturnType<typeof createGitHubBackend>, 'connect'>
