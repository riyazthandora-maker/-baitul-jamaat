-- =============================================================
-- Migration 041: Census approval functions
-- -------------------------------------------------------------
-- apply_census_submission() turns a pending public submission into
-- approved family + member census data using a NON-DESTRUCTIVE merge:
--
--   * Personal answers  -> member_census (1:1 with the mapped member)
--                          plus fill-empty updates to members.dob/gender/job.
--   * Family answers    -> family_census (1:1 with the mapped family)
--                          plus up to 3 emergency contacts.
--
-- For every field: if the target is empty (NULL or ''), the submitted
-- value is written; if it already holds data, the existing value is
-- kept. Nothing is ever erased. Admin can override manually afterwards.
--
-- These functions are SECURITY DEFINER and callable only by the
-- service role (server-side API route); execute is revoked from PUBLIC.
-- =============================================================

CREATE OR REPLACE FUNCTION apply_census_submission(
  p_masjid_id        UUID,
  p_submission_id    UUID,
  p_actor_id         UUID,
  p_family_id        UUID,
  p_person_mappings  JSONB,          -- [{"index": 0, "member_id": "<uuid>"}, ...]
  p_apply_family     BOOLEAN DEFAULT TRUE,
  p_apply_persons    BOOLEAN DEFAULT TRUE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub            census_submissions%ROWTYPE;
  v_map            JSONB;
  v_person         JSONB;
  v_contact        JSONB;
  v_member_id      UUID;
  v_idx            INTEGER;
  v_sort           INTEGER;
  v_members_upd    INTEGER := 0;
  v_contacts_added INTEGER := 0;
BEGIN
  -- Lock the submission and validate ownership/state.
  SELECT * INTO v_sub
    FROM census_submissions
   WHERE id = p_submission_id
     AND masjid_id = p_masjid_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Census submission not found for this masjid';
  END IF;
  IF v_sub.status <> 'pending' THEN
    RAISE EXCEPTION 'Census submission is already %', v_sub.status;
  END IF;

  -- -----------------------------------------------------------
  -- Family section
  -- -----------------------------------------------------------
  IF p_apply_family AND p_family_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM families WHERE id = p_family_id AND masjid_id = p_masjid_id
    ) THEN
      RAISE EXCEPTION 'Family % not found in this masjid', p_family_id;
    END IF;

    INSERT INTO family_census (
      masjid_id, family_id, zone_no, house_name, house_head_name, head_father_name,
      area, mobile_sms, whatsapp, residence_type, ration_card, ward_no, building_no,
      remark, census_year, status, submission_id, filled_by, verified_by, verified_at
    ) VALUES (
      p_masjid_id, p_family_id,
      NULLIF(v_sub.zone_no, ''), NULLIF(v_sub.house_name, ''), NULLIF(v_sub.house_head_name, ''),
      NULLIF(v_sub.head_father_name, ''), NULLIF(v_sub.area, ''), NULLIF(v_sub.mobile_sms, ''),
      NULLIF(v_sub.whatsapp, ''), v_sub.residence_type, v_sub.ration_card,
      NULLIF(v_sub.ward_no, ''), NULLIF(v_sub.building_no, ''), NULLIF(v_sub.remark, ''),
      v_sub.census_year, 'verified', p_submission_id, p_actor_id, p_actor_id, NOW()
    )
    ON CONFLICT (family_id) DO UPDATE SET
      zone_no          = COALESCE(NULLIF(family_census.zone_no, ''),          EXCLUDED.zone_no),
      house_name       = COALESCE(NULLIF(family_census.house_name, ''),       EXCLUDED.house_name),
      house_head_name  = COALESCE(NULLIF(family_census.house_head_name, ''),  EXCLUDED.house_head_name),
      head_father_name = COALESCE(NULLIF(family_census.head_father_name, ''), EXCLUDED.head_father_name),
      area             = COALESCE(NULLIF(family_census.area, ''),             EXCLUDED.area),
      mobile_sms       = COALESCE(NULLIF(family_census.mobile_sms, ''),       EXCLUDED.mobile_sms),
      whatsapp         = COALESCE(NULLIF(family_census.whatsapp, ''),         EXCLUDED.whatsapp),
      residence_type   = COALESCE(family_census.residence_type, EXCLUDED.residence_type),
      ration_card      = COALESCE(family_census.ration_card,    EXCLUDED.ration_card),
      ward_no          = COALESCE(NULLIF(family_census.ward_no, ''),          EXCLUDED.ward_no),
      building_no      = COALESCE(NULLIF(family_census.building_no, ''),      EXCLUDED.building_no),
      remark           = COALESCE(NULLIF(family_census.remark, ''),           EXCLUDED.remark),
      census_year      = COALESCE(family_census.census_year, EXCLUDED.census_year),
      submission_id    = COALESCE(family_census.submission_id, EXCLUDED.submission_id);

    -- Emergency contacts: fill only empty slots (1..3). Never overwrite.
    IF v_sub.emergency_contacts IS NOT NULL THEN
      FOR v_contact IN SELECT * FROM jsonb_array_elements(v_sub.emergency_contacts)
      LOOP
        v_sort := COALESCE(NULLIF(v_contact->>'sort_order', '')::INTEGER, NULL);
        IF v_sort IS NULL OR v_sort < 1 OR v_sort > 3 THEN
          CONTINUE;
        END IF;
        IF NULLIF(v_contact->>'name', '') IS NOT NULL
           AND NULLIF(v_contact->>'mobile', '') IS NOT NULL THEN
          INSERT INTO family_emergency_contacts (masjid_id, family_id, sort_order, name, mobile)
          VALUES (p_masjid_id, p_family_id, v_sort, v_contact->>'name', v_contact->>'mobile')
          ON CONFLICT (family_id, sort_order) DO NOTHING;
          IF FOUND THEN
            v_contacts_added := v_contacts_added + 1;
          END IF;
        END IF;
      END LOOP;
    END IF;
  END IF;

  -- -----------------------------------------------------------
  -- Person (personal) section
  -- -----------------------------------------------------------
  IF p_apply_persons AND p_person_mappings IS NOT NULL THEN
    FOR v_map IN SELECT * FROM jsonb_array_elements(p_person_mappings)
    LOOP
      v_member_id := NULLIF(v_map->>'member_id', '')::UUID;
      v_idx       := NULLIF(v_map->>'index', '')::INTEGER;

      IF v_member_id IS NULL OR v_idx IS NULL OR v_idx < 0 THEN
        CONTINUE;
      END IF;

      -- Member must belong to this masjid.
      IF NOT EXISTS (
        SELECT 1 FROM members WHERE id = v_member_id AND masjid_id = p_masjid_id
      ) THEN
        CONTINUE;
      END IF;

      v_person := v_sub.persons -> v_idx;
      IF v_person IS NULL THEN
        CONTINUE;
      END IF;

      INSERT INTO member_census (
        masjid_id, member_id, father_name, blood_group, physical_condition,
        marital_status, job_place, job_sector, religious_education, secular_education,
        is_orphan, relationship_to_head, full_name, dob, gender, job, census_year,
        status, submission_id, filled_by, verified_by, verified_at
      ) VALUES (
        p_masjid_id, v_member_id,
        NULLIF(v_person->>'father_name', ''),
        NULLIF(v_person->>'blood_group', ''),
        NULLIF(v_person->>'physical_condition', ''),
        NULLIF(v_person->>'marital_status', '')::census_marital_status,
        NULLIF(v_person->>'job_place', ''),
        NULLIF(v_person->>'job_sector', '')::census_job_sector,
        NULLIF(v_person->>'religious_education', ''),
        NULLIF(v_person->>'secular_education', ''),
        COALESCE((v_person->>'is_orphan')::BOOLEAN, FALSE),
        NULLIF(v_person->>'relationship', ''),
        NULLIF(v_person->>'full_name', ''),
        NULLIF(v_person->>'dob', '')::DATE,
        NULLIF(v_person->>'gender', ''),
        NULLIF(v_person->>'job', ''),
        v_sub.census_year,
        'verified', p_submission_id, p_actor_id, p_actor_id, NOW()
      )
      ON CONFLICT (member_id) DO UPDATE SET
        father_name          = COALESCE(NULLIF(member_census.father_name, ''),          EXCLUDED.father_name),
        blood_group          = COALESCE(NULLIF(member_census.blood_group, ''),          EXCLUDED.blood_group),
        physical_condition   = COALESCE(NULLIF(member_census.physical_condition, ''),   EXCLUDED.physical_condition),
        marital_status       = COALESCE(member_census.marital_status,                   EXCLUDED.marital_status),
        job_place            = COALESCE(NULLIF(member_census.job_place, ''),            EXCLUDED.job_place),
        job_sector           = COALESCE(member_census.job_sector,                       EXCLUDED.job_sector),
        religious_education  = COALESCE(NULLIF(member_census.religious_education, ''),  EXCLUDED.religious_education),
        secular_education    = COALESCE(NULLIF(member_census.secular_education, ''),    EXCLUDED.secular_education),
        is_orphan            = (member_census.is_orphan OR EXCLUDED.is_orphan),
        relationship_to_head = COALESCE(NULLIF(member_census.relationship_to_head, ''), EXCLUDED.relationship_to_head),
        full_name            = COALESCE(NULLIF(member_census.full_name, ''),            EXCLUDED.full_name),
        dob                  = COALESCE(member_census.dob,                              EXCLUDED.dob),
        gender               = COALESCE(NULLIF(member_census.gender, ''),               EXCLUDED.gender),
        job                  = COALESCE(NULLIF(member_census.job, ''),                  EXCLUDED.job),
        census_year          = COALESCE(member_census.census_year,                      EXCLUDED.census_year),
        submission_id        = COALESCE(member_census.submission_id,                    EXCLUDED.submission_id);

      -- Fill-empty the member's own core fields (never overwrite).
      UPDATE members SET
        dob    = COALESCE(dob,                          NULLIF(v_person->>'dob', '')::DATE),
        gender = COALESCE(NULLIF(gender, ''),           NULLIF(v_person->>'gender', '')),
        job    = COALESCE(NULLIF(job, ''),              NULLIF(v_person->>'job', ''))
      WHERE id = v_member_id
        AND masjid_id = p_masjid_id;

      v_members_upd := v_members_upd + 1;
    END LOOP;
  END IF;

  -- -----------------------------------------------------------
  -- Mark approved + audit
  -- -----------------------------------------------------------
  UPDATE census_submissions
     SET status            = 'approved',
         matched_family_id = p_family_id,
         reviewed_by       = p_actor_id,
         reviewed_at       = NOW()
   WHERE id = p_submission_id;

  INSERT INTO audit_log (
    masjid_id, actor_id, table_name, record_id, action, before_data, after_data
  ) VALUES (
    p_masjid_id, p_actor_id, 'census_submissions', p_submission_id::TEXT, 'census_approval',
    to_jsonb(v_sub),
    jsonb_build_object(
      'family_id',       p_family_id,
      'person_mappings', p_person_mappings,
      'members_updated', v_members_upd,
      'contacts_added',  v_contacts_added
    )
  );

  RETURN jsonb_build_object(
    'submission_id',   p_submission_id,
    'family_id',       p_family_id,
    'members_updated', v_members_upd,
    'contacts_added',  v_contacts_added
  );
END;
$$;

-- -------------------------------------------------------------
-- reject_census_submission()
-- -------------------------------------------------------------
CREATE OR REPLACE FUNCTION reject_census_submission(
  p_masjid_id     UUID,
  p_submission_id UUID,
  p_actor_id      UUID,
  p_reason        TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub census_submissions%ROWTYPE;
BEGIN
  SELECT * INTO v_sub
    FROM census_submissions
   WHERE id = p_submission_id
     AND masjid_id = p_masjid_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Census submission not found for this masjid';
  END IF;
  IF v_sub.status <> 'pending' THEN
    RAISE EXCEPTION 'Census submission is already %', v_sub.status;
  END IF;

  UPDATE census_submissions
     SET status       = 'rejected',
         reviewed_by  = p_actor_id,
         reviewed_at  = NOW(),
         review_notes = p_reason
   WHERE id = p_submission_id;

  INSERT INTO audit_log (
    masjid_id, actor_id, table_name, record_id, action, before_data, after_data, reason
  ) VALUES (
    p_masjid_id, p_actor_id, 'census_submissions', p_submission_id::TEXT, 'census_rejection',
    to_jsonb(v_sub), NULL, p_reason
  );

  RETURN jsonb_build_object('submission_id', p_submission_id, 'status', 'rejected');
END;
$$;

-- -------------------------------------------------------------
-- Lock down execute: only the service role (server API) may call.
-- -------------------------------------------------------------
REVOKE ALL ON FUNCTION apply_census_submission(UUID, UUID, UUID, UUID, JSONB, BOOLEAN, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION reject_census_submission(UUID, UUID, UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION apply_census_submission(UUID, UUID, UUID, UUID, JSONB, BOOLEAN, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION reject_census_submission(UUID, UUID, UUID, TEXT) TO service_role;
