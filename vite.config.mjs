import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { handleApi } from './server/api.mjs'

const localApi = {
  name: 'applymatic-api',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (!(await handleApi(req, res))) next()
    })
  },
}

export default defineConfig({ base: './', plugins: [react(), localApi] })
