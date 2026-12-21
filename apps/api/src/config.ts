import 'dotenv/config'
import { z } from 'zod'

const config = z.object({
  DATABASE_URL: z.string().url().regex(/^postgres(ql)?:\/\//),
  REDIS_URL: z.string().url().regex(/^rediss?:\/\//),
  WEB_ORIGIN: z.string().url().refine(s => /^https?:/.test(s) && new URL(s).origin === s),
  PORT: z.coerce.number().int().min(1).max(65535),
  NODE_ENV: z.enum(['development', 'test', 'production']),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error'])
})
const parsed = config.safeParse(process.env)
if (!parsed.success) {
  throw new Error('Invalid settings: ' + parsed.error.issues.map(i => i.path.join('.')).join(', '))
}
export const env = parsed.data
