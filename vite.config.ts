import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import {createRequire} from 'node:module'
const {localAPI}=createRequire(import.meta.url)('./server/local.cjs')
export default defineConfig({
  plugins:[react(),{name:'note-one-local',configureServer(server){server.middlewares.use(localAPI())}}],
})
