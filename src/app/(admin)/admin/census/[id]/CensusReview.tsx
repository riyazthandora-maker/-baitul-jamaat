"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  RESIDENCE_TYPE_LABELS,
  RATION_CARD_LABELS,
  JOB_SECTOR_LABELS,
} from "@/lib/census";
import { Loader2, Check, X, Search, Users2, Info } from "lucide-react";

interface Person {
  full_name: string;
  father_name?: string;
  gender?: string | null;
  blood_group?: string | null;
  relationship?: string;
  dob?: string;
  physical_condition?: string;
  marital_status?: string | null;
  job?: string;
  job_place?: string;
  job_sector?: string | null;
  religious_education?: string;
  secular_education?: string;
  is_orphan?: boolean;
}

interface Contact {
  sort_order: number;
  name: string;
  mobile: string;
}

interface Submission {
  id: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  reviewed_at?: string | null;
  review_notes?: string | null;
  zone_no?: string | null;
  house_name?: string | null;
  house_head_name: string;
  head_father_name?: string | null;
  area?: string | null;
  mobile_sms?: string | null;
  whatsapp?: string | null;
  residence_type?: string | null;
  ration_card?: string | null;
  ward_no?: string | null;
  building_no?: string | null;
  remark?: string | null;
  census_year?: number | null;
  persons: Person[];
  emergency_contacts: Contact[];
}

interface FamilySuggestion {
  id: string;
  name?: string;
  head_name?: string | null;
  member_count?: number;
  score: number;
  reason: string;
}

interface MemberSuggestion {
  id: string;
  full_name?: string;
  member_number?: string | null;
  phone?: string | null;
  score: number;
  reason: string;
}

interface Picked {
  id: string;
  name?: string;
  head_name?: string | null;
  member_count?: number;
  full_name?: string;
  member_number?: string | null;
  phone?: string | null;
}

interface Detail {
  submission: Submission;
  family_suggestions: FamilySuggestion[];
  person_suggestions: MemberSuggestion[][];
}

function label(map: Record<string, { en: string }>, value?: string | null): string {
  if (!value) return "—";
  return map[value]?.en ?? value;
}

function DetailRow({ label: l, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-gray-400">{l}</dt>
      <dd className="text-sm text-gray-800 break-words">{value || "—"}</dd>
    </div>
  );
}

function LookupSelect({
  type,
  placeholder,
  disabled,
  onPick,
  renderItem,
}: {
  type: "family" | "member";
  placeholder: string;
  disabled?: boolean;
  onPick: (item: Picked) => void;
  renderItem: (item: Picked) => React.ReactNode;
}) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Picked[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/admin/census/lookup?type=${type}&q=${encodeURIComponent(q)}`,
          { signal: controller.signal }
        );
        const json = await res.json();
        setItems(json.items ?? []);
      } catch {
        /* aborted or failed — ignore */
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, open, type]);

  return (
    <div className="relative">
      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={q}
          disabled={disabled}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-green/30 disabled:bg-gray-50"
        />
      </div>
      {open && !disabled && (
        <div className="absolute z-30 mt-1 w-full max-h-56 overflow-auto bg-white border border-gray-200 rounded-lg shadow-lg">
          {loading && (
            <div className="px-3 py-2 text-sm text-gray-400 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Searching…
            </div>
          )}
          {!loading && items.length === 0 && (
            <div className="px-3 py-2 text-sm text-gray-400">No matches</div>
          )}
          {!loading &&
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onPick(item);
                  setQ("");
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 text-sm hover:bg-brand-green/5 border-b border-gray-50 last:border-0"
              >
                {renderItem(item)}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

function ScoreBadge({ score }: { score: number }) {
  const tone =
    score >= 90 ? "bg-green-50 text-green-700" : score >= 70 ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-600";
  return <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${tone}`}>{score}%</span>;
}

export default function CensusReview({ submissionId }: { submissionId: string }) {
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [acting, setActing] = useState(false);

  const [selectedFamily, setSelectedFamily] = useState<Picked | null>(null);
  const [applyFamily, setApplyFamily] = useState(true);
  const [personMap, setPersonMap] = useState<Record<number, Picked>>({});
  const [applyPersons, setApplyPersons] = useState(true);
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/admin/census/submissions/${submissionId}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Failed to load submission");
        if (cancelled) return;
        setDetail(json);

        if (json.submission?.status === "pending") {
          const topFamily = json.family_suggestions?.[0];
          if (topFamily && topFamily.score >= 90) {
            setSelectedFamily({
              id: topFamily.id,
              name: topFamily.name,
              head_name: topFamily.head_name,
              member_count: topFamily.member_count,
            });
          }
          const auto: Record<number, Picked> = {};
          (json.submission.persons as Person[]).forEach((_, i) => {
            const top = json.person_suggestions?.[i]?.[0];
            if (top && top.score >= 85) {
              auto[i] = {
                id: top.id,
                full_name: top.full_name,
                member_number: top.member_number,
                phone: top.phone,
              };
            }
          });
          setPersonMap(auto);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load submission");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [submissionId]);

  if (loading) {
    return (
      <div className="bg-white rounded-xl shadow-sm p-10 border border-gray-100 flex items-center justify-center gap-2 text-gray-500">
        <Loader2 className="w-5 h-5 animate-spin" /> Loading submission…
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">
        {error ?? "Submission not found"}
      </div>
    );
  }

  const { submission, family_suggestions, person_suggestions } = detail;
  const readOnly = submission.status !== "pending";
  const mappedCount = Object.keys(personMap).length;
  const canApprove =
    !readOnly &&
    ((applyFamily && Boolean(selectedFamily)) || (applyPersons && mappedCount > 0));

  async function handleApprove() {
    setActing(true);
    setMessage(null);
    try {
      const mappings = Object.entries(personMap).map(([idx, m]) => ({
        index: Number(idx),
        member_id: m.id,
      }));
      const res = await fetch(`/api/admin/census/submissions/${submissionId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          family_id: applyFamily && selectedFamily ? selectedFamily.id : null,
          apply_family: applyFamily && Boolean(selectedFamily),
          apply_persons: applyPersons,
          person_mappings: applyPersons ? mappings : [],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Approval failed");
      router.push("/admin/census?status=approved");
      router.refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Approval failed");
      setActing(false);
    }
  }

  async function handleReject() {
    setActing(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/census/submissions/${submissionId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: rejectReason || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Rejection failed");
      router.push("/admin/census?status=rejected");
      router.refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Rejection failed");
      setActing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Status banner for resolved submissions */}
      {readOnly && (
        <div
          className={`rounded-xl p-4 text-sm border ${
            submission.status === "approved"
              ? "bg-green-50 border-green-200 text-green-700"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          This submission was <strong className="capitalize">{submission.status}</strong>
          {submission.reviewed_at &&
            ` on ${new Date(submission.reviewed_at).toLocaleDateString("en-IN")}`}
          {submission.review_notes && ` — “${submission.review_notes}”`}.
        </div>
      )}

      {message && (
        <div className="rounded-xl p-4 text-sm bg-red-50 border border-red-200 text-red-700">
          {message}
        </div>
      )}

      {/* Household section */}
      <section className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
        <div className="flex items-center gap-2 mb-4">
          <Users2 className="w-5 h-5 text-brand-green" />
          <h2 className="font-semibold text-gray-800">Household details</h2>
        </div>
        <dl className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <DetailRow label="House head" value={submission.house_head_name} />
          <DetailRow label="Head's father" value={submission.head_father_name} />
          <DetailRow label="House name" value={submission.house_name} />
          <DetailRow label="Zone no" value={submission.zone_no} />
          <DetailRow label="Ward no" value={submission.ward_no} />
          <DetailRow label="Building no" value={submission.building_no} />
          <DetailRow label="Area" value={submission.area} />
          <DetailRow label="Residence type" value={label(RESIDENCE_TYPE_LABELS, submission.residence_type)} />
          <DetailRow label="Ration card" value={label(RATION_CARD_LABELS, submission.ration_card)} />
          <DetailRow label="Mobile (SMS)" value={submission.mobile_sms} />
          <DetailRow label="WhatsApp" value={submission.whatsapp} />
          <DetailRow label="Census year" value={submission.census_year ? String(submission.census_year) : null} />
        </dl>
        {submission.remark && (
          <div className="mt-4 pt-3 border-t border-gray-100">
            <DetailRow label="Remark" value={submission.remark} />
          </div>
        )}
      </section>

      {/* Family mapping */}
      <section className="bg-white rounded-xl shadow-sm p-5 border border-gray-100 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-gray-800">Link household → Family</h2>
          {!readOnly && (
            <label className="flex items-center gap-2 text-sm text-gray-600">
              <input
                type="checkbox"
                checked={applyFamily}
                onChange={(e) => setApplyFamily(e.target.checked)}
                className="rounded"
              />
              Apply family section
            </label>
          )}
        </div>

        {selectedFamily ? (
          <div className="flex items-center justify-between bg-brand-green/5 border border-brand-green/20 rounded-lg px-4 py-3">
            <div>
              <p className="font-medium text-gray-800">{selectedFamily.name}</p>
              <p className="text-xs text-gray-500">
                Head: {selectedFamily.head_name ?? "—"} · {selectedFamily.member_count ?? 0} member(s)
              </p>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={() => setSelectedFamily(null)}
                className="text-gray-400 hover:text-red-500"
                aria-label="Clear family"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        ) : (
          <p className="text-sm text-gray-500">No family mapped yet.</p>
        )}

        {!readOnly && (
          <>
            {family_suggestions.length > 0 && (
              <div>
                <p className="text-xs uppercase tracking-wide text-gray-400 mb-2">Suggestions</p>
                <div className="flex flex-wrap gap-2">
                  {family_suggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        setSelectedFamily({
                          id: s.id,
                          name: s.name,
                          head_name: s.head_name,
                          member_count: s.member_count,
                        })
                      }
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${
                        selectedFamily?.id === s.id
                          ? "border-brand-green bg-brand-green/10"
                          : "border-gray-200 hover:border-brand-green/40 hover:bg-gray-50"
                      }`}
                    >
                      <span className="font-medium text-gray-800">{s.name}</span>
                      <ScoreBadge score={s.score} />
                      {s.reason && <span className="text-xs text-gray-400">{s.reason}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <LookupSelect
              type="family"
              placeholder="Search families by name…"
              onPick={(item) => setSelectedFamily(item)}
              renderItem={(item) => (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-gray-800">{item.name}</span>
                  <span className="text-xs text-gray-400">
                    {item.head_name ?? "—"} · {item.member_count ?? 0}
                  </span>
                </div>
              )}
            />
          </>
        )}
      </section>

      {/* Person mapping */}
      <section className="bg-white rounded-xl shadow-sm p-5 border border-gray-100 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-gray-800">Link people → Members</h2>
          {!readOnly && (
            <label className="flex items-center gap-2 text-sm text-gray-600">
              <input
                type="checkbox"
                checked={applyPersons}
                onChange={(e) => setApplyPersons(e.target.checked)}
                className="rounded"
              />
              Apply personal sections
            </label>
          )}
        </div>

        <div className="space-y-3">
          {submission.persons.map((person, i) => {
            const mapped = personMap[i];
            const suggestions = person_suggestions[i] ?? [];
            return (
              <div key={i} className="border border-gray-100 rounded-lg p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-gray-800">
                      {person.full_name}
                      {person.relationship && (
                        <span className="text-xs text-gray-400 ml-2">({person.relationship})</span>
                      )}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {[
                        person.gender,
                        person.dob,
                        person.blood_group,
                        person.marital_status,
                        person.job,
                        person.job_sector ? label(JOB_SECTOR_LABELS, person.job_sector) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "No personal details"}
                    </p>
                  </div>
                  {person.is_orphan && (
                    <span className="text-xs bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">
                      Orphan
                    </span>
                  )}
                </div>

                <div className="mt-3 grid gap-2 md:grid-cols-2">
                  <div>
                    {mapped ? (
                      <div className="flex items-center justify-between bg-brand-green/5 border border-brand-green/20 rounded-lg px-3 py-2">
                        <div>
                          <p className="text-sm font-medium text-gray-800">{mapped.full_name}</p>
                          <p className="text-xs text-gray-500">
                            {mapped.member_number ?? "—"}
                            {mapped.phone ? ` · ${mapped.phone}` : ""}
                          </p>
                        </div>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() =>
                              setPersonMap((prev) => {
                                const next = { ...prev };
                                delete next[i];
                                return next;
                              })
                            }
                            className="text-gray-400 hover:text-red-500"
                            aria-label="Unlink member"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm text-gray-400 py-2">
                        Not linked — personal details will be skipped.
                      </p>
                    )}
                  </div>

                  {!readOnly && (
                    <div className="space-y-2">
                      {suggestions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {suggestions.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() =>
                                setPersonMap((prev) => ({
                                  ...prev,
                                  [i]: {
                                    id: s.id,
                                    full_name: s.full_name,
                                    member_number: s.member_number,
                                    phone: s.phone,
                                  },
                                }))
                              }
                              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                                mapped?.id === s.id
                                  ? "border-brand-green bg-brand-green/10"
                                  : "border-gray-200 hover:border-brand-green/40 hover:bg-gray-50"
                              }`}
                            >
                              <span className="font-medium text-gray-800">{s.full_name}</span>
                              <ScoreBadge score={s.score} />
                            </button>
                          ))}
                        </div>
                      )}
                      <LookupSelect
                        type="member"
                        placeholder="Search members by name or phone…"
                        onPick={(item) => setPersonMap((prev) => ({ ...prev, [i]: item }))}
                        renderItem={(item) => (
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-gray-800">{item.full_name}</span>
                            <span className="text-xs text-gray-400">
                              {item.member_number ?? "—"}
                              {item.phone ? ` · ${item.phone}` : ""}
                            </span>
                          </div>
                        )}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Emergency contacts */}
      <section className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
        <h2 className="font-semibold text-gray-800 mb-3">Emergency contacts</h2>
        {submission.emergency_contacts.length > 0 ? (
          <ul className="space-y-2">
            {submission.emergency_contacts.map((c) => (
              <li key={c.sort_order} className="flex items-center justify-between text-sm">
                <span className="text-gray-800">{c.name}</span>
                <span className="text-gray-500">{c.mobile}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-400">None provided.</p>
        )}
      </section>

      {/* Actions */}
      {!readOnly && (
        <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100 space-y-4">
          <div className="flex items-start gap-2 text-sm text-gray-500">
            <Info className="w-4 h-4 text-brand-green flex-shrink-0 mt-0.5" />
            <p>
              Existing data is never erased — only empty fields are filled. Approving updates the
              selected family and mapped members.
            </p>
          </div>

          {showReject ? (
            <div className="space-y-2">
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejection (optional)"
                rows={2}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-green/30"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleReject}
                  disabled={acting}
                  className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-60"
                >
                  {acting ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                  Confirm reject
                </button>
                <button
                  type="button"
                  onClick={() => setShowReject(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium border border-gray-200 text-gray-600 hover:bg-gray-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleApprove}
                disabled={!canApprove || acting}
                className="flex items-center gap-2 bg-brand-green text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-brand-green-dark disabled:opacity-50"
              >
                {acting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Approve &amp; apply
              </button>
              <button
                type="button"
                onClick={() => setShowReject(true)}
                disabled={acting}
                className="flex items-center gap-2 border border-red-300 text-red-600 px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-red-50 disabled:opacity-60"
              >
                <X className="w-4 h-4" />
                Reject
              </button>
              {!canApprove && (
                <span className="text-xs text-gray-400">
                  Map a family or at least one member to enable approval.
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
