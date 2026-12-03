"use client";

import { useState } from "react";
import { Pencil, X, Check, Loader2, Home, Phone } from "lucide-react";
import {
  RESIDENCE_TYPE_VALUES,
  RESIDENCE_TYPE_LABELS,
  RATION_CARD_VALUES,
  RATION_CARD_LABELS,
} from "@/lib/census";

interface FamilyCensus {
  zone_no: string | null;
  house_name: string | null;
  house_head_name: string | null;
  head_father_name: string | null;
  area: string | null;
  mobile_sms: string | null;
  whatsapp: string | null;
  residence_type: string | null;
  ration_card: string | null;
  ward_no: string | null;
  building_no: string | null;
  remark: string | null;
  census_year: number | null;
  status: string | null;
}

interface Contact {
  sort_order: number;
  name: string;
  mobile: string;
}

interface ContactForm {
  name: string;
  mobile: string;
}

interface FamilyForm {
  zone_no: string;
  house_name: string;
  house_head_name: string;
  head_father_name: string;
  area: string;
  mobile_sms: string;
  whatsapp: string;
  residence_type: string;
  ration_card: string;
  ward_no: string;
  building_no: string;
  remark: string;
  contacts: ContactForm[];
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

export default function FamilyCensusSection({
  familyId,
  census,
  contacts: initialContacts,
}: {
  familyId: string;
  census: FamilyCensus | null;
  contacts: Contact[];
}) {
  const [current, setCurrent] = useState<FamilyCensus | null>(census);
  const [currentContacts, setCurrentContacts] = useState<Contact[]>(initialContacts);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildForm = (): FamilyForm => ({
    zone_no: current?.zone_no ?? "",
    house_name: current?.house_name ?? "",
    house_head_name: current?.house_head_name ?? "",
    head_father_name: current?.head_father_name ?? "",
    area: current?.area ?? "",
    mobile_sms: current?.mobile_sms ?? "",
    whatsapp: current?.whatsapp ?? "",
    residence_type: current?.residence_type ?? "",
    ration_card: current?.ration_card ?? "",
    ward_no: current?.ward_no ?? "",
    building_no: current?.building_no ?? "",
    remark: current?.remark ?? "",
    contacts: [1, 2, 3].map((sort) => {
      const c = currentContacts.find((x) => x.sort_order === sort);
      return { name: c?.name ?? "", mobile: c?.mobile ?? "" };
    }),
  });

  const [form, setForm] = useState<FamilyForm>(buildForm());

  const set =
    (key: Exclude<keyof FamilyForm, "contacts">) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((p) => ({ ...p, [key]: e.target.value }));

  const setContact = (index: number, key: "name" | "mobile", value: string) =>
    setForm((p) => ({
      ...p,
      contacts: p.contacts.map((c, i) => (i === index ? { ...c, [key]: value } : c)),
    }));

  async function handleSave() {
    setSaving(true);
    setError(null);
    const payload = {
      zone_no: form.zone_no,
      house_name: form.house_name,
      house_head_name: form.house_head_name,
      head_father_name: form.head_father_name,
      area: form.area,
      mobile_sms: form.mobile_sms,
      whatsapp: form.whatsapp,
      residence_type: form.residence_type,
      ration_card: form.ration_card,
      ward_no: form.ward_no,
      building_no: form.building_no,
      remark: form.remark,
      emergency_contacts: form.contacts
        .map((c, i) => ({ sort_order: i + 1, name: c.name, mobile: c.mobile }))
        .filter((c) => c.name && c.mobile),
    };
    const res = await fetch(`/api/admin/families/${familyId}/census`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Save failed");
      setSaving(false);
      return;
    }
    setCurrent({
      zone_no: form.zone_no || null,
      house_name: form.house_name || null,
      house_head_name: form.house_head_name || null,
      head_father_name: form.head_father_name || null,
      area: form.area || null,
      mobile_sms: form.mobile_sms || null,
      whatsapp: form.whatsapp || null,
      residence_type: form.residence_type || null,
      ration_card: form.ration_card || null,
      ward_no: form.ward_no || null,
      building_no: form.building_no || null,
      remark: form.remark || null,
      census_year: current?.census_year ?? new Date().getFullYear(),
      status: "verified",
    });
    setCurrentContacts(
      payload.emergency_contacts.map((c) => ({ sort_order: c.sort_order, name: c.name, mobile: c.mobile }))
    );
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      setOpen(false);
    }, 800);
    setSaving(false);
  }

  return (
    <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100 space-y-4">
      <div className="flex items-center justify-between gap-2 border-b pb-2">
        <h2 className="font-semibold text-gray-700 flex items-center gap-2">
          <Home className="w-4 h-4 text-brand-green" /> Census — Family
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
          <>
            <dl className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <Row label="House head" value={current.house_head_name} />
              <Row label="Head's father" value={current.head_father_name} />
              <Row label="House name" value={current.house_name} />
              <Row label="Zone no" value={current.zone_no} />
              <Row label="Ward no" value={current.ward_no} />
              <Row label="Building no" value={current.building_no} />
              <Row label="Area" value={current.area} />
              <Row
                label="Residence type"
                value={
                  current.residence_type
                    ? RESIDENCE_TYPE_LABELS[current.residence_type as keyof typeof RESIDENCE_TYPE_LABELS]?.en ??
                      current.residence_type
                    : null
                }
              />
              <Row
                label="Ration card"
                value={
                  current.ration_card
                    ? RATION_CARD_LABELS[current.ration_card as keyof typeof RATION_CARD_LABELS]?.en ??
                      current.ration_card
                    : null
                }
              />
              <Row label="Mobile (SMS)" value={current.mobile_sms} />
              <Row label="WhatsApp" value={current.whatsapp} />
            </dl>
            {current.remark && (
              <div className="pt-2 border-t border-gray-100">
                <Row label="Remark" value={current.remark} />
              </div>
            )}
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide mb-1 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5" /> Emergency contacts
              </p>
              {currentContacts.length > 0 ? (
                <ul className="space-y-1">
                  {currentContacts.map((c) => (
                    <li key={c.sort_order} className="flex items-center justify-between text-sm">
                      <span className="text-gray-800">{c.name}</span>
                      <span className="text-gray-500">{c.mobile}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-400">None provided.</p>
              )}
            </div>
          </>
        ) : (
          <p className="text-sm text-gray-400">No family census recorded yet.</p>
        )
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">House head</label>
              <input value={form.house_head_name} onChange={set("house_head_name")} className={inputClass} />
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Head&apos;s father</label>
              <input value={form.head_father_name} onChange={set("head_father_name")} className={inputClass} />
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">House name</label>
              <input value={form.house_name} onChange={set("house_name")} className={inputClass} />
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Area</label>
              <input value={form.area} onChange={set("area")} className={inputClass} />
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Zone no</label>
              <input value={form.zone_no} onChange={set("zone_no")} className={inputClass} />
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Ward no</label>
              <input value={form.ward_no} onChange={set("ward_no")} className={inputClass} />
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Building no</label>
              <input value={form.building_no} onChange={set("building_no")} className={inputClass} />
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Residence type</label>
              <select value={form.residence_type} onChange={set("residence_type")} className={inputClass}>
                <option value="">Select…</option>
                {RESIDENCE_TYPE_VALUES.map((r) => (
                  <option key={r} value={r}>{RESIDENCE_TYPE_LABELS[r].en}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Ration card</label>
              <select value={form.ration_card} onChange={set("ration_card")} className={inputClass}>
                <option value="">Select…</option>
                {RATION_CARD_VALUES.map((r) => (
                  <option key={r} value={r}>{RATION_CARD_LABELS[r].en}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">Mobile (SMS)</label>
              <input value={form.mobile_sms} onChange={set("mobile_sms")} className={inputClass} />
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide">WhatsApp</label>
              <input value={form.whatsapp} onChange={set("whatsapp")} className={inputClass} />
            </div>
          </div>

          <div>
            <label className="text-xs text-gray-500 uppercase tracking-wide">Remark</label>
            <textarea value={form.remark} onChange={set("remark")} rows={2} className={`${inputClass} resize-none`} />
          </div>

          <div className="space-y-2">
            <p className="text-xs text-gray-500 uppercase tracking-wide">Emergency contacts</p>
            {form.contacts.map((c, i) => (
              <div key={i} className="grid grid-cols-2 gap-2">
                <input
                  value={c.name}
                  onChange={(e) => setContact(i, "name", e.target.value)}
                  placeholder={`Contact ${i + 1} name`}
                  className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-green"
                />
                <input
                  value={c.mobile}
                  onChange={(e) => setContact(i, "mobile", e.target.value)}
                  placeholder="Mobile"
                  className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-green"
                />
              </div>
            ))}
          </div>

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
