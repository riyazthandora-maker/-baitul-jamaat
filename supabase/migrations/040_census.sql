-- =============================================================
-- Migration 040: Census module — schema + RLS
-- -------------------------------------------------------------
-- The census is a survey layer attached to EXISTING members and
-- families (no new members are created from census data).
--
--   census_submissions        staging queue (public form → admin review)
--   family_census             approved shared household section (1:1 families)
--   member_census             approved personal section        (1:1 members)
--   family_emergency_contacts up to 3 per family (approved)
--
-- "Personal" answers go to member_census + fill-empty core members fields.
-- "Family" answers go to family_census and are shared by every member.
-- Merge logic lives in migration 041.
-- =============================================================

-- ---------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------
CREATE TYPE residence_type AS ENUM ('own', 'rent', 'colony', 'poramboke');
CREATE TYPE ration_card_type AS ENUM ('bpl', 'apl', 'aay');
CREATE TYPE census_marital_status AS ENUM ('single', 'married', 'widow', 'widower', 'divorce', 'separate');
CREATE TYPE census_job_sector AS ENUM ('govt', 'central_govt', 'private', 'abroad', 'other');
CREATE TYPE census_status AS ENUM ('draft', 'submitted', 'verified');
CREATE TYPE census_submission_status AS ENUM ('pending', 'approved', 'rejected');

-- ---------------------------------------------------------------
-- 2. census_submissions — public form lands here, admin reviews
--    persons / emergency_contacts are JSON arrays (see API shape):
--      persons: [{ sl_no, full_name, father_name, gender, blood_group,
--                  relationship, dob, physical_condition, marital_status,
--                  job, job_place, job_sector, religious_education,
--                  secular_education, is_orphan }]
--      emergency_contacts: [{ sort_order, name, mobile }]
-- ---------------------------------------------------------------
CREATE TABLE census_submissions (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  masjid_id            UUID NOT NULL REFERENCES masjids(id) ON DELETE CASCADE,

  status               census_submission_status NOT NULL DEFAULT 'pending',

  -- household section (shared by the family)
  zone_no              TEXT,
  house_name           TEXT,
  house_head_name      TEXT,
  head_father_name     TEXT,
  area                 TEXT,
  mobile_sms           TEXT,
  whatsapp             TEXT,
  residence_type       residence_type,
  ration_card          ration_card_type,
  ward_no              TEXT,
  building_no          TEXT,
  remark               TEXT,

  -- member + contact sections
  persons              JSONB NOT NULL DEFAULT '[]'::JSONB,
  emergency_contacts   JSONB NOT NULL DEFAULT '[]'::JSONB,

  -- review/resolution
  matched_family_id    UUID REFERENCES families(id) ON DELETE SET NULL,
  reviewed_by          UUID,
  reviewed_at          TIMESTAMPTZ,
  review_notes         TEXT,

  census_year          INTEGER,
  ip_hash              TEXT
);

-- ---------------------------------------------------------------
-- 3. family_census — approved household section (one row per family)
-- ---------------------------------------------------------------
CREATE TABLE family_census (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  masjid_id          UUID NOT NULL REFERENCES masjids(id) ON DELETE CASCADE,
  family_id          UUID NOT NULL UNIQUE REFERENCES families(id) ON DELETE CASCADE,

  zone_no            TEXT,
  house_name         TEXT,
  house_head_name    TEXT,
  head_father_name   TEXT,
  area               TEXT,
  mobile_sms         TEXT,
  whatsapp           TEXT,
  residence_type     residence_type,
  ration_card        ration_card_type,
  ward_no            TEXT,
  building_no        TEXT,
  remark             TEXT,

  census_year        INTEGER,
  status             census_status NOT NULL DEFAULT 'submitted',
  submission_id      UUID REFERENCES census_submissions(id) ON DELETE SET NULL,
  filled_by          UUID,
  verified_by        UUID,
  verified_at        TIMESTAMPTZ
);

-- ---------------------------------------------------------------
-- 4. member_census — approved personal section (one row per member)
-- ---------------------------------------------------------------
CREATE TABLE member_census (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  masjid_id            UUID NOT NULL REFERENCES masjids(id) ON DELETE CASCADE,
  member_id            UUID NOT NULL UNIQUE REFERENCES members(id) ON DELETE CASCADE,

  father_name          TEXT,
  blood_group          TEXT CHECK (blood_group IS NULL OR blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  physical_condition   TEXT,
  marital_status       census_marital_status,
  job_place            TEXT,
  job_sector           census_job_sector,
  religious_education  TEXT,
  secular_education    TEXT,
  is_orphan            BOOLEAN NOT NULL DEFAULT FALSE,
  relationship_to_head TEXT,

  -- snapshot of identity captured on the paper form
  full_name            TEXT,
  dob                  DATE,
  gender               TEXT,
  job                  TEXT,

  census_year          INTEGER,
  status               census_status NOT NULL DEFAULT 'submitted',
  submission_id        UUID REFERENCES census_submissions(id) ON DELETE SET NULL,
  filled_by            UUID,
  verified_by          UUID,
  verified_at          TIMESTAMPTZ
);

-- ---------------------------------------------------------------
-- 5. family_emergency_contacts — up to 3 per family
-- ---------------------------------------------------------------
CREATE TABLE family_emergency_contacts (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  masjid_id  UUID NOT NULL REFERENCES masjids(id) ON DELETE CASCADE,
  family_id  UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  sort_order SMALLINT NOT NULL CHECK (sort_order BETWEEN 1 AND 3),
  name       TEXT NOT NULL,
  mobile     TEXT NOT NULL,
  UNIQUE (family_id, sort_order)
);

-- ---------------------------------------------------------------
-- 6. Indexes
-- ---------------------------------------------------------------
CREATE INDEX idx_census_submissions_masjid_status ON census_submissions(masjid_id, status);
CREATE INDEX idx_census_submissions_masjid_created ON census_submissions(masjid_id, created_at DESC);
CREATE INDEX idx_family_census_masjid ON family_census(masjid_id);
CREATE INDEX idx_member_census_masjid ON member_census(masjid_id);
CREATE INDEX idx_family_emergency_contacts_family ON family_emergency_contacts(family_id);

-- ---------------------------------------------------------------
-- 7. updated_at auto-maintenance
-- ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_census_submissions_updated_at
  BEFORE UPDATE ON census_submissions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_family_census_updated_at
  BEFORE UPDATE ON family_census
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_member_census_updated_at
  BEFORE UPDATE ON member_census
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------
-- 8. Row Level Security
-- ---------------------------------------------------------------
ALTER TABLE census_submissions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_census             ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_census             ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_emergency_contacts ENABLE ROW LEVEL SECURITY;

-- census_submissions: super admin all; masjid admin read/update/delete own.
-- Public INSERT happens via the service role (bypasses RLS) in the API route.
CREATE POLICY "super_admin: full access to census_submissions"
  ON census_submissions FOR ALL
  USING (auth_role() = 'super_admin')
  WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "masjid_admin: read own census_submissions"
  ON census_submissions FOR SELECT
  USING (auth_role() = 'masjid_admin' AND masjid_id = auth_masjid_id());

CREATE POLICY "masjid_admin: update own census_submissions"
  ON census_submissions FOR UPDATE
  USING (auth_role() = 'masjid_admin' AND masjid_id = auth_masjid_id())
  WITH CHECK (auth_role() = 'masjid_admin' AND masjid_id = auth_masjid_id());

CREATE POLICY "masjid_admin: delete own census_submissions"
  ON census_submissions FOR DELETE
  USING (auth_role() = 'masjid_admin' AND masjid_id = auth_masjid_id());

-- family_census: super admin all; masjid admin all own.
CREATE POLICY "super_admin: full access to family_census"
  ON family_census FOR ALL
  USING (auth_role() = 'super_admin')
  WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "masjid_admin: full access to own family_census"
  ON family_census FOR ALL
  USING (auth_role() = 'masjid_admin' AND masjid_id = auth_masjid_id())
  WITH CHECK (auth_role() = 'masjid_admin' AND masjid_id = auth_masjid_id());

-- member_census: super admin all; masjid admin all own.
-- (Members have no census access in v1 — the public QR flow + admin review
--  means there is no member login surface for census. Add member read via a
--  SECURITY DEFINER helper later if self-view is needed; a plain RLS join on
--  family_members would read nothing because migration 011 has no member policy.)
CREATE POLICY "super_admin: full access to member_census"
  ON member_census FOR ALL
  USING (auth_role() = 'super_admin')
  WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "masjid_admin: full access to own member_census"
  ON member_census FOR ALL
  USING (auth_role() = 'masjid_admin' AND masjid_id = auth_masjid_id())
  WITH CHECK (auth_role() = 'masjid_admin' AND masjid_id = auth_masjid_id());

-- family_emergency_contacts: super admin all; masjid admin all own.
CREATE POLICY "super_admin: full access to family_emergency_contacts"
  ON family_emergency_contacts FOR ALL
  USING (auth_role() = 'super_admin')
  WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "masjid_admin: full access to own family_emergency_contacts"
  ON family_emergency_contacts FOR ALL
  USING (auth_role() = 'masjid_admin' AND masjid_id = auth_masjid_id())
  WITH CHECK (auth_role() = 'masjid_admin' AND masjid_id = auth_masjid_id());

-- ---------------------------------------------------------------
-- 9. Explicit grants (new tables no longer inherit them automatically).
--    RLS still enforces per-row access. anon gets nothing here —
--    public submissions are inserted via the service role in the API.
-- ---------------------------------------------------------------
GRANT SELECT, UPDATE, DELETE ON public.census_submissions        TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_census             TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_census             TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_emergency_contacts TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.census_submissions        TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_census             TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_census             TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_emergency_contacts TO service_role;
