import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { promisify } from 'node:util'
import { handleApi } from '../server/api.mjs'
import { create, readStore, remove, saveLetter, update } from '../server/store.mjs'
import { today } from '../shared/model.mjs'

const root = await mkdtemp(path.join(tmpdir(), 'applymatic-'))
let n = 0
beforeEach(() => { process.env.APPLYMATIC_DATA = path.join(root, String(++n)) })
const dir = () => process.env.APPLYMATIC_DATA
const base = { company: 'Acme', role: 'Dev' }

test('crea, cambia de estado con historial y elimina con su carta', async () => {
  const a = await create({ ...base, country: 'AR', timezone: 'America/Argentina/Buenos_Aires' })
  assert.equal(a.appliedAt, today())
  const b = await update(a.id, { status: 'interview', event: { date: '2026-12-22', note: 'Llamada' } })
  assert.deepEqual(b.history.at(-1), { date: '2026-12-22', status: 'interview', note: 'Llamada' })
  await saveLetter(a.id, 'Mi carta.PDF', Buffer.from('pdf'))
  assert.equal((await saveLetter(a.id, 'otra.txt', Buffer.from('txt'))).coverLetterFile, `${a.id}.txt`)
  assert.deepEqual(await readdir(path.join(dir(), 'cover-letters')), [`${a.id}.txt`])
  await remove(a.id)
  assert.deepEqual((await readStore()).applications, [])
  assert.deepEqual(await readdir(path.join(dir(), 'cover-letters')), [])
})

test('rechaza datos no válidos', async () => {
  for (const bad of [{ url: 'javascript:alert(1)' }, { country: 'Argentina' }, { timezone: 'UTC-99' }, { appliedAt: '2026-02-30' }, { status: 'x' }, { company: ' ' }, { otro: 1 }]) {
    await assert.rejects(create({ ...base, ...bad }), undefined, JSON.stringify(bad))
  }
  assert.deepEqual((await readStore()).applications, [])
})

test('no pierde escrituras simultáneas, tampoco entre procesos', async () => {
  await create(base)
  const json = path.join(dir(), 'nueva.json')
  await writeFile(json, JSON.stringify(base))
  const cli = () => promisify(execFile)(process.execPath, ['scripts/app.mjs', 'add', json], { env: process.env })
  await Promise.all([cli(), cli(), cli(), ...Array.from({ length: 10 }, () => create(base))])
  assert.equal((await readStore()).applications.length, 14)
})

test('informa entradas editadas a mano con errores y las conserva', async () => {
  await create(base)
  const file = path.join(dir(), 'applications.json')
  const data = JSON.parse(await readFile(file, 'utf8'))
  data.applications.push({ id: 'mal', company: 'Rota' })
  await writeFile(file, JSON.stringify(data))
  await create(base)
  const store = await readStore()
  assert.equal(store.applications.length, 2)
  assert.match(store.issues[0], /Rota/)
  await writeFile(file, '{ roto')
  await assert.rejects(create(base), /JSON válido/)
  assert.equal(await readFile(file, 'utf8'), '{ roto')
})

let server
before(async () => {
  server = createServer(async (req, res) => { if (!(await handleApi(req, res))) res.end() })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
})
after(async () => {
  server.close()
  await rm(root, { recursive: true, force: true })
})
const status = (headers) => new Promise((resolve, reject) =>
  request({ port: server.address().port, host: '127.0.0.1', path: '/api/applications', headers }, (res) => {
    res.resume()
    resolve(res.statusCode)
  }).on('error', reject).end())

test('la API solo acepta pedidos de la propia página', async () => {
  const host = `localhost:${server.address().port}`
  assert.equal(await status({ host }), 200)
  assert.equal(await status({ host, origin: `http://${host}` }), 200)
  assert.equal(await status({ host, origin: 'https://otra.example' }), 403)
  assert.equal(await status({ host: 'otra.example' }), 403)
})
