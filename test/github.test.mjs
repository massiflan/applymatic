import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { createGitHubBackend, parseRepo } from '../src/github.ts'

// GitHub de mentira: archivos con sha, rechazo de versiones viejas y lecturas demoradas.
let gh
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
beforeEach(() => {
  gh = { files: new Map(), n: 0, private: true, canWrite: true, exists: true, stale: null, commits: 0 }
  globalThis.fetch = async (url, { method = 'GET', body, headers } = {}) => {
    if (headers.authorization !== 'Bearer buena') return json(401, {})
    if (!gh.exists) return json(404, {})
    const path = url.replace('https://api.github.com/repos/yo/datos', '')
    if (path === '') return json(200, { private: gh.private })
    if (method !== 'GET' && !gh.canWrite) return json(403, {})
    if (path === '/git/blobs') return json(201, {})
    const name = decodeURIComponent(path.replace('/contents/', ''))
    if (name === 'cover-letters') {
      const list = [...gh.files].filter(([k]) => k.startsWith('cover-letters/')).map(([k, f]) => ({ name: k.slice(14), sha: f.sha }))
      return list.length ? json(200, list) : json(404, {})
    }
    const file = gh.files.get(name)
    if (method === 'GET') {
      const shown = name === 'applications.json' && gh.stale ? gh.stale : file
      if (!shown) return json(404, {})
      if (headers.accept.includes('raw')) return new Response(Buffer.from(shown.content, 'base64'))
      return json(200, { ...shown, encoding: 'base64' })
    }
    const { sha, content } = JSON.parse(body)
    if (file && !sha) return json(422, {})
    if (file?.sha !== sha) return json(409, {})
    gh.commits++
    if (method === 'DELETE') {
      gh.files.delete(name)
      return json(200, {})
    }
    const saved = { sha: `s${++gh.n}`, content }
    gh.files.set(name, saved)
    return json(200, { content: { sha: saved.sha } })
  }
})
const open = (token = 'buena') => createGitHubBackend({ repo: 'yo/datos', token }, async () => {})
const base = { company: 'Ñandú', role: 'Dev' }

test('prepara un repo vacío y conserva los datos de uno existente', async () => {
  const a = open()
  await a.connect('guía')
  assert.deepEqual([...gh.files.keys()], ['applications.json', 'AGENTS.md'])
  await a.create(base)
  const commits = gh.commits
  const b = open()
  await b.connect('guía')
  assert.equal(gh.commits, commits)
  assert.equal((await b.load()).applications[0].company, 'Ñandú')
})

test('rechaza repos públicos y claves sin permiso, vencidas o sin acceso', async () => {
  gh.private = false
  await assert.rejects(open().connect(''), /público/)
  assert.equal(gh.files.size, 0)
  gh.private = true
  gh.canWrite = false
  await assert.rejects(open().connect(''), /permiso/)
  await assert.rejects(open('mala').load(), /venció/)
  gh.exists = false
  await assert.rejects(open().load(), /No se encontró/)
})

test('dos dispositivos guardando a la vez no se pisan', async () => {
  const [a, b] = [open(), open()]
  await a.connect('')
  await Promise.all([a.create(base), b.create(base), a.create(base), b.create(base)])
  assert.equal((await open().load()).applications.length, 4)
})

test('una lectura demorada de GitHub no oculta lo recién guardado', async () => {
  const a = open()
  await a.connect('')
  gh.stale = gh.files.get('applications.json')
  await a.create(base)
  assert.equal((await a.load()).applications.length, 1)
  await a.create(base)
  gh.stale = null
  assert.equal((await a.load()).applications.length, 2)
})

test('no pisa un archivo mal escrito', async () => {
  gh.files.set('applications.json', { sha: 'x', content: btoa('{ roto') })
  await assert.rejects(open().create(base), /JSON válido/)
  assert.equal(gh.files.get('applications.json').sha, 'x')
})

test('adjunta, reemplaza, descarga y borra la carta', async () => {
  const a = open()
  await a.connect('')
  const { id } = await a.create(base)
  await a.uploadLetter(id, new File(['uno'], 'a.txt'))
  await a.uploadLetter(id, new File(['dos'], 'b.txt'))
  assert.equal(await (await a.getLetter(`${id}.txt`)).text(), 'dos')
  assert.equal((await a.uploadLetter(id, new File(['tres'], 'c.PDF'))).coverLetterFile, `${id}.pdf`)
  assert.deepEqual([...gh.files.keys()].filter((k) => k.startsWith('cover')), [`cover-letters/${id}.pdf`])
  await a.remove(id)
  assert.deepEqual([...gh.files.keys()], ['applications.json', 'AGENTS.md'])
})

test('entiende el repo escrito de varias formas', () => {
  assert.equal(parseRepo('https://github.com/yo/datos.git'), 'yo/datos')
  assert.equal(parseRepo(' yo/applymatic-data '), 'yo/applymatic-data')
  assert.equal(parseRepo('datos'), null)
})
