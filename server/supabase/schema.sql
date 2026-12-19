-- V3 - Auto Board schema.
-- DESTRUCTIVE: drops and recreates all application tables.
-- Run against the shared Supabase project. PostGIS and pg_cron stay enabled.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Types

DROP TYPE IF EXISTS trip_status CASCADE;
DROP TYPE IF EXISTS quote_status CASCADE;
DROP TYPE IF EXISTS approval_status CASCADE;
DROP TYPE IF EXISTS session_role CASCADE;
DROP TYPE IF EXISTS paid_via_type CASCADE;
DROP TYPE IF EXISTS cancelled_by_type CASCADE;

-- `unconfirmed`: the ride ended (driver sent DONE) but the rider never answered
-- the completion prompt. It does NOT block the rider and is NOT a dispute - only
-- a real "Report a problem" becomes `disputed`.
CREATE TYPE trip_status AS ENUM ('open', 'assigned', 'arrived', 'in_progress', 'completed', 'cancelled', 'expired', 'disputed', 'unconfirmed');
CREATE TYPE quote_status AS ENUM ('pending', 'accepted', 'withdrawn', 'lapsed');
CREATE TYPE approval_status AS ENUM ('pending', 'approved', 'suspended');
CREATE TYPE session_role AS ENUM ('rider', 'driver');
CREATE TYPE paid_via_type AS ENUM ('cash', 'qr');
CREATE TYPE cancelled_by_type AS ENUM ('rider', 'driver', 'office', 'system');

-- Tables

-- Drop order is children first: FKs point at trips/drivers/riders, so those go
-- last. Every table created below MUST be listed here, or a re-run collides.
DROP TABLE IF EXISTS town_interest CASCADE;
DROP TABLE IF EXISTS landmarks CASCADE;
DROP TABLE IF EXISTS localities CASCADE;
DROP TABLE IF EXISTS service_areas CASCADE;
DROP TABLE IF EXISTS bot_messages CASCADE;
DROP TABLE IF EXISTS events CASCADE;
DROP TABLE IF EXISTS ratings CASCADE;
DROP TABLE IF EXISTS lead_dispatches CASCADE;
DROP TABLE IF EXISTS quotes CASCADE;
DROP TABLE IF EXISTS trip_otps CASCADE;
DROP TABLE IF EXISTS help_requests CASCADE;
DROP TABLE IF EXISTS role_overrides CASCADE;
DROP TABLE IF EXISTS driver_daily CASCADE;
DROP TABLE IF EXISTS route_daily CASCADE;
DROP TABLE IF EXISTS daily_summary CASCADE;
DROP TABLE IF EXISTS trips CASCADE;
DROP TABLE IF EXISTS subscriptions CASCADE;
DROP TABLE IF EXISTS conversation_sessions CASCADE;
DROP TABLE IF EXISTS driver_login_codes CASCADE;
DROP TABLE IF EXISTS driver_app_sessions CASCADE;
DROP TABLE IF EXISTS drivers CASCADE;
DROP TABLE IF EXISTS riders CASCADE;
DROP TABLE IF EXISTS settings CASCADE;

-- One row per town the platform serves. `centre` + `radius_km` is the town's
-- boundary: a shared pin is inside a town when it falls within this circle, and
-- matching only ever considers drivers in the trip's town. Landmarks belong to
-- an area and their coordinates are inside it by construction (office-set), so
-- only shared pins are bounds-checked.
CREATE TABLE service_areas (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  name_kn TEXT,
  centre_lat DOUBLE PRECISION NOT NULL,
  centre_lng DOUBLE PRECISION NOT NULL,
  radius_km INTEGER NOT NULL CHECK (radius_km > 0),
  -- How close a landmark must be to a shared pin for the pin to be labelled
  -- "near <landmark>". Per town, because a dense town needs a tighter radius.
  place_snap_km NUMERIC NOT NULL DEFAULT 1 CHECK (place_snap_km > 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_areas_active ON service_areas(active);

-- A named part of a town ("Kalyan Nagar"), used to group landmarks and to give
-- a pin a human name. No boundary: it is a label, not a shape, so a locality
-- can never disagree with the town circle. Landmarks may sit directly under the
-- town (locality_id null) or under one of these.
CREATE TABLE localities (
  id UUID PRIMARY KEY,
  area_id UUID NOT NULL REFERENCES service_areas(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  name_kn TEXT,
  -- Optional centre pin. Both or neither: a half pin is a map bug.
  centre_lat DOUBLE PRECISION,
  centre_lng DOUBLE PRECISION,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((centre_lat IS NULL) = (centre_lng IS NULL))
);

CREATE UNIQUE INDEX one_locality_name_per_town ON localities (area_id, lower(name));
CREATE INDEX idx_localities_area ON localities(area_id) WHERE active;

CREATE TABLE riders (
  id UUID PRIMARY KEY,
  phone VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(255),
  preferred_language VARCHAR(10) NOT NULL DEFAULT 'kannada',
  area_id UUID REFERENCES service_areas(id) ON DELETE SET NULL,
  home_lat DOUBLE PRECISION,
  home_lng DOUBLE PRECISION,
  home_text TEXT,
  rating_avg DOUBLE PRECISION NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- A rider's pickup can be a landmark instead of a shared pin: the office knows
-- the town's places and their coordinates, so the rider taps a name. Tappable
-- choices must fit a WhatsApp list, so `sort_order` decides what shows first.
CREATE TABLE landmarks (
  id UUID PRIMARY KEY,
  area_id UUID NOT NULL REFERENCES service_areas(id) ON DELETE CASCADE,
  -- null = a town-level place, shown without choosing a locality
  locality_id UUID REFERENCES localities(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  name_kn TEXT,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One name per group: two "Bus Stand" rows under the same locality (or both at
-- town level) would be indistinguishable in the rider's list. NULLS NOT
-- DISTINCT makes the town-level rows (locality_id null) collide too.
CREATE UNIQUE INDEX one_place_name_per_group
  ON landmarks (area_id, locality_id, lower(name)) NULLS NOT DISTINCT;
CREATE INDEX idx_landmarks_area ON landmarks(area_id) WHERE active;
CREATE INDEX idx_landmarks_locality ON landmarks(locality_id) WHERE active;

-- Demand for towns not yet launched. A rider tapping "Not listed" writes a row
-- before typing anything; the optional town name is kept for planning only and
-- never used for routing. Two rows for the same rider and town collapse: one
-- per listed area, and one per normalised typed name.
CREATE TABLE town_interest (
  id UUID PRIMARY KEY,
  rider_id UUID NOT NULL REFERENCES riders(id) ON DELETE CASCADE,
  area_id UUID REFERENCES service_areas(id) ON DELETE SET NULL,
  town_text TEXT,
  town_norm TEXT GENERATED ALWAYS AS (lower(btrim(town_text))) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX one_interest_per_rider_area
  ON town_interest (rider_id, area_id) WHERE area_id IS NOT NULL;
CREATE UNIQUE INDEX one_interest_per_rider_town
  ON town_interest (rider_id, town_norm) WHERE town_norm IS NOT NULL;
CREATE INDEX idx_town_interest_area ON town_interest(area_id);

CREATE TABLE drivers (
  id UUID PRIMARY KEY,
  phone VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(255),
  vehicle_no VARCHAR(32),
  preferred_language VARCHAR(10) NOT NULL DEFAULT 'kannada',
  area_id UUID REFERENCES service_areas(id) ON DELETE SET NULL,
  base_lat DOUBLE PRECISION,
  base_lng DOUBLE PRECISION,
  base_text TEXT,
  radius_km INTEGER NOT NULL DEFAULT 1,
  approval_status approval_status NOT NULL DEFAULT 'pending',
  kyc_aadhaar_url TEXT,
  kyc_aadhaar_back_url TEXT,
  kyc_license_url TEXT,
  kyc_selfie_url TEXT,
  aadhaar_no VARCHAR(32),
  vehicle_verified BOOLEAN NOT NULL DEFAULT FALSE,
  vehicle_verified_at TIMESTAMPTZ,
  kyc_verified_by VARCHAR(20),
  kyc_verified_at TIMESTAMPTZ,
  subscription_until TIMESTAMPTZ,
  trial_ends_at TIMESTAMPTZ,
  rating_avg DOUBLE PRECISION NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0,
  last_reply_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_drivers_approval ON drivers(approval_status);
CREATE INDEX idx_drivers_subscription ON drivers(subscription_until);
CREATE INDEX idx_drivers_location ON drivers USING GIST (ST_SetSRID(ST_MakePoint(base_lng, base_lat), 4326));

CREATE TABLE trips (
  id UUID PRIMARY KEY,
  trip_number SERIAL,
  rider_id UUID NOT NULL REFERENCES riders(id),
  driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
  area_id UUID REFERENCES service_areas(id) ON DELETE SET NULL,  -- the rider's town at booking
  status trip_status NOT NULL DEFAULT 'open',
  -- The landmark the rider tapped, if any. NULL means a shared pin (or a typed
  -- place), which is what makes "hotspot or current location" answerable.
  pickup_landmark_id UUID REFERENCES landmarks(id) ON DELETE SET NULL,
  -- The locality the chosen place belongs to (null for a town-level place).
  pickup_locality_id UUID REFERENCES localities(id) ON DELETE SET NULL,
  pickup_lat DOUBLE PRECISION,
  pickup_lng DOUBLE PRECISION,
  -- Snapshot of the name the rider chose, in the language they saw it in.
  pickup_text TEXT,
  drop_landmark_id UUID REFERENCES landmarks(id) ON DELETE SET NULL,
  drop_locality_id UUID REFERENCES localities(id) ON DELETE SET NULL,
  drop_lat DOUBLE PRECISION,
  drop_lng DOUBLE PRECISION,
  drop_text TEXT,
  dispute_lat DOUBLE PRECISION,   -- where the rider was when they disputed
  dispute_lng DOUBLE PRECISION,
  dispute_text TEXT,
  distance_km DOUBLE PRECISION,
  pickup_at TIMESTAMPTZ,
  quote_window_closes_at TIMESTAMPTZ,
  leads_dispatched BOOLEAN NOT NULL DEFAULT FALSE,
  code_4digit VARCHAR(4),
  quoted_amount_paise INTEGER,
  reported_fare_paise INTEGER,
  fare_check_sent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  first_quote_at TIMESTAMPTZ,
  assigned_at TIMESTAMPTZ,
  driver_on_way_at TIMESTAMPTZ,    -- driver tapped On the way; stops the no-show nudge
  no_show_reminded_at TIMESTAMPTZ, -- the rider was reminded once
  arrived_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  done_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  pick_deadline_at TIMESTAMPTZ,   -- set when the rider is shown the quote list
  next_lead_batch_at TIMESTAMPTZ, -- staged dispatch: when the next batch is due
  cancelled_at TIMESTAMPTZ,
  cancel_reason TEXT,
  resolution_note TEXT,           -- office's ruling when closing a disputed trip
  cancelled_by cancelled_by_type
);

CREATE INDEX idx_trips_status ON trips(status);
CREATE INDEX idx_trips_rider ON trips(rider_id);
CREATE INDEX idx_trips_driver ON trips(driver_id);
CREATE INDEX idx_trips_window ON trips(quote_window_closes_at) WHERE status = 'open';
CREATE INDEX idx_trips_pickup ON trips USING GIST (ST_SetSRID(ST_MakePoint(pickup_lng, pickup_lat), 4326));

-- One active trip per rider, and one per driver, enforced by the database.
-- The driver index deliberately excludes 'open': a driver may hold quotes on
-- many open trips but may only ever have one that is assigned to them. It also
-- excludes trips the driver has already finished (`done_at` set) and disputes:
-- the ride is over for the driver, so he must be free for new leads even while
-- the rider is still confirming or the office is resolving a dispute. The rider
-- index keeps 'completed' out too; an unconfirmed trip is still 'in_progress'.
CREATE UNIQUE INDEX one_active_trip_per_rider ON trips (rider_id)
  WHERE status IN ('open', 'assigned', 'arrived', 'in_progress', 'disputed');
CREATE UNIQUE INDEX one_active_trip_per_driver ON trips (driver_id)
  WHERE status IN ('assigned', 'arrived', 'in_progress') AND done_at IS NULL;

CREATE TABLE ratings (
  id UUID PRIMARY KEY,
  trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  by_role VARCHAR(10) NOT NULL CHECK (by_role IN ('rider', 'driver')),
  target_id UUID NOT NULL,
  stars INTEGER NOT NULL CHECK (stars >= 1 AND stars <= 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (trip_id, by_role)
);

CREATE INDEX idx_ratings_trip ON ratings(trip_id);
CREATE INDEX idx_ratings_target ON ratings(target_id);

CREATE TABLE quotes (
  id UUID PRIMARY KEY,
  trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  amount_paise INTEGER NOT NULL,
  status quote_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (trip_id, driver_id)
);

CREATE INDEX idx_quotes_trip ON quotes(trip_id);
CREATE INDEX idx_quotes_driver ON quotes(driver_id);

CREATE TABLE lead_dispatches (
  id UUID PRIMARY KEY,
  trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  distance_km DOUBLE PRECISION,
  channel TEXT NOT NULL DEFAULT 'interactive',   -- interactive | template
  template_name TEXT,
  wamid TEXT,                                    -- join key for statuses receipts
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  UNIQUE (trip_id, driver_id)
);

CREATE INDEX idx_dispatches_trip ON lead_dispatches(trip_id);
CREATE INDEX idx_dispatches_wamid ON lead_dispatches(wamid);

CREATE TABLE trip_otps (
  trip_id UUID PRIMARY KEY REFERENCES trips(id) ON DELETE CASCADE,
  code VARCHAR(4) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE subscriptions (
  id UUID PRIMARY KEY,
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_amount_paise INTEGER NOT NULL,
  paid_via paid_via_type NOT NULL,
  valid_until TIMESTAMPTZ NOT NULL,
  recorded_by VARCHAR(20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_subscriptions_driver ON subscriptions(driver_id);

CREATE TABLE conversation_sessions (
  phone VARCHAR(20) PRIMARY KEY,
  state VARCHAR(50) NOT NULL DEFAULT 'idle',
  role session_role,
  current_trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
  data JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sessions_state ON conversation_sessions(state);

CREATE TABLE events (
  id UUID PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_role VARCHAR(10) NOT NULL,
  actor_id UUID,
  trip_id UUID REFERENCES trips(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  properties JSONB NOT NULL DEFAULT '{}'
);

CREATE INDEX idx_events_trip ON events(trip_id);
CREATE INDEX idx_events_type ON events(type);
CREATE INDEX idx_events_at ON events(at);

CREATE TABLE bot_messages (
  id UUID PRIMARY KEY,
  phone VARCHAR(20) NOT NULL,
  direction VARCHAR(10) NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  role VARCHAR(10) NOT NULL CHECK (role IN ('rider', 'driver')),
  message_type VARCHAR(20) NOT NULL,
  body TEXT NOT NULL,
  trip_id UUID REFERENCES trips(id) ON DELETE CASCADE,
  session_state VARCHAR(50),
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_bot_messages_phone ON bot_messages(phone);
CREATE INDEX idx_bot_messages_trip ON bot_messages(trip_id);

-- A person who asked for a human. Kept separate from bot_messages because it
-- carries state the office acts on (open -> closed), not just a transcript.
CREATE TABLE help_requests (
  id UUID PRIMARY KEY,
  phone VARCHAR(20) NOT NULL,
  role VARCHAR(10) CHECK (role IN ('rider', 'driver')),
  source VARCHAR(20) NOT NULL,           -- help | dispute
  reason TEXT,
  trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  closed_by VARCHAR(100),
  -- The office alert is free-form, so outside WhatsApp's 24h window Meta drops
  -- it. alerted_at is set only when the send was accepted; until then the
  -- scheduler retries and the dashboard flags the request as not-alerted.
  alerted_at TIMESTAMPTZ,
  last_alert_at TIMESTAMPTZ,
  alert_attempts INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_help_open ON help_requests(opened_at) WHERE closed_at IS NULL;
CREATE INDEX idx_help_phone ON help_requests(phone);

-- Office role override. A role is normally resolved from which table a phone is
-- in, but a wrong Rider/Driver choice must be correctable and must stick (the
-- session row is deleted by the 24h cleanup). Consulted before the tables.
CREATE TABLE role_overrides (
  phone VARCHAR(20) PRIMARY KEY,
  role VARCHAR(10) NOT NULL CHECK (role IN ('rider', 'driver')),
  previous_role VARCHAR(10),      -- natural role to restore when cleared
  set_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  set_by VARCHAR(100)
);

-- Driver app (PWA) sign-in. The browser starts a login and shows a code; the
-- driver sends `LOGIN <code>` from their own WhatsApp, which proves the number.
-- driver_id stays NULL until that message claims the code. Only hashes are
-- stored, so a database leak hands out nothing usable.
CREATE TABLE driver_login_codes (
  code_hash TEXT PRIMARY KEY,
  poll_hash TEXT NOT NULL UNIQUE,
  driver_id UUID REFERENCES drivers(id) ON DELETE CASCADE,
  claimed_at TIMESTAMPTZ,
  used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_driver_login_codes_expires ON driver_login_codes(expires_at);

CREATE TABLE driver_app_sessions (
  token_hash TEXT PRIMARY KEY,
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_driver_app_sessions_driver ON driver_app_sessions(driver_id);

CREATE TABLE settings (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  quote_window_minutes INTEGER NOT NULL DEFAULT 30,
  max_drivers_per_lead INTEGER NOT NULL DEFAULT 25,
  default_radius_km INTEGER NOT NULL DEFAULT 1,
  radius_options INTEGER[] NOT NULL DEFAULT '{1,2,3,5,8}',
  -- Off for launch: with few drivers a scheduled trip usually goes unfilled,
  -- which costs more trust than not offering it. Turn on when supply can serve it.
  scheduling_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  fare_check_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  trial_days INTEGER NOT NULL DEFAULT 30,
  trial_min_rides INTEGER NOT NULL DEFAULT 10,
  dispute_hours INTEGER NOT NULL DEFAULT 24,
  scheduled_lead_hours INTEGER NOT NULL DEFAULT 2,
  -- Scheduled leads are never sent during the quiet window (IST hours).
  -- A trip whose normal lead time falls inside it is offered the evening
  -- before instead, so early-morning pickups reach awake drivers.
  quiet_hours_start INTEGER NOT NULL DEFAULT 22,
  quiet_hours_end INTEGER NOT NULL DEFAULT 7,
  evening_dispatch_hour INTEGER NOT NULL DEFAULT 21,
  -- A scheduled trip with no quote this many minutes before pickup is expired
  -- and the rider warned, instead of failing at the pickup time.
  scheduled_confirm_minutes INTEGER NOT NULL DEFAULT 90,
  -- After a trip's quote window closes with quotes, the rider is shown the list.
  -- If they do not pick one within this many minutes, the trip expires so it
  -- stops blocking them from booking again. Stamped when the list is shown, and
  -- restarted whenever the rider asks for the list again: it is a silence timer.
  pick_deadline_minutes INTEGER NOT NULL DEFAULT 10,
  -- Platform-initiated template leads per driver per day (0 = unlimited). Caps
  -- the cost of a dormant driver and stops spamming someone who is not replying.
  template_leads_per_driver_per_day INTEGER NOT NULL DEFAULT 5,
  subscription_price_paise INTEGER NOT NULL DEFAULT 19900,
  renewal_contact VARCHAR(30),
  helpline VARCHAR(30),
  -- Phone the office reads and answers. Receives a WhatsApp alert for every
  -- new help request and dispute. Independent of helpline: that is what a user
  -- dials, this is who gets notified. They may be the same number.
  office_number VARCHAR(30),
  -- Meta often mangles proposed names during approval, so these are configured
  -- rather than hardcoded.
  lead_template TEXT NOT NULL DEFAULT 'new_lead',
  kyc_approved_template TEXT NOT NULL DEFAULT 'kyc_approved',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO settings (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;

-- Which town contains this point? The nearest active area whose circle does.
-- Used for the bounds check on a shared pickup pin and for matching. Returns
-- NULL when the point is in no town - callers must treat that as "outside".
CREATE OR REPLACE FUNCTION area_at_point(
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION
)
RETURNS UUID
LANGUAGE sql STABLE
AS $$
  SELECT a.id
  FROM service_areas a
  WHERE a.active
    AND ST_DWithin(
      ST_SetSRID(ST_MakePoint(a.centre_lng, a.centre_lat), 4326)::geography,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
      a.radius_km * 1000
    )
  ORDER BY ST_Distance(
    ST_SetSRID(ST_MakePoint(a.centre_lng, a.centre_lat), 4326)::geography,
    ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
  ) ASC
  LIMIT 1;
$$;

-- Matching: approved, subscribed, not already on a trip, within their own radius.
-- The area filter runs first: a driver only ever sees trips in his own town, so a
-- rider is never offered an auto from the next town that happens to be in range.
-- A NULL p_area_id (a trip with no town) keeps the old behaviour; a NULL
-- d.area_id (a driver the office has not assigned yet) is excluded when the trip
-- has a town.

-- CREATE OR REPLACE cannot change a function's argument list: it would leave
-- the old 3-arg version in place as a second overload. Drop any existing
-- version first so exactly one signature exists after this file runs.
DROP FUNCTION IF EXISTS find_nearby_drivers(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER);
DROP FUNCTION IF EXISTS find_nearby_drivers(DOUBLE PRECISION, DOUBLE PRECISION, UUID, INTEGER);

CREATE FUNCTION find_nearby_drivers(
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_area_id UUID,
  p_limit INTEGER
)
RETURNS TABLE (
  id UUID,
  phone VARCHAR,
  name VARCHAR,
  vehicle_no VARCHAR,
  rating_avg DOUBLE PRECISION,
  rating_count INTEGER,
  distance_km DOUBLE PRECISION
)
LANGUAGE sql STABLE
AS $$
  SELECT
    d.id,
    d.phone,
    d.name,
    d.vehicle_no,
    d.rating_avg,
    d.rating_count,
    ST_DistanceSphere(
      ST_MakePoint(d.base_lng, d.base_lat),
      ST_MakePoint(p_lng, p_lat)
    ) / 1000 AS distance_km
  FROM drivers d
  WHERE d.approval_status = 'approved'
    AND d.base_lat IS NOT NULL
    AND d.base_lng IS NOT NULL
    AND (p_area_id IS NULL OR d.area_id = p_area_id)
    AND ST_DWithin(
      ST_SetSRID(ST_MakePoint(d.base_lng, d.base_lat), 4326)::geography,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
      d.radius_km * 1000
    )
    AND NOT EXISTS (
      SELECT 1 FROM trips t
      WHERE t.driver_id = d.id
        AND t.status IN ('assigned', 'arrived', 'in_progress')
        AND t.done_at IS NULL
    )
  ORDER BY distance_km ASC
  LIMIT p_limit;
$$;

-- DB-side cleanup and dispute flagging. Anything that must send a WhatsApp
-- message is handled by the Node scheduler instead, since pg_cron cannot.

-- Silence after DONE is `unconfirmed`, not a dispute. The ride already ended
-- (the driver was freed at DONE), so the rider must not stay blocked, and the
-- office must not be pulled into a dispute the rider never raised. A real
-- problem is only ever `disputed`, from the rider's Report a problem button.
CREATE OR REPLACE FUNCTION v3_auto_dispute_stale() RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE trips
     SET status = 'unconfirmed'
   WHERE status = 'in_progress'
     AND done_at IS NOT NULL
     AND done_at < NOW() - (
       SELECT (dispute_hours || ' hours')::INTERVAL FROM settings WHERE id = TRUE
     );
END;
$$;

DO $$
BEGIN
  PERFORM cron.unschedule('v3-cleanup');
EXCEPTION WHEN OTHERS THEN NULL;
END;
$$;

SELECT cron.schedule(
  'v3-cleanup',
  '*/5 * * * *',
  $$
    -- The pickup code is valid while the trip is live, however long pickup
    -- takes (a scheduled ride is assigned the evening before). It is deleted
    -- only once the trip is closed, never by age.
    DELETE FROM trip_otps WHERE trip_id IN (
      SELECT id FROM trips
       WHERE status NOT IN ('open', 'assigned', 'arrived', 'in_progress', 'disputed', 'unconfirmed')
    );
    DELETE FROM conversation_sessions WHERE updated_at < NOW() - INTERVAL '24 hours';
    SELECT v3_auto_dispute_stale();
  $$
);

-- ── Analytics rollups (nightly) ────────────────────────────────────────

CREATE TABLE IF NOT EXISTS driver_daily (
  driver_id UUID NOT NULL REFERENCES drivers(id),
  day DATE NOT NULL,
  leads_sent INTEGER NOT NULL DEFAULT 0,
  leads_read INTEGER NOT NULL DEFAULT 0,
  quotes_sent INTEGER NOT NULL DEFAULT 0,
  quotes_won INTEGER NOT NULL DEFAULT 0,
  trips_completed INTEGER NOT NULL DEFAULT 0,
  cancels INTEGER NOT NULL DEFAULT 0,
  median_response_seconds INTEGER,
  quoted_paise_avg INTEGER,
  PRIMARY KEY (driver_id, day)
);

CREATE TABLE IF NOT EXISTS route_daily (
  day DATE NOT NULL,
  cell VARCHAR(24) NOT NULL,
  trips INTEGER NOT NULL DEFAULT 0,
  assigned INTEGER NOT NULL DEFAULT 0,
  unclaimed INTEGER NOT NULL DEFAULT 0,
  quoted_p50_paise INTEGER,
  accepted_p50_paise INTEGER,
  PRIMARY KEY (day, cell)
);

CREATE TABLE IF NOT EXISTS daily_summary (
  day DATE PRIMARY KEY,
  trips INTEGER NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  unclaimed INTEGER NOT NULL DEFAULT 0,
  median_seconds_to_first_quote INTEGER,
  active_drivers INTEGER NOT NULL DEFAULT 0,
  new_riders INTEGER NOT NULL DEFAULT 0,
  repeat_riders INTEGER NOT NULL DEFAULT 0,
  messages_sent INTEGER NOT NULL DEFAULT 0
);

CREATE OR REPLACE FUNCTION v3_rollup_day(p_day DATE) RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  d RECORD;
BEGIN
  FOR d IN SELECT id FROM drivers LOOP
    INSERT INTO driver_daily AS dd (
      driver_id, day, leads_sent, leads_read, quotes_sent, quotes_won,
      trips_completed, cancels, median_response_seconds, quoted_paise_avg
    )
    SELECT
      d.id,
      p_day,
      (SELECT COUNT(*) FROM lead_dispatches ld WHERE ld.driver_id = d.id AND ld.sent_at::date = p_day),
      (SELECT COUNT(*) FROM lead_dispatches ld WHERE ld.driver_id = d.id AND ld.sent_at::date = p_day AND ld.read_at IS NOT NULL),
      (SELECT COUNT(*) FROM quotes q WHERE q.driver_id = d.id AND q.created_at::date = p_day),
      (SELECT COUNT(*) FROM quotes q WHERE q.driver_id = d.id AND q.created_at::date = p_day AND q.status = 'accepted'),
      (SELECT COUNT(*) FROM trips t WHERE t.driver_id = d.id AND t.completed_at::date = p_day),
      (SELECT COUNT(*) FROM events e WHERE e.type = 'cancelled' AND e.actor_role = 'driver' AND e.actor_id = d.id AND e.at::date = p_day),
      (
        SELECT percentile_cont(0.5) WITHIN GROUP (
          ORDER BY EXTRACT(EPOCH FROM (q.created_at - ld.sent_at))
        )
        FROM quotes q
        JOIN lead_dispatches ld ON ld.trip_id = q.trip_id AND ld.driver_id = q.driver_id
        WHERE q.driver_id = d.id AND q.created_at::date = p_day
      ),
      (SELECT AVG(q.amount_paise) FROM quotes q WHERE q.driver_id = d.id AND q.created_at::date = p_day)
    ON CONFLICT (driver_id, day) DO UPDATE SET
      leads_sent = EXCLUDED.leads_sent,
      leads_read = EXCLUDED.leads_read,
      quotes_sent = EXCLUDED.quotes_sent,
      quotes_won = EXCLUDED.quotes_won,
      trips_completed = EXCLUDED.trips_completed,
      cancels = EXCLUDED.cancels,
      median_response_seconds = EXCLUDED.median_response_seconds,
      quoted_paise_avg = EXCLUDED.quoted_paise_avg;
  END LOOP;

  INSERT INTO route_daily AS rd (day, cell, trips, assigned, unclaimed, quoted_p50_paise, accepted_p50_paise)
  SELECT
    p_day,
    cell,
    COUNT(*),
    COUNT(*) FILTER (WHERE status IN ('assigned','arrived','in_progress','completed')),
    COUNT(*) FILTER (WHERE status NOT IN ('assigned','arrived','in_progress','completed')),
    (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY q.amount_paise)
       FROM quotes q WHERE q.trip_id = ANY (ARRAY_AGG(t.id))),
    (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY t2.quoted_amount_paise)
       FROM trips t2 WHERE t2.id = ANY (ARRAY_AGG(t.id)) AND t2.quoted_amount_paise IS NOT NULL)
  FROM (
    SELECT id, status,
           CONCAT(ROUND(pickup_lat::numeric, 2), ',', ROUND(pickup_lng::numeric, 2)) AS cell
    FROM trips
    WHERE created_at::date = p_day
      AND pickup_lat IS NOT NULL
      AND pickup_lng IS NOT NULL
  ) t
  GROUP BY cell
  ON CONFLICT (day, cell) DO UPDATE SET
    trips = EXCLUDED.trips,
    assigned = EXCLUDED.assigned,
    unclaimed = EXCLUDED.unclaimed,
    quoted_p50_paise = EXCLUDED.quoted_p50_paise,
    accepted_p50_paise = EXCLUDED.accepted_p50_paise;

  INSERT INTO daily_summary AS ds (
    day, trips, completed, unclaimed, median_seconds_to_first_quote,
    active_drivers, new_riders, repeat_riders, messages_sent
  )
  SELECT
    p_day,
    (SELECT COUNT(*) FROM trips WHERE created_at::date = p_day),
    (SELECT COUNT(*) FROM trips WHERE completed_at::date = p_day),
    (SELECT COUNT(*) FROM trips WHERE created_at::date = p_day AND first_quote_at IS NULL),
    (
      SELECT percentile_cont(0.5) WITHIN GROUP (
        ORDER BY EXTRACT(EPOCH FROM (first_quote_at - created_at))
      )
      FROM trips WHERE created_at::date = p_day AND first_quote_at IS NOT NULL
    ),
    (SELECT COUNT(*) FROM drivers WHERE approval_status = 'approved'),
    (SELECT COUNT(*) FROM riders WHERE created_at::date = p_day),
    (SELECT COUNT(DISTINCT rider_id) FROM trips WHERE created_at::date = p_day
       AND rider_id IN (SELECT rider_id FROM trips WHERE created_at::date < p_day)),
    (SELECT COUNT(*) FROM bot_messages WHERE direction = 'outbound' AND created_at::date = p_day)
  ON CONFLICT (day) DO UPDATE SET
    trips = EXCLUDED.trips,
    completed = EXCLUDED.completed,
    unclaimed = EXCLUDED.unclaimed,
    median_seconds_to_first_quote = EXCLUDED.median_seconds_to_first_quote,
    active_drivers = EXCLUDED.active_drivers,
    new_riders = EXCLUDED.new_riders,
    repeat_riders = EXCLUDED.repeat_riders,
    messages_sent = EXCLUDED.messages_sent;
END;
$$;

DO $$
BEGIN
  PERFORM cron.unschedule('v3-rollup');
EXCEPTION WHEN OTHERS THEN NULL;
END;
$$;

SELECT cron.schedule(
  'v3-rollup',
  '30 18 * * *',
  $$ SELECT v3_rollup_day((NOW() - INTERVAL '1 day')::date); $$
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security
--
-- Every application table is locked down with RLS and NO policies. The backend
-- connects with the service role key (BYPASSRLS) so it is unaffected; the anon
-- and authenticated keys get zero rows. Without this, anyone holding the
-- publishable key can read driver KYC URLs, Aadhaar numbers, rider phone
-- numbers and every message transcript.
--
-- A NEW TABLE MUST BE ADDED HERE. A table created without RLS is world-readable.
--
-- spatial_ref_sys is excluded on purpose - PostGIS functions read it directly.
-- storage.objects is excluded too; Supabase manages Storage separately.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE service_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE localities ENABLE ROW LEVEL SECURITY;
ALTER TABLE landmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE town_interest ENABLE ROW LEVEL SECURITY;
ALTER TABLE riders ENABLE ROW LEVEL SECURITY;
ALTER TABLE drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_dispatches ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_otps ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE bot_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE help_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE route_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_summary ENABLE ROW LEVEL SECURITY;

-- Sanity check: every row must read true except spatial_ref_sys.
SELECT relname, relrowsecurity
FROM pg_class
WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
ORDER BY relname;
