import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import CensusReview from "./CensusReview";

export default async function CensusSubmissionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const masjidId = user?.app_metadata?.masjid_id;

  const { data: submission } = await supabase
    .from("census_submissions")
    .select("id, status, house_head_name")
    .eq("id", id)
    .eq("masjid_id", masjidId)
    .maybeSingle();

  if (!submission) notFound();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/admin/census" className="text-gray-400 hover:text-gray-600">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-2xl font-bold text-brand-green">{submission.house_head_name}</h1>
      </div>
      <CensusReview submissionId={id} />
    </div>
  );
}
