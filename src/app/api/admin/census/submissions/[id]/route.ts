import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  scoreFamily,
  scoreMember,
  type FamilyCandidate,
  type MemberCandidate,
} from "@/lib/census-matching";

interface FamilyRow {
  id: string;
  name: string;
  head_member_id: string;
  family_members:
    | {
        member_id: string;
        relationship: string;
        member: { full_name: string; phone: string | null } | null;
      }[]
    | null;
}

// GET /api/admin/census/submissions/[id]
// Returns the submission plus name/phone suggestions for the family and each person.
export async function GET(
  _request: NextRequest,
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

  const { data: submission, error } = await supabase
    .from("census_submissions")
    .select("*")
    .eq("id", id)
    .eq("masjid_id", masjidId)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!submission) return NextResponse.json({ error: "Submission not found" }, { status: 404 });

  const [{ data: familyRows }, { data: memberRows }] = await Promise.all([
    supabase
      .from("families")
      .select(
        "id, name, head_member_id, family_members(member_id, relationship, member:members(full_name, phone))"
      )
      .eq("masjid_id", masjidId)
      .order("name"),
    supabase
      .from("members")
      .select("id, full_name, member_number, phone")
      .eq("masjid_id", masjidId)
      .eq("status", "active")
      .order("full_name"),
  ]);

  const families: FamilyCandidate[] = ((familyRows ?? []) as unknown as FamilyRow[]).map((f) => {
    const members = f.family_members ?? [];
    const head = members.find((m) => m.member_id === f.head_member_id) ?? members.find((m) => m.relationship === "head");
    return {
      id: f.id,
      name: f.name,
      head_name: head?.member?.full_name ?? null,
      member_names: members.map((m) => m.member?.full_name).filter((n): n is string => Boolean(n)),
      phones: members.map((m) => m.member?.phone).filter((p): p is string => Boolean(p)),
    };
  });

  const familySuggestions = families
    .map((family) => ({ family, ...scoreFamily(submission, family) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((s) => ({
      id: s.family.id,
      name: s.family.name,
      head_name: s.family.head_name,
      member_count: s.family.member_names.length,
      score: s.score,
      reason: s.reason,
    }));

  const members = (memberRows ?? []) as MemberCandidate[];
  const householdPhones = [submission.mobile_sms, submission.whatsapp];
  const persons: unknown[] = Array.isArray(submission.persons) ? submission.persons : [];

  const personSuggestions = persons.map((raw) => {
    const person = raw as { full_name?: string; father_name?: string };
    return members
      .map((member) => ({ member, ...scoreMember(person, member, householdPhones) }))
      .filter((s) => s.score >= 60)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((s) => ({
        id: s.member.id,
        full_name: s.member.full_name,
        member_number: s.member.member_number,
        phone: s.member.phone,
        score: s.score,
        reason: s.reason,
      }));
  });

  return NextResponse.json({
    submission,
    family_suggestions: familySuggestions,
    person_suggestions: personSuggestions,
  });
}
