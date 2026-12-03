import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import {
  BLOOD_GROUP_VALUES,
  MARITAL_STATUS_VALUES,
  JOB_SECTOR_VALUES,
  CURRENT_CENSUS_YEAR,
} from "@/lib/census";

const emptyToNull = (v: unknown) => (v === "" || v === undefined || v === null ? null : v);
const text = (max: number) =>
  z.preprocess((v) => (v === undefined || v === null ? "" : String(v)), z.string().trim().max(max));

const MemberCensusSchema = z.object({
  father_name: text(160).optional().default(""),
  blood_group: z.preprocess(emptyToNull, z.enum(BLOOD_GROUP_VALUES).nullable()),
  physical_condition: text(300).optional().default(""),
  marital_status: z.preprocess(emptyToNull, z.enum(MARITAL_STATUS_VALUES).nullable()),
  job_place: text(120).optional().default(""),
  job_sector: z.preprocess(emptyToNull, z.enum(JOB_SECTOR_VALUES).nullable()),
  religious_education: text(120).optional().default(""),
  secular_education: text(120).optional().default(""),
  relationship_to_head: text(60).optional().default(""),
  is_orphan: z.boolean().optional().default(false),
});

// PATCH /api/admin/members/[id]/census — admin edit of the personal census section.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.app_metadata?.role !== "masjid_admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const masjidId = user.app_metadata.masjid_id as string;

  const adminSupabase = await createAdminClient();
  const { data: member } = await adminSupabase
    .from("members")
    .select("id")
    .eq("id", id)
    .eq("masjid_id", masjidId)
    .maybeSingle();
  if (!member) return NextResponse.json({ error: "Member not found" }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const parsed = MemberCensusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const data = parsed.data;

  const { data: existing } = await adminSupabase
    .from("member_census")
    .select("census_year, filled_by")
    .eq("member_id", id)
    .eq("masjid_id", masjidId)
    .maybeSingle();

  const row = {
    masjid_id: masjidId,
    member_id: id,
    father_name: data.father_name || null,
    blood_group: data.blood_group,
    physical_condition: data.physical_condition || null,
    marital_status: data.marital_status,
    job_place: data.job_place || null,
    job_sector: data.job_sector,
    religious_education: data.religious_education || null,
    secular_education: data.secular_education || null,
    relationship_to_head: data.relationship_to_head || null,
    is_orphan: data.is_orphan,
    census_year: existing?.census_year ?? CURRENT_CENSUS_YEAR,
    status: "verified" as const,
    verified_by: user.id,
    verified_at: new Date().toISOString(),
    ...(existing ? {} : { filled_by: user.id }),
  };

  const { error } = await adminSupabase
    .from("member_census")
    .upsert(row, { onConflict: "member_id" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await adminSupabase.from("audit_log").insert({
    masjid_id: masjidId,
    actor_id: user.id,
    table_name: "member_census",
    record_id: id,
    action: "census_member_edit",
    after_data: row,
  });

  return NextResponse.json({ success: true });
}
