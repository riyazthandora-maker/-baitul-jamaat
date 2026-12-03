import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { ClipboardList, ChevronRight, ExternalLink, BarChart3 } from "lucide-react";

const TABS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
] as const;

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  approved: "bg-green-50 text-green-700 border-green-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
};

export default async function CensusQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status: statusParam } = await searchParams;
  const status = TABS.some((t) => t.value === statusParam) ? statusParam! : "pending";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const masjidId = user?.app_metadata?.masjid_id;

  const [{ data: masjid }, { data: submissions }] = await Promise.all([
    supabase.from("masjids").select("masjid_code, name").eq("id", masjidId).maybeSingle(),
    supabase
      .from("census_submissions")
      .select(
        "id, created_at, status, house_head_name, house_name, area, mobile_sms, whatsapp, persons"
      )
      .eq("masjid_id", masjidId)
      .eq("status", status)
      .order("created_at", { ascending: false }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-brand-green">Census Review</h1>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/census/overview"
            className="flex items-center gap-2 border border-gray-300 text-gray-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
          >
            <BarChart3 className="w-4 h-4" />
            Overview
          </Link>
          {masjid?.masjid_code && (
            <a
              href={`/census/${masjid.masjid_code}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 border border-brand-green text-brand-green px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-green/5 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              Public form
            </a>
          )}
        </div>
      </div>

      <div className="flex gap-1 border-b border-gray-200">
        {TABS.map((tab) => {
          const active = tab.value === status;
          return (
            <Link
              key={tab.value}
              href={`/admin/census?status=${tab.value}`}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                active
                  ? "border-brand-green text-brand-green"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {submissions && submissions.length > 0 ? (
        <div className="space-y-3">
          {submissions.map((s) => {
            const personCount = Array.isArray(s.persons) ? s.persons.length : 0;
            return (
              <Link
                key={s.id}
                href={`/admin/census/${s.id}`}
                className="flex items-center justify-between bg-white rounded-xl shadow-sm p-4 border border-gray-100 hover:shadow-md transition-shadow"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-brand-green/10 flex items-center justify-center flex-shrink-0">
                    <ClipboardList className="w-5 h-5 text-brand-green" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-800 truncate">{s.house_head_name}</p>
                    <p className="text-sm text-gray-400 truncate">
                      {[s.house_name, s.area].filter(Boolean).join(" · ") || "No house/area"}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {personCount} member(s)
                      {(s.mobile_sms || s.whatsapp) && ` · ${s.mobile_sms || s.whatsapp}`}
                      {` · ${new Date(s.created_at).toLocaleDateString("en-IN")}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0">
                  <span
                    className={`text-xs font-medium px-2 py-1 rounded-full border capitalize ${
                      STATUS_STYLES[s.status] ?? ""
                    }`}
                  >
                    {s.status}
                  </span>
                  <ChevronRight className="w-5 h-5 text-gray-300" />
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm p-10 text-center border border-gray-100">
          <ClipboardList className="w-12 h-12 text-gray-200 mx-auto mb-4" />
          <p className="text-gray-500">
            {status === "pending"
              ? "No pending census submissions. Share the public form to collect responses."
              : `No ${status} submissions.`}
          </p>
        </div>
      )}
    </div>
  );
}
