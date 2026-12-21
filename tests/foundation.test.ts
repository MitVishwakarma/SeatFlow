import 'dotenv/config'
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright'
import { spawnSync } from 'node:child_process'

if (process.env.NODE_ENV !== 'test') throw Error('Use a disposable test database with NODE_ENV=test')
const db = new PrismaClient()
after(() => db.$disconnect())
const api = 'http://127.0.0.1:' + process.env.PORT

test('configuration rejects an invalid port without printing secrets', () => {
  const result = spawnSync(process.execPath, ['apps/api/dist/config.js'], {
    env: { ...process.env, PORT: '70000' }, encoding: 'utf8'
  })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /Invalid settings: PORT/)
  assert.ok(!result.stderr.includes(process.env.DATABASE_URL!))
})

test('seed counts remain stable', async () => {
  assert.deepEqual(await Promise.all([db.movie.count(), db.theatre.count(), db.screen.count(),
    db.seat.count(), db.showtime.count(), db.showSeat.count()]), [3, 2, 4, 320, 36, 2880])
})

test('SQL rejects cross-screen inventory and overlapping shows', async () => {
  const show = await db.showtime.findUniqueOrThrow({ where: { id: 'lake-1-show-0' } })
  await assert.rejects(db.showSeat.create({ data: { showId: show.id, screenId: show.screenId,
    seatId: 'park-1-0', pricePaise: 1 } }), { code: 'P2003' })
  const { id, ...sameSlot } = show
  await assert.rejects(db.showtime.create({ data: sameSlot }), /no_screen_overlap|exclusion constraint/)
})

test('24 simultaneous transactions yield one seat, with safe release and reissue', async () => {
  const user = await db.user.findFirstOrThrow()
  const showId = 'lake-1-show-0'
  const seatId = 'lake-1-0'
  const ids = Array.from({ length: 24 }, () => randomUUID())
  const scope = { reservationId: { in: ids } }
  const data = (reservationId: string) => ({ reservationId, showId, seatId, pricePaise: 18000 })
  try {
    await db.reservation.createMany({ data: ids.map(id => ({
      id, showId, userId: user.id, expiresAt: new Date(Date.now() + 300000)
    })) })
    const results = await Promise.allSettled(ids.map(id => db.$transaction(async tx => {
      const claim = await tx.claim.create({ data: data(id) })
      await new Promise(resolve => setTimeout(resolve, 150))
      return claim.reservationId
    }, { maxWait: 10000 })))
    const won = results.filter(r => r.status === 'fulfilled')
    assert.equal(won.length, 1)
    for (const r of results) if (r.status === 'rejected') assert.equal(r.reason.code, 'P2002')
    const winner = won[0].value
    const other = ids.find(id => id !== winner)!
    const key = { reservationId_showId_seatId: dataKey(winner) }
    function dataKey(reservationId: string) { return { reservationId, showId, seatId } }
    const booking = await db.booking.create({ data: { reservationId: winner, totalPaise: 18000 } })
    const ticket = { ...dataKey(winner), bookingId: booking.id, code: randomUUID() }
    await db.ticket.create({ data: ticket })
    await assert.rejects(db.claim.update({ where: key, data: { releasedAt: new Date() } }), /Void ticket/)
    await db.$transaction([
      db.ticket.update({ where: { code: ticket.code }, data: { voidedAt: new Date() } }),
      db.claim.update({ where: key, data: { releasedAt: new Date() } }),
      db.claim.create({ data: data(other) })
    ])
    await assert.rejects(db.ticket.update({ where: { code: ticket.code }, data: { voidedAt: null } }), /active claim/)
    await assert.rejects(db.$transaction([
      db.claim.create({ data: { ...data(winner), seatId: 'lake-1-1' } }),
      db.claim.create({ data: data(ids.find(id => id !== winner && id !== other)!) })
    ]), { code: 'P2002' })
    assert.equal(await db.claim.count({ where: { ...scope, seatId: 'lake-1-1' } }), 0)
  } finally {
    await db.ticket.deleteMany({ where: scope })
    await db.booking.deleteMany({ where: scope })
    await db.claim.deleteMany({ where: scope })
    await db.reservation.deleteMany({ where: { id: { in: ids } } })
  }
})

test('HTTP readiness, correlation and safe errors', async () => {
  const live = await fetch(api + '/health/live')
  assert.equal(live.status, 200)
  assert.ok(live.headers.get('x-request-id'))
  assert.deepEqual(await (await fetch(api + '/health/ready')).json(), {
    status: 'ready', postgres: true, redis: true
  })
  assert.equal((await fetch(api + '/missing')).status, 404)
  const bad = await fetch(api + '/missing', { method: 'POST', body: '{',
    headers: { 'content-type': 'application/json' } })
  assert.equal(bad.status, 400)
  assert.deepEqual(await bad.json(), { error: 'INVALID_REQUEST', id: bad.headers.get('x-request-id') })
})

test('desktop and mobile show four live services including Socket.IO', async () => {
  const browser = await chromium.launch()
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 940 } })
      await page.goto('http://localhost:5173/')
      await page.getByText('● Online').nth(3).waitFor({ timeout: 12000 })
      await page.getByRole('button', { name: 'Refresh checks' }).click()
      await page.getByText('● Online').nth(3).waitFor()
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await page.screenshot({ path: 'screenshots/monitor-' + width + '.png', fullPage: true })
      await page.close()
    }
  } finally { await browser.close() }
})
