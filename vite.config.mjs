import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { handleApi } from './server/api.mjs'
import { lettersDir, readStore } from './server/store.mjs'

const localApi = {
  name: 'applymatic-api',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (!(await handleApi(req, res))) next()
    })
  },
}

// Solo con `npm run build:public`: copia tus datos adentro del sitio, en modo lectura.
const publicSnapshot = {
  name: 'applymatic-snapshot',
  async generateBundle() {
    const store = await readStore()
    if (store.issues.length) this.error(store.issues.join('\n'))
    this.emitFile({ type: 'asset', fileName: 'data.json', source: JSON.stringify(store) })
    const used = new Set(store.applications.map((a) => a.coverLetterFile))
    for (const name of await readdir(lettersDir()).catch(() => [])) {
      if (used.has(name)) this.emitFile({ type: 'asset', fileName: `letters/${name}`, source: await readFile(path.join(lettersDir(), name)) })
    }
  },
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), localApi, mode === 'public' && publicSnapshot],
}))
