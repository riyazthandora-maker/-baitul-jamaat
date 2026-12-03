import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import FamilyDetail from "./FamilyDetail";
import FamilyCensusSection from "@/components/FamilyCensusSection";

export default async function FamilyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const masjidId = user?.app_metadata?.masjid_id;

  const { data: family } = await supabase
    .from("families")
    .select("*, family_members(id, member_id, relationship, member:members(id, full_name, dob, gender, photo_url, member_number))")
    .eq("id", id)
    .eq("masjid_id", masjidId)
    .single();

  if (!family) notFound();

  // Fetch active members for add-member dropdown
  const { data: allMembers } = await supabase
    .from("members")
    .select("id, full_name, member_number")
    .eq("status", "active")
    .eq("masjid_id", masjidId)
    .order("full_name");

  const existingMemberIds = new Set((family.family_members as Array<{member_id: string}>).map((fm) => fm.member_id));
  const availableMembers = (allMembers ?? []).filter((m) => !existingMemberIds.has(m.id));

  const [{ data: familyCensus }, { data: emergencyContacts }] = await Promise.all([
    supabase
      .from("family_census")
      .select(
        "zone_no, house_name, house_head_name, head_father_name, area, mobile_sms, whatsapp, residence_type, ration_card, ward_no, building_no, remark, census_year, status"
      )
      .eq("family_id", id)
      .maybeSingle(),
    supabase
      .from("family_emergency_contacts")
      .select("sort_order, name, mobile")
      .eq("family_id", id)
      .order("sort_order"),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/admin/families" className="text-gray-400 hover:text-gray-600">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-2xl font-bold text-brand-green">{family.name}</h1>
      </div>
      <FamilyDetail family={family as any} availableMembers={availableMembers ?? []} />
      <FamilyCensusSection
        familyId={id}
        census={familyCensus ?? null}
        contacts={emergencyContacts ?? []}
      />
    </div>
  );
}
