import { defineConfig, loadEnv } from 'vite'
import tailwind from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const { PORT, WEB_ORIGIN } = loadEnv(mode, process.cwd(), ['PORT', 'WEB_ORIGIN'])
  const target = 'http://127.0.0.1:' + PORT
  const proxy = { '/health': target, '/socket.io': { target, ws: true } }
  return {
    plugins: [tailwind()],
    server: { port: Number(new URL(WEB_ORIGIN).port), strictPort: true, proxy },
    preview: { proxy }
  }
})
