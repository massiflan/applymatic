// Guardado en archivos locales, dentro de data/. Las reglas están en shared/model.mjs.
import { mkdir, open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { addTo, formatStore, letterName, parseStore, removeFrom, setLetter, splitStore, StoreError, updateIn } from '../shared/model.mjs'

export const dataDir = () =>
  path.resolve(process.env.APPLYMATIC_DATA ?? fileURLToPath(new URL('../data', import.meta.url)))
export const lettersDir = () => path.join(dataDir(), 'cover-letters')
const file = () => path.join(dataDir(), 'applications.json')

async function readRaw() {
  try {
    return parseStore(await readFile(file(), 'utf8'))
  } catch (e) {
    if (e.code === 'ENOENT') return parseStore(null)
    throw e
  }
}
export const readStore = async () => splitStore(await readRaw())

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
  await writeFile(tmp, formatStore(data))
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

const change = (fn) => withLock(async () => {
  const data = await readRaw()
  const result = await fn(data)
  await writeRaw(data)
  return result
})
const removeLetter = (name) => name && unlink(path.join(lettersDir(), path.basename(name))).catch(() => {})

export const create = (input) => change((data) => addTo(data, input))
export const update = (id, input) => change((data) => updateIn(data, id, input))
export async function remove(id) {
  await removeLetter((await change((data) => removeFrom(data, id))).coverLetterFile)
}
export async function saveLetter(id, name, content) {
  const target = letterName(id, name, content.length)
  const { application, previous } = await change(async (data) => {
    const result = setLetter(data, id, target)
    await mkdir(lettersDir(), { recursive: true })
    await writeFile(path.join(lettersDir(), target), content)
    return result
  })
  await removeLetter(previous)
  return application
}
