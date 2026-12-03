"use client";

import { useState } from "react";
import { Pencil, X, Check, Loader2, ClipboardList } from "lucide-react";
import {
  BLOOD_GROUP_VALUES,
  MARITAL_STATUS_VALUES,
  MARITAL_STATUS_LABELS,
  JOB_SECTOR_VALUES,
  JOB_SECTOR_LABELS,
  RELATIONSHIP_VALUES,
  RELATIONSHIP_LABELS,
} from "@/lib/census";

interface MemberCensus {
  father_name: string | null;
  blood_group: string | null;
  physical_condition: string | null;
  marital_status: string | null;
  job_place: string | null;
  job_sector: string | null;
  religious_education: string | null;
  secular_education: string | null;
  relationship_to_head: string | null;
  is_orphan: boolean;
  census_year: number | null;
  status: string | null;
  verified_at: string | null;
}

const inputClass =
  "mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-green bg-white";

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-xs text-gray-400 uppercase tracking-wide">{label}</p>
      <p className="text-sm text-gray-800 break-words">{value || "—"}</p>
    </div>
  );
}

function emptyForm(): Record<string, string | boolean> {
  return {
    father_name: "",
    blood_group: "",
    physical_condition: "",
    marital_status: "",
    job_place: "",
    job_sector: "",
    religious_education: "",
    secular_education: "",
    relationship_to_head: "",
    is_orphan: false,
  };
}

export default function AdminMemberCensusForm({
  memberId,
  census,
}: {
  memberId: string;
  census: MemberCensus | null;
}) {
  const [current, setCurrent] = useState<MemberCensus | null>(census);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<Record<string, string | boolean>>(
    current
      ? {
          father_name: current.father_name ?? "",
          blood_group: current.blood_group ?? "",
          physical_condition: current.physical_condition ?? "",
          marital_status: current.marital_status ?? "",
          job_place: current.job_place ?? "",
          job_sector: current.job_sector ?? "",
          religious_education: current.religious_education ?? "",
          secular_education: current.secular_education ?? "",
          relationship_to_head: current.relationship_to_head ?? "",
          is_orphan: current.is_orphan,
        }
      : emptyForm()
  );

  const set =
    (key: string) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((p) => ({ ...p, [key]: e.target.value }));

  async function handleSave() {
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/admin/members/${memberId}/census`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Save failed");
      setSaving(false);
      return;
    }
    setCurrent({
      father_name: (form.father_name as string) || null,
      blood_group: (form.blood_group as string) || null,
      physical_condition: (form.physical_condition as string) || null,
      marital_status: (form.marital_status as string) || null,
      job_place: (form.job_place as string) || null,
      job_sector: (form.job_sector as string) || null,
      religious_education: (form.religious_education as string) || null,
      secular_education: (form.secular_education as string) || null,
      relationship_to_head: (form.relationship_to_head as string) || null,
      is_orphan: Boolean(form.is_orphan),
      census_year: current?.census_year ?? new Date().getFullYear(),
      status: "verified",
      verified_at: new Date().toISOString(),
    });
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      setOpen(false);
    }, 800);
    setSaving(false);
  }

  return (
    <div className="bg-white rounded-xl shadow-sm p-6 space-y-4">
      <div className="flex items-center justify-between gap-2 border-b pb-2">
        <h2 className="font-semibold text-gray-700 flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-brand-green" /> Census — Personal
          {current?.census_year && (
            <span className="text-xs font-normal text-gray-400">({current.census_year})</span>
          )}
        </h2>
        {!open && (
          <button
            onClick={() => setOpen(true)}
            className="flex items-center gap-1.5 text-sm text-brand-green hover:text-green-800 font-medium"
          >
            <Pencil className="w-4 h-4" /> {current ? "Edit" : "Add details"}
          </button>
        )}
        {open && (
          <button
            onClick={() => setOpen(false)}
            className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 font-medium"
          >
            <X className="w-4 h-4" /> Cancel
          </button>
        )}
      </div>

      {!open ? (
        current ? (
          <dl className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <Row label="Father's name" value={current.father_name} />
            <Row
              label="Relationship to head"
              value={
                current.relationship_to_head
                  ? RELATIONSHIP_LABELS[current.relationship_to_head as keyof typeof RELATIONSHIP_LABELS]?.en ??
                    current.relationship_to_head
                  : null
              }
            />
            <Row label="Blood group" value={current.blood_group} />
            <Row
              label="Marital status"
              value={
                current.marital_status
                  ? MARITAL_STATUS_LABELS[current.marital_status as keyof typeof MARITAL_STATUS_LABELS]?.en ??
                    current.marital_status
                  : null
              }
            />
            <Row
              label="Job sector"
              value={
                current.job_sector
                  ? JOB_SECTOR_LABELS[current.job_sector as keyof typeof JOB_SECTOR_LABELS]?.en ??
                    current.job_sector
                  : null
              }
            />
            <Row label="Job place" value={current.job_place} />
            <Row label="Religious education" value={current.religious_education} />
            <Row label="Secular education" value={current.secular_education} />
            <Row label="Orphan" value={current.is_orphan ? "Yes" : "No"} />
            <div className="col-span-2 md:col-span-1">
              <Row label="Physical condition" value={current.physical_condition} />
            </div>
          </dl>
        ) : (
          <p className="text-sm text-gray-400">No census details recorded for this member yet.</p>
        )
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Father&apos;s name</label>
              <input value={form.father_name as string} onChange={set("father_name")} className={inputClass} />
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Relationship to head</label>
              <select value={form.relationship_to_head as string} onChange={set("relationship_to_head")} className={inputClass}>
                <option value="">Select…</option>
                {RELATIONSHIP_VALUES.map((r) => (
                  <option key={r} value={r}>{RELATIONSHIP_LABELS[r].en}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Blood group</label>
              <select value={form.blood_group as string} onChange={set("blood_group")} className={inputClass}>
                <option value="">Select…</option>
                {BLOOD_GROUP_VALUES.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Marital status</label>
              <select value={form.marital_status as string} onChange={set("marital_status")} className={inputClass}>
                <option value="">Select…</option>
                {MARITAL_STATUS_VALUES.map((m) => (
                  <option key={m} value={m}>{MARITAL_STATUS_LABELS[m].en}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Job sector</label>
              <select value={form.job_sector as string} onChange={set("job_sector")} className={inputClass}>
                <option value="">Select…</option>
                {JOB_SECTOR_VALUES.map((j) => (
                  <option key={j} value={j}>{JOB_SECTOR_LABELS[j].en}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Job place</label>
              <input value={form.job_place as string} onChange={set("job_place")} className={inputClass} />
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Religious education</label>
              <input value={form.religious_education as string} onChange={set("religious_education")} className={inputClass} />
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Secular education</label>
              <input value={form.secular_education as string} onChange={set("secular_education")} className={inputClass} />
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-500 uppercase tracking-wide">Physical condition</label>
            <textarea
              value={form.physical_condition as string}
              onChange={set("physical_condition")}
              rows={2}
              className={`${inputClass} resize-none`}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={Boolean(form.is_orphan)}
              onChange={(e) => setForm((p) => ({ ...p, is_orphan: e.target.checked }))}
              className="rounded"
            />
            Orphan
          </label>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            onClick={handleSave}
            disabled={saving || saved}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-green text-white text-sm font-semibold hover:bg-green-800 transition-colors disabled:opacity-60"
          >
            {saved ? (
              <><Check className="w-4 h-4" /> Saved</>
            ) : saving ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Saving…</>
            ) : (
              "Save Census"
            )}
          </button>
        </div>
      )}
    </div>
  );
}
