# Harbour Stays: hotel booking and enquiry platform
Step 1 of the build: database schema and sample data (synthetic, 14 properties).

## Setup
1. Install Node.js 20+ and PostgreSQL, then create a database named `hotel`.
2. `cd backend && npm install`
3. Copy `.env.example` to `.env` and fill in your own values.
4. `npm run data` then `npm run seed`

`npm run seed` deletes and rebuilds all tables. Use it only for setup.

## Messy data
- Renamed room types are mapped to Standard, Deluxe or Suite.
- USD rates are kept, and also converted to INR at `USD_TO_INR`.
- Bookings with bad dates go to `import_issues` instead of being guessed.

## Step 2: login
`npm run secret` once, then `npm test` and `npm start`.

## Step 3: hotels, rooms, search, bookings, uploads, dashboard
Re-run `npm run seed` once (the rooms table gained a rate column), then `npm test`.

## Step 4: website
Open two terminals. Terminal 1: `cd backend && npm start`. Terminal 2: `cd frontend && npm install && npm run dev`, then open http://localhost:5173
