PRAGMA foreign_keys = ON;

CREATE TABLE properties (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Lahore',
  area TEXT NOT NULL,
  address TEXT,
  gender_policy TEXT NOT NULL CHECK (gender_policy IN ('men','women','mixed_separate','unknown')),
  accepts_students INTEGER CHECK (accepts_students IN (0,1)),
  accepts_professionals INTEGER CHECK (accepts_professionals IN (0,1)),
  min_stay_months INTEGER CHECK (min_stay_months >= 1),
  advertised_from_pkr INTEGER CHECK (advertised_from_pkr >= 0),
  price_basis TEXT NOT NULL DEFAULT 'unconfirmed' CHECK (price_basis IN ('published_starting','published_room','demo','unconfirmed')),
  latitude REAL CHECK (latitude BETWEEN -90 AND 90),
  longitude REAL CHECK (longitude BETWEEN -180 AND 180),
  pin_status TEXT NOT NULL DEFAULT 'missing' CHECK (pin_status IN ('missing','area_approximate','owner_verified','admin_verified','demo')),
  pin_source_url TEXT,
  pin_checked_at TEXT,
  pin_notes TEXT,
  listing_status TEXT NOT NULL CHECK (listing_status IN ('candidate','submitted','approved','demo')),
  source_url TEXT,
  source_checked_at TEXT,
  evidence_notes TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL)),
  CHECK ((pin_status = 'missing') = (latitude IS NULL)),
  CHECK (listing_status != 'candidate' OR pin_status IN ('missing','area_approximate'))
);

CREATE TABLE room_options (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  beds_per_room INTEGER CHECK (beds_per_room > 0),
  rent_per_person_pkr INTEGER CHECK (rent_per_person_pkr >= 0),
  rent_basis TEXT NOT NULL CHECK (rent_basis IN ('published','demo','unknown')),
  gender_policy TEXT NOT NULL CHECK (gender_policy IN ('men','women','unknown')),
  vacancies INTEGER CHECK (vacancies >= 0),
  availability_checked_at TEXT,
  deposit_pkr INTEGER CHECK (deposit_pkr >= 0),
  deposit_refundable INTEGER CHECK (deposit_refundable IN (0,1)),
  deposit_refund_terms TEXT,
  admission_fee_pkr INTEGER CHECK (admission_fee_pkr >= 0),
  UNIQUE(property_id,label)
);

CREATE TABLE charges (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES room_options(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('mess','electricity','ac_electricity','water','wifi','laundry','other')),
  policy TEXT NOT NULL CHECK (policy IN ('included','mandatory_extra','optional_extra','variable','not_offered','unknown')),
  monthly_amount_pkr INTEGER CHECK (monthly_amount_pkr >= 0),
  amount_basis TEXT NOT NULL CHECK (amount_basis IN ('published','demo','unknown')),
  notes TEXT,
  UNIQUE(room_id,kind),
  CHECK (policy NOT IN ('included','not_offered','unknown','variable') OR monthly_amount_pkr IS NULL)
);

CREATE TABLE amenities (
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  amenity TEXT NOT NULL CHECK (amenity IN ('ac','water_cooler','fridge','wifi','backup_power','security','attached_bath','geyser','transport','cctv')),
  status TEXT NOT NULL CHECK (status IN ('included','extra','unavailable','unknown')),
  evidence_basis TEXT NOT NULL CHECK (evidence_basis IN ('published','demo','unknown')),
  PRIMARY KEY (property_id,amenity)
);

CREATE TABLE property_photos (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  is_cover INTEGER NOT NULL DEFAULT 0 CHECK (is_cover IN (0,1)),
  alt_text TEXT NOT NULL,
  rights_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (rights_confirmed IN (0,1)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected'))
);
CREATE UNIQUE INDEX one_cover_per_property ON property_photos(property_id) WHERE is_cover = 1;

CREATE TABLE property_contacts (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  contact_name TEXT,
  contact_phone TEXT,
  consent_to_publish INTEGER NOT NULL DEFAULT 0 CHECK (consent_to_publish IN (0,1)),
  reviewed_at TEXT
);

CREATE TABLE destinations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  area TEXT NOT NULL,
  latitude REAL CHECK (latitude BETWEEN -90 AND 90),
  longitude REAL CHECK (longitude BETWEEN -180 AND 180),
  pin_status TEXT NOT NULL DEFAULT 'missing' CHECK (pin_status IN ('missing','verified','demo')),
  CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL))
);

CREATE TABLE owner_submissions (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL UNIQUE REFERENCES properties(id) ON DELETE CASCADE,
  applicant_name TEXT NOT NULL,
  applicant_email TEXT,
  applicant_phone TEXT NOT NULL,
  consent_to_contact INTEGER NOT NULL CHECK (consent_to_contact IN (0,1)),
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','rejected')),
  reviewer_notes TEXT,
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at TEXT
);

CREATE INDEX properties_search ON properties(listing_status,gender_policy,area,advertised_from_pkr);
CREATE INDEX properties_pins ON properties(pin_status,latitude,longitude);
CREATE INDEX rooms_property ON room_options(property_id,rent_per_person_pkr);
CREATE INDEX charges_room ON charges(room_id);
