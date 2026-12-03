import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const STATUSES = new Set(["pending", "approved", "rejected"]);

// GET /api/admin/census/submissions?status=pending&q=term
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.app_metadata?.role !== "masjid_admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const masjidId = user.app_metadata.masjid_id as string;

  const statusParam = request.nextUrl.searchParams.get("status") ?? "pending";
  const status = STATUSES.has(statusParam) ? statusParam : "pending";
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();

  let query = supabase
    .from("census_submissions")
    .select(
      "id, created_at, status, house_head_name, house_name, area, mobile_sms, whatsapp, census_year, persons, emergency_contacts, reviewed_at"
    )
    .eq("masjid_id", masjidId)
    .eq("status", status)
    .order("created_at", { ascending: false })
    .limit(200);

  if (q) {
    const safe = q.replace(/[%,]/g, " ");
    query = query.or(
      `house_head_name.ilike.%${safe}%,house_name.ilike.%${safe}%,mobile_sms.ilike.%${safe}%,whatsapp.ilike.%${safe}%`
    );
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const submissions = (data ?? []).map((s) => ({
    ...s,
    person_count: Array.isArray(s.persons) ? s.persons.length : 0,
    contact_count: Array.isArray(s.emergency_contacts) ? s.emergency_contacts.length : 0,
    persons: undefined,
    emergency_contacts: undefined,
  }));

  return NextResponse.json({ submissions, status });
}
