// Acceso por línea de comandos, pensado para agentes de IA. Guía completa en AGENTS.md.
import { readFile } from 'node:fs/promises'
import { text } from 'node:stream/consumers'
import { create, readStore, saveLetter, update } from '../server/store.mjs'

const [command, ...args] = process.argv.slice(2)
const readInput = async (source) => {
  if (!source) throw new Error('Falta el archivo JSON (o "-" para leer la entrada estándar)')
  const raw = source === '-' ? await text(process.stdin) : await readFile(source, 'utf8')
  return JSON.parse(raw.replace(/^\uFEFF/, ''))
}
const print = (value) => console.log(JSON.stringify(value, null, 2))

try {
  if (command === 'list') print((await readStore()).applications)
  else if (command === 'add') print(await create(await readInput(args[0])))
  else if (command === 'update') print(await update(args[0], await readInput(args[1])))
  else if (command === 'letter') print(await saveLetter(args[0], args[1], await readFile(args[1])))
  else if (command === 'validate') {
    const { applications, issues } = await readStore()
    if (issues.length) throw new Error(issues.join('\n'))
    console.log(`${applications.length} postulaciones, sin errores.`)
  } else {
    throw new Error('Uso: node scripts/app.mjs list | add <json> | update <id> <json> | letter <id> <archivo> | validate')
  }
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
