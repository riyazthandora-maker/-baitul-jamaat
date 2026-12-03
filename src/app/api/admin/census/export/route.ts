import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateCensusReportPdf } from "@/lib/pdf";
import {
  RESIDENCE_TYPE_LABELS,
  RATION_CARD_LABELS,
  MARITAL_STATUS_LABELS,
  JOB_SECTOR_LABELS,
} from "@/lib/census";

const labelOf = (map: Record<string, { en: string }>, value?: string | null) =>
  value ? map[value]?.en ?? value : "";

function csvEscape(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  return `"${s.replace(/"/g, '""')}"`;
}

function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  return [headers, ...rows].map((r) => r.map(csvEscape).join(",")).join("\r\n");
}

// GET /api/admin/census/export?format=csv&type=families|members
// GET /api/admin/census/export?format=pdf
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.app_metadata?.role !== "masjid_admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const masjidId = user.app_metadata.masjid_id as string;

  const format = request.nextUrl.searchParams.get("format") ?? "csv";
  const type = request.nextUrl.searchParams.get("type") ?? "families";

  const [
    { data: masjid },
    { data: families },
    { data: memberRows },
    { data: familyCensus },
    { data: memberCensus },
    { data: contacts },
    { count: totalFamilies },
    { count: activeMembers },
  ] = await Promise.all([
    supabase.from("masjids").select("name, address").eq("id", masjidId).single(),
    supabase.from("families").select("id, name").eq("masjid_id", masjidId).order("name"),
    supabase
      .from("members")
      .select("id, full_name, member_number")
      .eq("masjid_id", masjidId)
      .eq("status", "active")
      .order("full_name"),
    supabase.from("family_census").select("*").eq("masjid_id", masjidId),
    supabase.from("member_census").select("*").eq("masjid_id", masjidId),
    supabase
      .from("family_emergency_contacts")
      .select("family_id, sort_order, name, mobile")
      .eq("masjid_id", masjidId)
      .order("sort_order"),
    supabase.from("families").select("id", { count: "exact", head: true }).eq("masjid_id", masjidId),
    supabase
      .from("members")
      .select("id", { count: "exact", head: true })
      .eq("masjid_id", masjidId)
      .eq("status", "active"),
  ]);

  if (!masjid) return NextResponse.json({ error: "Masjid not found" }, { status: 404 });

  const familyNameById = new Map((families ?? []).map((f) => [f.id, f.name]));
  const memberById = new Map((memberRows ?? []).map((m) => [m.id, m]));

  const contactsByFamily = new Map<string, string[]>();
  for (const c of contacts ?? []) {
    const list = contactsByFamily.get(c.family_id) ?? [];
    list.push(`${c.name} (${c.mobile})`);
    contactsByFamily.set(c.family_id, list);
  }

  const familyRows = (familyCensus ?? [])
    .map((fc) => ({
      family_name: familyNameById.get(fc.family_id) ?? "—",
      zone_no: fc.zone_no ?? "",
      house_name: fc.house_name ?? "",
      house_head_name: fc.house_head_name ?? "",
      head_father_name: fc.head_father_name ?? "",
      area: fc.area ?? "",
      ward_no: fc.ward_no ?? "",
      building_no: fc.building_no ?? "",
      residence_type: labelOf(RESIDENCE_TYPE_LABELS, fc.residence_type),
      ration_card: labelOf(RATION_CARD_LABELS, fc.ration_card),
      mobile_sms: fc.mobile_sms ?? "",
      whatsapp: fc.whatsapp ?? "",
      remark: fc.remark ?? "",
      census_year: fc.census_year ?? "",
      emergency_contacts: (contactsByFamily.get(fc.family_id) ?? []).join("; "),
    }))
    .sort((a, b) => a.family_name.localeCompare(b.family_name));

  const memberRowsOut = (memberCensus ?? [])
    .map((mc) => {
      const m = memberById.get(mc.member_id);
      return {
        full_name: m?.full_name ?? mc.full_name ?? "—",
        member_number: m?.member_number ?? "",
        father_name: mc.father_name ?? "",
        blood_group: mc.blood_group ?? "",
        gender: mc.gender ?? "",
        marital_status: labelOf(MARITAL_STATUS_LABELS, mc.marital_status),
        relationship_to_head: mc.relationship_to_head ?? "",
        job: mc.job ?? "",
        job_place: mc.job_place ?? "",
        job_sector: labelOf(JOB_SECTOR_LABELS, mc.job_sector),
        religious_education: mc.religious_education ?? "",
        secular_education: mc.secular_education ?? "",
        physical_condition: mc.physical_condition ?? "",
        is_orphan: mc.is_orphan ? "Yes" : "No",
        census_year: mc.census_year ?? "",
      };
    })
    .sort((a, b) => a.full_name.localeCompare(b.full_name));

  const date = new Date().toISOString().slice(0, 10);

  if (format === "pdf") {
    const pdfBytes = await generateCensusReportPdf({
      masjid,
      summary: {
        familiesWithCensus: familyRows.length,
        totalFamilies: totalFamilies ?? (families ?? []).length,
        membersWithCensus: memberRowsOut.length,
        totalActiveMembers: activeMembers ?? (memberRows ?? []).length,
      },
      families: familyRows.map((f) => ({
        family_name: f.family_name,
        house_head_name: f.house_head_name || null,
        area: f.area || null,
        residence_type: f.residence_type || null,
        ration_card: f.ration_card || null,
        mobile: f.mobile_sms || f.whatsapp || null,
      })),
      members: memberRowsOut.map((m) => ({
        full_name: m.full_name,
        member_number: m.member_number || null,
        blood_group: m.blood_group || null,
        marital_status: m.marital_status || null,
        job_sector: m.job_sector || null,
        is_orphan: m.is_orphan === "Yes",
      })),
    });

    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="census-report-${date}.pdf"`,
      },
    });
  }

  let csv: string;
  let filename: string;
  if (type === "members") {
    csv = toCsv(
      [
        "Member", "Member Number", "Father's Name", "Blood Group", "Gender", "Marital Status",
        "Relationship to Head", "Job", "Job Place", "Job Sector", "Religious Education",
        "Secular Education", "Physical Condition", "Orphan", "Census Year",
      ],
      memberRowsOut.map((m) => [
        m.full_name, m.member_number, m.father_name, m.blood_group, m.gender, m.marital_status,
        m.relationship_to_head, m.job, m.job_place, m.job_sector, m.religious_education,
        m.secular_education, m.physical_condition, m.is_orphan, m.census_year,
      ])
    );
    filename = `census-members-${date}.csv`;
  } else {
    csv = toCsv(
      [
        "Family", "Zone No", "House Name", "House Head", "Head's Father", "Area", "Ward No",
        "Building No", "Residence Type", "Ration Card", "Mobile (SMS)", "WhatsApp", "Remark",
        "Census Year", "Emergency Contacts",
      ],
      familyRows.map((f) => [
        f.family_name, f.zone_no, f.house_name, f.house_head_name, f.head_father_name, f.area,
        f.ward_no, f.building_no, f.residence_type, f.ration_card, f.mobile_sms, f.whatsapp,
        f.remark, f.census_year, f.emergency_contacts,
      ])
    );
    filename = `census-families-${date}.csv`;
  }

  return new NextResponse("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
