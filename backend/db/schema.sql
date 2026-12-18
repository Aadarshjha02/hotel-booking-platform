DROP TABLE IF EXISTS import_issues, enquiries, images, reviews, bookings, rooms,
  room_type_aliases, room_types, properties, refresh_tokens, users CASCADE;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin'))
);
CREATE TABLE refresh_tokens (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);
CREATE TABLE properties (id SERIAL PRIMARY KEY, name TEXT NOT NULL UNIQUE, area TEXT NOT NULL);
CREATE TABLE room_types (id SERIAL PRIMARY KEY, name TEXT NOT NULL UNIQUE);
-- each property's own name for a room type points to one standard type
CREATE TABLE room_type_aliases (
  property_id INT NOT NULL REFERENCES properties ON DELETE CASCADE,
  alias TEXT NOT NULL,
  room_type_id INT NOT NULL REFERENCES room_types,
  PRIMARY KEY (property_id, alias)
);
CREATE TABLE rooms (
  id SERIAL PRIMARY KEY,
  property_id INT NOT NULL REFERENCES properties ON DELETE CASCADE,
  room_type_id INT NOT NULL REFERENCES room_types,
  number TEXT NOT NULL,
  base_rate_inr NUMERIC(10,2) NOT NULL CHECK (base_rate_inr > 0),
  UNIQUE (property_id, number)
);
CREATE TABLE bookings (
  id SERIAL PRIMARY KEY,
  room_id INT NOT NULL REFERENCES rooms,
  user_id INT REFERENCES users,
  guest_name TEXT NOT NULL,
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  rate NUMERIC(10,2) NOT NULL CHECK (rate > 0),
  currency TEXT NOT NULL CHECK (currency IN ('INR','USD')),
  rate_inr NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('confirmed','checked_out','cancelled')),
  CHECK (check_out > check_in),
  -- the database itself blocks double booking
  EXCLUDE USING gist (room_id WITH =, daterange(check_in, check_out) WITH &&)
    WHERE (status <> 'cancelled')
);
CREATE TABLE reviews (
  id SERIAL PRIMARY KEY,
  property_id INT NOT NULL REFERENCES properties ON DELETE CASCADE,
  guest_name TEXT NOT NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT
);
CREATE TABLE images (
  id SERIAL PRIMARY KEY,
  property_id INT NOT NULL REFERENCES properties ON DELETE CASCADE,
  url TEXT NOT NULL
);
CREATE TABLE enquiries (
  id SERIAL PRIMARY KEY,
  property_id INT REFERENCES properties,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE import_issues (id SERIAL PRIMARY KEY, reason TEXT NOT NULL, raw JSONB NOT NULL);
