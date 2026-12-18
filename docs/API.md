# API reference

Base path: `/api`. Requests and responses are JSON. Protected routes need the header `Authorization: Bearer <accessToken>`.
Access tokens last 15 minutes. The refresh token lives in an `httpOnly` cookie and works once.

## Errors
Every error looks like `{ "error": "message" }`. Bad input also lists the fields: `{ "error": "Invalid input", "fields": ["email"] }`.

| Status | Meaning |
|---|---|
| 400 | Invalid input |
| 401 | Not logged in, or wrong login details |
| 403 | Logged in, but not allowed (admin only) |
| 404 | Not found |
| 409 | Clash: email already used, name already used, or room not free for those dates |
| 429 | Too many requests |
| 500 | Server error (details are logged, not shown) |

## Auth
| Method | Path | Access | Body | Result |
|---|---|---|---|---|
| POST | /auth/signup | public | name, email, password (8+ chars) | 201 accessToken, user. Role is always `user` |
| POST | /auth/login | public | email, password | 200 accessToken, user |
| POST | /auth/refresh | cookie | none | 200 new accessToken, new cookie |
| POST | /auth/logout | cookie | none | 204 |
| GET | /me | login | none | id, role |

## Hotels, rooms, images, search
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | /properties?q=&area=&page=&limit= | public | List with from_price, rating, image |
| GET | /properties/:id | public | Images, last 10 reviews, room types |
| POST | /properties | admin | name, area |
| PUT | /properties/:id | admin | name, area |
| DELETE | /properties/:id | admin | 409 if it still has bookings |
| POST | /properties/:id/images | admin | multipart field `image`, JPG, PNG or WebP, max 2 MB |
| DELETE | /images/:id | admin | |
| GET | /properties/:id/rooms | public | |
| POST | /properties/:id/rooms | admin | room_type (Standard, Deluxe, Suite), number, base_rate_inr |
| PUT | /rooms/:id | admin | same body |
| DELETE | /rooms/:id | admin | |
| GET | /search | public | check_in, check_out (required), area, type, max_price, property_id, page, limit. Returns only rooms free for the dates |

Example: `GET /api/search?check_in=2027-03-01&check_out=2027-03-03&type=Suite&max_price=9000`
```json
{ "page": 1, "items": [ { "room_id": 82, "number": "101", "property": "Harbour Stays Andheri", "type": "Suite",
  "rate_per_night": 9000, "nights": 2, "total": 18000 } ] }
```

## Bookings and enquiries
| Method | Path | Access | Notes |
|---|---|---|---|
| POST | /bookings | login | room_id, check_in, check_out. 409 if the room is taken |
| GET | /bookings?property_id=&status= | login | Guests see their own. Admins see all |
| PATCH | /bookings/:id | login | Guests may only set `cancelled`. Admins may set confirmed, checked_out or cancelled |
| DELETE | /bookings/:id | admin | |
| POST | /enquiries | public | name, email, message, optional property_id. 10 per hour per IP |
| GET | /enquiries | admin | Latest 100 |

## Admin dashboard
`GET /admin/dashboard?check_in=YYYY-MM-DD&check_out=YYYY-MM-DD&property_id=` (admin)

Returns `overall` and a list `properties`, each with `nights_available`, `nights_sold`, `revenue_inr`, `occupancy_rate`, `adr`, `revpar`.
- Occupancy = nights sold / nights available
- ADR = revenue / nights sold
- RevPAR = revenue / nights available

Cancelled bookings are not counted. Only nights inside the chosen dates count. USD rates are converted to INR when stored.
