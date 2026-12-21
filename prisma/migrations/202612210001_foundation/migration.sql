CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TYPE "ReservationState" AS ENUM ('HELD', 'CONVERTED', 'EXPIRED', 'CANCELLED');
CREATE TYPE "BookingState" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED', 'REFUNDED');
CREATE TYPE "PaymentState" AS ENUM ('CREATED', 'CAPTURED', 'FAILED', 'REFUNDED');

CREATE TABLE "User" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "email" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "passwordHash" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE "Movie" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "synopsis" TEXT NOT NULL,
  "language" TEXT NOT NULL,
  "genre" TEXT NOT NULL,
  "minutes" INTEGER NOT NULL,
  "certificate" TEXT NOT NULL,
  "releasedOn" DATE NOT NULL
);
CREATE INDEX "Movie_title_idx" ON "Movie" ("title");

CREATE TABLE "Theatre" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "timeZone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  UNIQUE ("city", "name")
);


CREATE TABLE "Screen" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "theatreId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  FOREIGN KEY ("theatreId") REFERENCES "Theatre" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("theatreId", "name")
);


CREATE TABLE "Seat" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "screenId" TEXT NOT NULL,
  "row" TEXT NOT NULL,
  "number" INTEGER NOT NULL,
  "category" TEXT NOT NULL,
  FOREIGN KEY ("screenId") REFERENCES "Screen" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("screenId", "row", "number"),
  UNIQUE ("id", "screenId")
);


CREATE TABLE "Showtime" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "screenId" TEXT NOT NULL,
  "movieId" TEXT NOT NULL,
  "startsAt" TIMESTAMPTZ(3) NOT NULL,
  "endsAt" TIMESTAMPTZ(3) NOT NULL,
  FOREIGN KEY ("screenId") REFERENCES "Screen" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("movieId") REFERENCES "Movie" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("id", "screenId")
);
CREATE INDEX "Showtime_movieId_startsAt_idx" ON "Showtime" ("movieId", "startsAt");
CREATE INDEX "Showtime_screenId_startsAt_idx" ON "Showtime" ("screenId", "startsAt");

CREATE TABLE "ShowSeat" (
  "showId" TEXT NOT NULL,
  "seatId" TEXT NOT NULL,
  "screenId" TEXT NOT NULL,
  "pricePaise" INTEGER NOT NULL,
  FOREIGN KEY ("showId", "screenId") REFERENCES "Showtime" ("id", "screenId") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("seatId", "screenId") REFERENCES "Seat" ("id", "screenId") ON DELETE RESTRICT ON UPDATE CASCADE,
  PRIMARY KEY ("showId", "seatId")
);
CREATE INDEX "ShowSeat_seatId_screenId_idx" ON "ShowSeat" ("seatId", "screenId");

CREATE TABLE "Reservation" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "showId" TEXT NOT NULL,
  "state" "ReservationState" NOT NULL DEFAULT 'HELD',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("showId") REFERENCES "Showtime" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("id", "showId")
);
CREATE INDEX "Reservation_userId_createdAt_idx" ON "Reservation" ("userId", "createdAt");
CREATE INDEX "Reservation_state_expiresAt_idx" ON "Reservation" ("state", "expiresAt");
CREATE INDEX "Reservation_showId_idx" ON "Reservation" ("showId");

CREATE TABLE "Claim" (
  "reservationId" TEXT NOT NULL,
  "showId" TEXT NOT NULL,
  "seatId" TEXT NOT NULL,
  "pricePaise" INTEGER NOT NULL,
  "releasedAt" TIMESTAMPTZ(3),
  FOREIGN KEY ("reservationId", "showId") REFERENCES "Reservation" ("id", "showId") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("showId", "seatId") REFERENCES "ShowSeat" ("showId", "seatId") ON DELETE RESTRICT ON UPDATE CASCADE,
  PRIMARY KEY ("reservationId", "showId", "seatId")
);
CREATE INDEX "Claim_showId_seatId_idx" ON "Claim" ("showId", "seatId");

CREATE TABLE "Booking" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "reservationId" TEXT NOT NULL UNIQUE,
  "state" "BookingState" NOT NULL DEFAULT 'PENDING',
  "totalPaise" INTEGER NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("reservationId") REFERENCES "Reservation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("id", "reservationId")
);


CREATE TABLE "Payment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "bookingId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "providerRef" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL UNIQUE,
  "amountPaise" INTEGER NOT NULL,
  "state" "PaymentState" NOT NULL DEFAULT 'CREATED',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("bookingId") REFERENCES "Booking" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("provider", "providerRef")
);
CREATE INDEX "Payment_bookingId_state_idx" ON "Payment" ("bookingId", "state");

CREATE TABLE "Ticket" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "bookingId" TEXT NOT NULL,
  "reservationId" TEXT NOT NULL,
  "showId" TEXT NOT NULL,
  "seatId" TEXT NOT NULL,
  "code" TEXT NOT NULL UNIQUE,
  "issuedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "voidedAt" TIMESTAMPTZ(3),
  FOREIGN KEY ("bookingId", "reservationId") REFERENCES "Booking" ("id", "reservationId") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("reservationId", "showId", "seatId") REFERENCES "Claim" ("reservationId", "showId", "seatId") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("reservationId", "showId", "seatId")
);
CREATE INDEX "Ticket_bookingId_idx" ON "Ticket" ("bookingId");

ALTER TABLE "User" ADD CHECK (email = lower(trim(email)) AND length(email) > 3);
ALTER TABLE "Movie" ADD CHECK (minutes > 0);
ALTER TABLE "Seat" ADD CHECK (number > 0);
ALTER TABLE "Showtime" ADD CHECK ("endsAt" > "startsAt"),
  ADD CONSTRAINT no_screen_overlap EXCLUDE USING gist
  ("screenId" WITH =, tstzrange("startsAt", "endsAt", '[)') WITH &&);
ALTER TABLE "ShowSeat" ADD CHECK ("pricePaise" >= 0);
ALTER TABLE "Claim" ADD CHECK ("pricePaise" >= 0);
ALTER TABLE "Reservation" ADD CHECK ("expiresAt" > "createdAt");
ALTER TABLE "Booking" ADD CHECK ("totalPaise" >= 0);
ALTER TABLE "Payment" ADD CHECK ("amountPaise" > 0);
ALTER TABLE "Ticket" ADD CHECK ("voidedAt" IS NULL OR "voidedAt" >= "issuedAt");

-- Expiry alone never frees inventory. Release explicitly inside a transaction.
CREATE UNIQUE INDEX one_live_claim ON "Claim" ("showId", "seatId")
  WHERE "releasedAt" IS NULL;
CREATE UNIQUE INDEX one_live_ticket ON "Ticket" ("showId", "seatId")
  WHERE "voidedAt" IS NULL;
CREATE UNIQUE INDEX one_capture ON "Payment" ("bookingId") WHERE state = 'CAPTURED';

-- Ticket issuance and release serialize on the claim. A late callback cannot
-- sell a released seat, even if another customer has since acquired it.
CREATE FUNCTION check_ticket() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."voidedAt" IS NULL THEN
    PERFORM 1 FROM "Claim"
      WHERE "reservationId" = NEW."reservationId" AND "showId" = NEW."showId"
        AND "seatId" = NEW."seatId" AND "releasedAt" IS NULL FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Ticket requires an active claim' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER ticket_guard BEFORE INSERT OR UPDATE ON "Ticket"
  FOR EACH ROW EXECUTE FUNCTION check_ticket();

CREATE FUNCTION check_release() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."releasedAt" IS NOT NULL AND EXISTS (
    SELECT 1 FROM "Ticket" WHERE "reservationId" = OLD."reservationId"
    AND "showId" = OLD."showId" AND "seatId" = OLD."seatId" AND "voidedAt" IS NULL
  ) THEN
    RAISE EXCEPTION 'Void ticket before release' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER release_guard BEFORE UPDATE OF "releasedAt" ON "Claim"
  FOR EACH ROW EXECUTE FUNCTION check_release();
