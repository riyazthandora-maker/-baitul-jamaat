import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import {
  RESIDENCE_TYPE_VALUES,
  RATION_CARD_VALUES,
  CURRENT_CENSUS_YEAR,
} from "@/lib/census";

const emptyToNull = (v: unknown) => (v === "" || v === undefined || v === null ? null : v);
const text = (max: number) =>
  z.preprocess((v) => (v === undefined || v === null ? "" : String(v)), z.string().trim().max(max));

const FamilyCensusSchema = z.object({
  zone_no: text(40).optional().default(""),
  house_name: text(160).optional().default(""),
  house_head_name: text(160).optional().default(""),
  head_father_name: text(160).optional().default(""),
  area: text(200).optional().default(""),
  mobile_sms: text(20).optional().default(""),
  whatsapp: text(20).optional().default(""),
  residence_type: z.preprocess(emptyToNull, z.enum(RESIDENCE_TYPE_VALUES).nullable()),
  ration_card: z.preprocess(emptyToNull, z.enum(RATION_CARD_VALUES).nullable()),
  ward_no: text(80).optional().default(""),
  building_no: text(80).optional().default(""),
  remark: text(1000).optional().default(""),
  emergency_contacts: z
    .array(
      z.object({
        sort_order: z.number().int().min(1).max(3),
        name: z.string().trim().max(120),
        mobile: z.string().trim().max(20),
      })
    )
    .max(3)
    .optional()
    .default([]),
});

// PUT /api/admin/families/[id]/census — admin edit of the shared family census section.
export async function PUT(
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
  const { data: family } = await adminSupabase
    .from("families")
    .select("id")
    .eq("id", id)
    .eq("masjid_id", masjidId)
    .maybeSingle();
  if (!family) return NextResponse.json({ error: "Family not found" }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const parsed = FamilyCensusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const data = parsed.data;

  const { data: existing } = await adminSupabase
    .from("family_census")
    .select("census_year, filled_by")
    .eq("family_id", id)
    .eq("masjid_id", masjidId)
    .maybeSingle();

  const row = {
    masjid_id: masjidId,
    family_id: id,
    zone_no: data.zone_no || null,
    house_name: data.house_name || null,
    house_head_name: data.house_head_name || null,
    head_father_name: data.head_father_name || null,
    area: data.area || null,
    mobile_sms: data.mobile_sms || null,
    whatsapp: data.whatsapp || null,
    residence_type: data.residence_type,
    ration_card: data.ration_card,
    ward_no: data.ward_no || null,
    building_no: data.building_no || null,
    remark: data.remark || null,
    census_year: existing?.census_year ?? CURRENT_CENSUS_YEAR,
    status: "verified" as const,
    verified_by: user.id,
    verified_at: new Date().toISOString(),
    ...(existing ? {} : { filled_by: user.id }),
  };

  const { error } = await adminSupabase
    .from("family_census")
    .upsert(row, { onConflict: "family_id" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Replace each of the 3 contact slots: upsert when filled, delete when cleared.
  for (const sort of [1, 2, 3]) {
    const contact = data.emergency_contacts.find((c) => c.sort_order === sort);
    if (contact && contact.name && contact.mobile) {
      const { error: contactErr } = await adminSupabase
        .from("family_emergency_contacts")
        .upsert(
          { masjid_id: masjidId, family_id: id, sort_order: sort, name: contact.name, mobile: contact.mobile },
          { onConflict: "family_id,sort_order" }
        );
      if (contactErr) return NextResponse.json({ error: contactErr.message }, { status: 500 });
    } else {
      await adminSupabase
        .from("family_emergency_contacts")
        .delete()
        .eq("family_id", id)
        .eq("sort_order", sort);
    }
  }

  await adminSupabase.from("audit_log").insert({
    masjid_id: masjidId,
    actor_id: user.id,
    table_name: "family_census",
    record_id: id,
    action: "census_family_edit",
    after_data: { ...row, emergency_contacts: data.emergency_contacts },
  });

  return NextResponse.json({ success: true });
}
