# Harbour Stays: hotel booking and enquiry platform

A full-stack booking site for a fictional group of 14 boutique hotels in Mumbai. Guests search for free rooms, book and cancel. Admins see occupancy, ADR and RevPAR. All hotel data is made up for this project.

**Live site:** https://hotel-booking-platform-peach.vercel.app/  
**API:** https://harbour-stays-api.onrender.com/api/health  

The back end runs on a free Render plan that sleeps when idle, so the first visit after a quiet period can take up to a minute.

## Features
- Sign-up and login with JWT access tokens and one-time refresh tokens; roles for users and admins
- Hotels, rooms and bookings (create, read, update, delete); enquiries from visitors
- Search by dates, area, room type and price, showing only rooms that are really free
- Image upload (JPG, PNG, WebP, up to 2 MB)
- Admin dashboard with occupancy, ADR and RevPAR
- Input checks on the website and on the server, one error format, event logging
- 8 automated tests that run on every push (GitHub Actions)

## Tech
React (Vite) · Node.js and Express · PostgreSQL · zod · bcrypt · JWT

![Architecture](docs/architecture.png)

## Messy data handled in the seed
- Different room names per hotel (for example Superior, DLX) map to Standard, Deluxe or Suite
- Rates in USD are kept and also stored in INR
- Bookings with check-out before check-in are saved in `import_issues` for review, not guessed

![Database](docs/er-diagram.png)

## Run it on your computer
You need Node.js 20 or newer and PostgreSQL.
1. Create a database named `hotel`.
2. `cd backend`, then `npm install`
3. Copy `.env.example` to `.env` and fill in your values, then run `npm run secret`
4. `npm run data`, then `npm run seed` (this rebuilds all tables)
5. `npm start` runs the API on port 4000
6. In a second terminal: `cd frontend`, `npm install`, `npm run dev`, then open http://localhost:5173

Run the tests with `cd backend && npm test`. API details are in [docs/API.md](docs/API.md).

## Security notes
- Passwords are hashed with bcrypt. Only a hash of each refresh token is stored
- New accounts are always `user`; the role cannot be sent in a request
- Every admin route checks the role on the server
- Secrets live in `.env`, which is never uploaded (see `.gitignore`)
- Login, sign-up and enquiries are rate limited

## Design decisions and scaling
- **No double bookings:** PostgreSQL itself rejects overlapping dates for a room, so it holds even if two requests arrive together.
- **Weakest part:** the availability search checks every room against the bookings table on each request. At much larger scale I would first confirm with `EXPLAIN` that the date index is used, then cache popular searches, add a read replica for searching, and move uploads from disk to cloud storage with a CDN. This has not been load tested.
