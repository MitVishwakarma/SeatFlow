import { randomUUID } from 'node:crypto'
import express, { type ErrorRequestHandler } from 'express'
import type { PrismaClient } from '@prisma/client'
import type { Redis } from 'ioredis'
import type { Logger } from 'pino'

async function healthy(check: Promise<unknown>) {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      check.then(() => true),
      new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), 1500) })
    ])
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

export function createApp(db: PrismaClient, cache: Redis, log: Logger) {
  const app = express()
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    const id = randomUUID()
    const start = performance.now()
    res.locals.id = id
    res.set('X-Request-Id', id).set('Cache-Control', 'no-store')
    res.on('finish', () => log.info({
      id, method: req.method, route: req.route?.path, status: res.statusCode,
      ms: Math.round(performance.now() - start)
    }, 'request'))
    next()
  })
  app.use(express.json({ limit: '64kb' }))
  app.get('/health/live', (_, res) => { res.json({ status: 'alive' }) })
  app.get('/health/ready', async (_, res) => {
    const [postgres, redis] = await Promise.all([
      healthy(db.showSeat.findFirst({ select: { seatId: true } })),
      healthy(cache.ping())
    ])
    const ok = postgres && redis
    res.status(ok ? 200 : 503).json({ status: ok ? 'ready' : 'unavailable', postgres, redis })
  })
  app.use((_, res) => { res.status(404).json({ error: 'NOT_FOUND', id: res.locals.id }) })
  const errors: ErrorRequestHandler = (err, _, res, next) => {
    if (res.headersSent) return next(err)
    const status = [400, 413, 415].includes(err.status) ? err.status : 500
    const id = res.locals.id
    if (status === 500) log.error({ id }, 'Unexpected request failure')
    res.status(status).json({ error: status === 500 ? 'INTERNAL_ERROR' : 'INVALID_REQUEST', id })
  }
  app.use(errors)
  return app
}
