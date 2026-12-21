import 'dotenv/config'
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()
const movies = [
  ['koyal', 'Koyal Junction', 'Hindi', 'Mystery', 128, 'A station archivist finds a ticket for a train erased from the timetable.'],
  ['ridge', 'Beyond the Ridge', 'English', 'Adventure', 112, 'Two sisters follow an old radio signal into a mountain valley.'],
  ['rain', 'Rain on College Street', 'Bengali', 'Drama', 136, 'A bookseller and a student rebuild a library after the monsoon.']
] as const

try {
  if (process.env.NODE_ENV === 'production') throw Error('Development fixtures only')
  await db.$transaction(async tx => {
    await tx.movie.createMany({ skipDuplicates: true, data: movies.map(
      ([id, title, language, genre, minutes, synopsis], i) => ({
        id, title, language, genre, minutes, synopsis, certificate: 'UA 13+',
        releasedOn: new Date(Date.UTC(2026, 9, 2 + i * 7))
      })) })
    await tx.user.createMany({ skipDuplicates: true, data: ['Riya', 'Adil', 'Mira'].map(name => ({
      name, email: name.toLowerCase() + '@example.invalid'
    })) })
    for (const [id, name, city, address] of [
      ['lake', 'Lakeview Cinema', 'Ranchi', '18 Lake Promenade'],
      ['park', 'Parklight Multiplex', 'Kolkata', '42 Lantern Lane']
    ]) {
      await tx.theatre.upsert({ where: { id }, create: { id, name, city, address }, update: {} })
      for (const hall of [1, 2]) {
        const screenId = id + '-' + hall
        await tx.screen.upsert({ where: { id: screenId }, update: {},
          create: { id: screenId, theatreId: id, name: 'Audi ' + hall } })
        const seats = Array.from({ length: 80 }, (_, i) => ({
          id: screenId + '-' + i, screenId, row: 'ABCDEFGH'[Math.floor(i / 10)],
          number: i % 10 + 1, category: i >= 60 ? 'PREMIUM' : 'CLASSIC'
        }))
        await tx.seat.createMany({ data: seats, skipDuplicates: true })
        for (let slot = 0; slot < 9; slot++) {
          const movie = movies[(slot + hall - 1) % movies.length]
          const showId = screenId + '-show-' + slot
          const startsAt = new Date()
          startsAt.setUTCDate(startsAt.getUTCDate() + 1 + Math.floor(slot / 3))
          startsAt.setUTCHours(5 + 4 * (slot % 3), 0, 0, 0)
          const endsAt = new Date(+startsAt + movie[4] * 60000)
          await tx.showtime.upsert({ where: { id: showId }, update: {},
            create: { id: showId, movieId: movie[0], screenId, startsAt, endsAt } })
          await tx.showSeat.createMany({ skipDuplicates: true, data: seats.map(s => ({
            screenId, showId, seatId: s.id, pricePaise: s.category === 'CLASSIC' ? 18000 : 28000
          })) })
        }
      }
    }
  }, { timeout: 30000 })
  console.log('Seed inventory:', await db.showSeat.count())
} finally {
  await db.$disconnect()
}
