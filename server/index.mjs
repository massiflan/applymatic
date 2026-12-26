// Sirve la página ya compilada (dist/) junto con la API local.
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { handleApi } from './api.mjs'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const lan = process.argv.includes('--lan')
const port = Number(process.env.PORT ?? 4180)
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}

const server = createServer(async (req, res) => {
  try {
    if (await handleApi(req, res)) return
    const { pathname } = new URL(req.url, 'http://local')
    const target = path.join(dist, pathname === '/' ? 'index.html' : decodeURIComponent(pathname))
    if (!target.startsWith(dist + path.sep)) throw new Error('fuera de dist')
    const body = await readFile(target)
    res.writeHead(200, { 'content-type': TYPES[path.extname(target)] ?? 'application/octet-stream', 'x-content-type-options': 'nosniff' })
    res.end(body)
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('No encontrado')
  }
})

server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Applymatic: http://localhost:${port}`)
  if (!lan) return
  for (const net of Object.values(networkInterfaces()).flat()) {
    if (net.family === 'IPv4' && !net.internal) console.log(`Desde el celular (misma red wifi): http://${net.address}:${port}`)
  }
})
