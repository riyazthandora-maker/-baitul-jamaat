import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient, createAdminClient } from "@/lib/supabase/server";

const ApproveSchema = z.object({
  family_id: z.string().uuid().nullable().optional(),
  apply_family: z.boolean().optional().default(true),
  apply_persons: z.boolean().optional().default(true),
  person_mappings: z
    .array(
      z.object({
        index: z.number().int().min(0),
        member_id: z.string().uuid(),
      })
    )
    .optional()
    .default([]),
});

// POST /api/admin/census/submissions/[id]/approve
export async function POST(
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const parsed = ApproveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const { family_id, apply_family, apply_persons, person_mappings } = parsed.data;

  if (apply_family && !family_id) {
    return NextResponse.json(
      { error: "Select a family to apply the household section" },
      { status: 400 }
    );
  }
  if (!family_id && person_mappings.length === 0) {
    return NextResponse.json(
      { error: "Map the household to a family or at least one member before approving" },
      { status: 400 }
    );
  }

  const adminSupabase = await createAdminClient();
  const { data, error } = await adminSupabase.rpc("apply_census_submission", {
    p_masjid_id: masjidId,
    p_submission_id: id,
    p_actor_id: user.id,
    p_family_id: family_id ?? null,
    p_person_mappings: person_mappings,
    p_apply_family: apply_family && Boolean(family_id),
    p_apply_persons: apply_persons,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true, result: data });
}
