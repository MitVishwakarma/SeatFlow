import { env } from './config.js'
import { PrismaClient } from '@prisma/client'
import { Redis } from 'ioredis'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import pino from 'pino'
import { createApp } from './app.js'

const log = pino({ level: env.LOG_LEVEL })
const db = new PrismaClient()
const cache = new Redis(env.REDIS_URL, {
  enableOfflineQueue: false, commandTimeout: 1200, maxRetriesPerRequest: 1
})
cache.on('error', () => log.warn('Redis unavailable'))
const http = createServer(createApp(db, cache, log))
const io = new Server(http, { cors: { origin: env.WEB_ORIGIN } })
io.on('connection', socket => socket.emit('service:hello', { service: 'seatflow' }))
http.listen(env.PORT, () => log.info({ port: env.PORT }, 'API listening'))

async function shutdown() {
  const deadline = setTimeout(() => process.exit(1), 8000).unref()
  await io.close()
  cache.disconnect()
  await db.$disconnect()
  clearTimeout(deadline)
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
