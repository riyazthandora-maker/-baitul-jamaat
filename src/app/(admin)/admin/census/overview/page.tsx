import { createClient } from "@/lib/supabase/server";
import { headers } from "next/headers";
import Link from "next/link";
import QRCode from "qrcode";
import {
  ArrowLeft, QrCode, Archive, Download,
  Users, Users2, Clock, CheckCircle2,
} from "lucide-react";
import QrDownloadButton from "@/components/QrDownloadButton";
import CopyLinkButton from "@/components/CopyLinkButton";
import { getAppUrl } from "@/lib/utils";
import {
  RESIDENCE_TYPE_LABELS,
  RATION_CARD_LABELS,
  MARITAL_STATUS_LABELS,
  JOB_SECTOR_LABELS,
} from "@/lib/census";

function countValues<T>(rows: T[], pick: (r: T) => string | null | undefined): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) {
    const v = pick(r);
    if (v) m.set(v, (m.get(v) ?? 0) + 1);
  }
  return m;
}

function toItems(
  counts: Map<string, number>,
  label: (v: string) => string
): { label: string; count: number }[] {
  return [...counts.entries()]
    .map(([value, count]) => ({ label: label(value), count }))
    .sort((a, b) => b.count - a.count);
}

function Breakdown({ title, items }: { title: string; items: { label: string; count: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
      <h3 className="font-semibold text-gray-700 text-sm mb-3">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-gray-400">No data yet.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((i) => (
            <li key={i.label}>
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="text-gray-700 truncate">{i.label}</span>
                <span className="font-semibold text-gray-800">{i.count}</span>
              </div>
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-brand-green rounded-full" style={{ width: `${(i.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function CensusOverviewPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const masjidId = user?.app_metadata?.masjid_id;

  const [
    { data: masjid },
    { data: familyCensus },
    { data: memberCensus },
    { data: activeMemberRows },
    { count: totalFamilies },
    { count: activeMembers },
    { count: pendingCount },
    { count: approvedCount },
  ] = await Promise.all([
    supabase.from("masjids").select("name, masjid_code").eq("id", masjidId).maybeSingle(),
    supabase.from("family_census").select("residence_type, ration_card").eq("masjid_id", masjidId),
    supabase
      .from("member_census")
      .select("member_id, blood_group, marital_status, job_sector, is_orphan")
      .eq("masjid_id", masjidId),
    supabase
      .from("members")
      .select("id, gender")
      .eq("masjid_id", masjidId)
      .eq("status", "active"),
    supabase.from("families").select("id", { count: "exact", head: true }).eq("masjid_id", masjidId),
    supabase
      .from("members")
      .select("id", { count: "exact", head: true })
      .eq("masjid_id", masjidId)
      .eq("status", "active"),
    supabase
      .from("census_submissions")
      .select("id", { count: "exact", head: true })
      .eq("masjid_id", masjidId)
      .eq("status", "pending"),
    supabase
      .from("census_submissions")
      .select("id", { count: "exact", head: true })
      .eq("masjid_id", masjidId)
      .eq("status", "approved"),
  ]);

  const headersList = await headers();
  const host = headersList.get("host") ?? "localhost:3000";
  const appUrl = getAppUrl(host.includes("localhost") ? `http://${host}` : `https://${host}`);
  const censusUrl = masjid?.masjid_code ? `${appUrl}/census/${masjid.masjid_code}` : "";
  const qrDataUrl =
    censusUrl.length > 0
      ? await QRCode.toDataURL(censusUrl, {
          width: 280,
          margin: 2,
          color: { dark: "#1a6b3c", light: "#ffffff" },
        })
      : null;

  const censusMemberIds = new Set((memberCensus ?? []).map((m) => m.member_id));
  const genderCounts = countValues(
    (activeMemberRows ?? []).filter((m) => censusMemberIds.has(m.id)),
    (m) => m.gender
  );
  const orphanCount = (memberCensus ?? []).filter((m) => m.is_orphan).length;

  const residenceItems = toItems(
    countValues(familyCensus ?? [], (r) => r.residence_type),
    (v) => RESIDENCE_TYPE_LABELS[v as keyof typeof RESIDENCE_TYPE_LABELS]?.en ?? v
  );
  const rationItems = toItems(
    countValues(familyCensus ?? [], (r) => r.ration_card),
    (v) => RATION_CARD_LABELS[v as keyof typeof RATION_CARD_LABELS]?.en ?? v
  );
  const bloodItems = toItems(countValues(memberCensus ?? [], (r) => r.blood_group), (v) => v);
  const maritalItems = toItems(
    countValues(memberCensus ?? [], (r) => r.marital_status),
    (v) => MARITAL_STATUS_LABELS[v as keyof typeof MARITAL_STATUS_LABELS]?.en ?? v
  );
  const jobItems = toItems(
    countValues(memberCensus ?? [], (r) => r.job_sector),
    (v) => JOB_SECTOR_LABELS[v as keyof typeof JOB_SECTOR_LABELS]?.en ?? v
  );
  const genderItems = toItems(genderCounts, (v) => v.charAt(0).toUpperCase() + v.slice(1));

  const summary = [
    { icon: Users2, label: "Families with census", value: `${familyCensus?.length ?? 0}/${totalFamilies ?? 0}`, tone: "text-brand-green" },
    { icon: Users, label: "Members with census", value: `${memberCensus?.length ?? 0}/${activeMembers ?? 0}`, tone: "text-brand-green" },
    { icon: Clock, label: "Pending submissions", value: String(pendingCount ?? 0), tone: "text-amber-600" },
    { icon: CheckCircle2, label: "Approved submissions", value: String(approvedCount ?? 0), tone: "text-green-600" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/admin/census" className="text-gray-400 hover:text-gray-600">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-2xl font-bold text-brand-green">Census Overview</h1>
      </div>

      {/* Share / QR */}
      {qrDataUrl && masjid?.masjid_code && (
        <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100 flex flex-col sm:flex-row gap-5 items-center">
          <img src={qrDataUrl} alt="Census form QR" className="w-40 h-40 flex-shrink-0" />
          <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
            <h2 className="font-semibold text-gray-800 flex items-center gap-2 justify-center sm:justify-start">
              <QrCode className="w-5 h-5 text-brand-green" /> Public census form
            </h2>
            <p className="text-sm text-gray-500">
              Share this QR or link with the community. Submissions arrive in the review queue.
            </p>
            <p className="text-xs text-gray-400 break-all font-mono">{censusUrl}</p>
            <div className="flex flex-wrap gap-2 justify-center sm:justify-start pt-1">
              <CopyLinkButton url={censusUrl} />
              <QrDownloadButton qrDataUrl={qrDataUrl} masjidCode={masjid.masjid_code} filePrefix="census-qr" />
            </div>
          </div>
        </div>
      )}

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {summary.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="bg-white rounded-xl shadow-sm p-4 border border-gray-100">
              <Icon className={`w-6 h-6 ${s.tone}`} />
              <p className="text-2xl font-bold text-gray-800 mt-2">{s.value}</p>
              <p className="text-xs text-gray-500">{s.label}</p>
            </div>
          );
        })}
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Breakdown title="Families by residence type" items={residenceItems} />
        <Breakdown title="Families by ration card" items={rationItems} />
        <Breakdown title="Members by blood group" items={bloodItems} />
        <Breakdown title="Members by marital status" items={maritalItems} />
        <Breakdown title="Members by job sector" items={jobItems} />
        <Breakdown title="Members by gender" items={genderItems} />
        <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
          <h3 className="font-semibold text-gray-700 text-sm mb-3">Orphans</h3>
          <p className="text-2xl font-bold text-gray-800">{orphanCount}</p>
          <p className="text-xs text-gray-500">Members flagged as orphan</p>
        </div>
      </div>

      {/* Exports */}
      <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100 space-y-3">
        <h2 className="font-semibold text-gray-700 flex items-center gap-2">
          <Archive className="w-4 h-4 text-brand-green" /> Export census data
        </h2>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/admin/census/export?format=csv&type=families"
            className="flex items-center gap-2 border border-brand-green text-brand-green px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-green/5 transition-colors"
          >
            <Download className="w-4 h-4" /> Families CSV
          </a>
          <a
            href="/api/admin/census/export?format=csv&type=members"
            className="flex items-center gap-2 border border-brand-green text-brand-green px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-green/5 transition-colors"
          >
            <Download className="w-4 h-4" /> Members CSV
          </a>
          <a
            href="/api/admin/census/export?format=pdf"
            className="flex items-center gap-2 bg-brand-green text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-green-dark transition-colors"
          >
            <Download className="w-4 h-4" /> Full PDF Report
          </a>
        </div>
      </div>
    </div>
  );
}
