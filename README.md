# SeatFlow

SeatFlow is an event booking project built around one question. When two people try to reserve the last seat at the same time, how can the system guarantee that only one gets a ticket?

**Current stage** — Repository setup. The booking application is planned. Follow the [six-phase development tracker](PROJECT_STATUS.md) for milestones and verification criteria.

## Planned reservation flow

1. A customer selects a seat. The API checks availability and requests a short hold.
2. Other customers see the hold through Socket.IO. The server checks ownership and expiry again at checkout.
3. A verified payment triggers a database transaction. PostgreSQL enforces one confirmed booking per event seat, even if a payment notification arrives twice.
4. The customer receives a ticket. An expired hold returns unpaid inventory to the seat map.

## Planned architecture

| Component | Technology | Responsibility |
| --- | --- | --- |
| Web client | React, TypeScript, Vite, Tailwind CSS | Event discovery and seat selection |
| API | Express, Node.js, TypeScript, JWT, bcrypt | Authentication, reservations and checkout |
| Storage | PostgreSQL and Prisma | Booking records and database constraints |
| Live inventory | Redis and Socket.IO | Temporary holds and availability updates |
| Checkout | Razorpay Test Mode | Payment verification and ticket issuance |
| Verification | Jest, Supertest and k6 | Service tests, API integration and load testing |

## Development

Read [AGENTS.md](https://github.com/MitVishwakarma/SeatFlow/blob/main/AGENTS.md) before making changes. Keep credentials outside Git. The initial GitHub Actions workflow targets the project documentation. Application builds and deployment to Vercel and Render are planned as the services come online.
