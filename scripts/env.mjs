import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'

const secret = randomBytes(32).toString('hex')
const config = [
  'POSTGRES_PASSWORD=' + secret,
  'DATABASE_URL=postgresql://seatflow:' + secret + '@127.0.0.1:5432/seatflow',
  'REDIS_URL=redis://127.0.0.1:6379',
  'PORT=4000',
  'WEB_ORIGIN=http://localhost:5173',
  'LOG_LEVEL=info',
  'NODE_ENV=development',
]
// Exclusive creation prevents accidental credential rotation on a second run.
writeFileSync('.env', config.join('\n') + '\n', { flag: 'wx', mode: 0o600 })
console.log('Created local .env')
