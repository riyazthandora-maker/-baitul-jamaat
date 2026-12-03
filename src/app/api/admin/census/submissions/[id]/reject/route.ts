import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient, createAdminClient } from "@/lib/supabase/server";

const RejectSchema = z.object({
  reason: z.string().trim().max(1000).optional(),
});

// POST /api/admin/census/submissions/[id]/reject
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

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const parsed = RejectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reason" }, { status: 400 });
  }

  const adminSupabase = await createAdminClient();
  const { data, error } = await adminSupabase.rpc("reject_census_submission", {
    p_masjid_id: masjidId,
    p_submission_id: id,
    p_actor_id: user.id,
    p_reason: parsed.data.reason || null,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true, result: data });
}
