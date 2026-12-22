// API local. Se monta tanto en `npm run dev` como en `npm start`.
import { readFile } from 'node:fs/promises'
import { isIP } from 'node:net'
import path from 'node:path'
import { LETTER_TYPES, MAX_LETTER, StoreError } from '../shared/model.mjs'
import { create, lettersDir, readStore, remove, saveLetter, update } from './store.mjs'

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_LETTER) throw new StoreError('El archivo supera los 10 MB', 413)
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function readJson(req) {
  try {
    return JSON.parse((await readBody(req)).toString('utf8'))
  } catch (e) {
    throw e instanceof StoreError ? e : new StoreError('El cuerpo no es JSON válido')
  }
}

// No hay login, así que otra web abierta en el navegador no debe poder leer ni cambiar los datos.
function assertLocal(req) {
  const host = req.headers.host ?? ''
  let name = ''
  try {
    name = new URL(`http://${host}`).hostname.replace(/^\[|\]$/g, '')
  } catch { /* queda vacío y se rechaza */ }
  const allowed = name === 'localhost' || isIP(name) || name === process.env.APPLYMATIC_HOST
  const origin = req.headers.origin
  let sameOrigin = !origin
  try {
    sameOrigin ||= new URL(origin).host === host
  } catch { /* origen opaco: se rechaza */ }
  if (!allowed || !sameOrigin) throw new StoreError('Origen no permitido', 403)
}

/** Devuelve true si atendió el pedido. */
export async function handleApi(req, res) {
  const url = new URL(req.url, 'http://local')
  if (!url.pathname.startsWith('/api/')) return false
  try {
    assertLocal(req)
    const [, , resource, id, sub] = url.pathname.split('/')
    const route = `${req.method} ${resource}${id ? '/:id' : ''}${sub ? `/${sub}` : ''}`
    if (route === 'GET applications') send(res, 200, await readStore())
    else if (route === 'POST applications') send(res, 201, await create(await readJson(req)))
    else if (route === 'PATCH applications/:id') send(res, 200, await update(id, await readJson(req)))
    else if (route === 'DELETE applications/:id') {
      await remove(id)
      send(res, 200, { ok: true })
    } else if (route === 'PUT applications/:id/letter') {
      send(res, 200, await saveLetter(id, url.searchParams.get('name') ?? '', await readBody(req)))
    } else if (route === 'GET letters/:id') {
      const name = path.basename(decodeURIComponent(id))
      const ext = path.extname(name)
      if (!LETTER_TYPES.includes(ext)) throw new StoreError('No existe esa carta', 404)
      const content = await readFile(path.join(lettersDir(), name)).catch(() => {
        throw new StoreError('No existe esa carta', 404)
      })
      const type = { '.pdf': 'application/pdf', '.docx': 'application/octet-stream' }[ext] ?? 'text/plain; charset=utf-8'
      res.writeHead(200, { 'content-type': type, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' })
      res.end(content)
    } else throw new StoreError('Ruta desconocida', 404)
  } catch (e) {
    if (!(e instanceof StoreError)) console.error(e)
    send(res, e.status ?? 500, { error: e instanceof StoreError ? e.message : 'Error interno' })
  }
  return true
}
