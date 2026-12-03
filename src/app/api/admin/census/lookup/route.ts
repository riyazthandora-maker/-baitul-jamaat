import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { normalizeName } from "@/lib/census-matching";

interface FamilyRow {
  id: string;
  name: string;
  head_member_id: string;
  family_members:
    | {
        member_id: string;
        relationship: string;
        member: { full_name: string } | null;
      }[]
    | null;
}

// GET /api/admin/census/lookup?type=family&q=term
// GET /api/admin/census/lookup?type=member&q=term
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.app_metadata?.role !== "masjid_admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const masjidId = user.app_metadata.masjid_id as string;

  const type = request.nextUrl.searchParams.get("type");
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  const needle = normalizeName(q);

  if (type === "family") {
    const { data, error } = await supabase
      .from("families")
      .select("id, name, head_member_id, family_members(member_id, relationship, member:members(full_name))")
      .eq("masjid_id", masjidId)
      .order("name")
      .limit(500);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const items = ((data ?? []) as unknown as FamilyRow[])
      .map((f) => {
        const members = f.family_members ?? [];
        const head =
          members.find((m) => m.member_id === f.head_member_id) ??
          members.find((m) => m.relationship === "head");
        return {
          id: f.id,
          name: f.name,
          head_name: head?.member?.full_name ?? null,
          member_count: members.length,
          _haystack: normalizeName(
            [f.name, ...members.map((m) => m.member?.full_name)].filter(Boolean).join(" ")
          ),
        };
      })
      .filter((f) => !needle || f._haystack.includes(needle))
      .slice(0, 20)
      .map(({ _haystack, ...rest }) => rest);

    return NextResponse.json({ items });
  }

  if (type === "member") {
    let query = supabase
      .from("members")
      .select("id, full_name, member_number, phone")
      .eq("masjid_id", masjidId)
      .eq("status", "active")
      .order("full_name")
      .limit(20);

    if (q) {
      const safe = q.replace(/[%,]/g, " ");
      query = query.or(`full_name.ilike.%${safe}%,phone.ilike.%${safe}%`);
    }

    const { data, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ items: data ?? [] });
  }

  return NextResponse.json({ error: "type must be family or member" }, { status: 400 });
}
