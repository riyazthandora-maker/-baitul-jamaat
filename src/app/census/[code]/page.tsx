"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  Home,
  Users,
  Phone,
  Plus,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Info,
} from "lucide-react";
import {
  RESIDENCE_TYPE_VALUES,
  RESIDENCE_TYPE_LABELS,
  RATION_CARD_VALUES,
  RATION_CARD_LABELS,
  GENDER_VALUES,
  GENDER_LABELS,
  BLOOD_GROUP_VALUES,
  MARITAL_STATUS_VALUES,
  MARITAL_STATUS_LABELS,
  JOB_SECTOR_VALUES,
  JOB_SECTOR_LABELS,
  RELATIONSHIP_VALUES,
  RELATIONSHIP_LABELS,
  type CensusOption,
} from "@/lib/census";

type HouseholdForm = {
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
};

type PersonForm = {
  full_name: string;
  father_name: string;
  gender: string;
  blood_group: string;
  relationship: string;
  dob: string;
  physical_condition: string;
  marital_status: string;
  job: string;
  job_place: string;
  job_sector: string;
  religious_education: string;
  secular_education: string;
  is_orphan: boolean;
};

type ContactForm = { name: string; mobile: string };

const emptyPerson = (): PersonForm => ({
  full_name: "",
  father_name: "",
  gender: "",
  blood_group: "",
  relationship: "",
  dob: "",
  physical_condition: "",
  marital_status: "",
  job: "",
  job_place: "",
  job_sector: "",
  religious_education: "",
  secular_education: "",
  is_orphan: false,
});

const emptyContact = (): ContactForm => ({ name: "", mobile: "" });

const inputCls =
  "w-full border border-gray-300 rounded-lg px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-brand-green bg-white";
const selectCls = inputCls;

function optLabel(o: CensusOption): string {
  return o.ml && o.ml !== o.en ? `${o.ml} (${o.en})` : o.en;
}

function Field({
  ml,
  en,
  required,
  children,
}: {
  ml: string;
  en: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-gray-700">
        {ml} {required && <span className="text-red-500">*</span>}
      </span>
      <span className="block text-xs text-gray-400 mb-1">{en}</span>
      {children}
    </label>
  );
}

function SectionCard({
  icon,
  titleMl,
  titleEn,
  children,
}: {
  icon: React.ReactNode;
  titleMl: string;
  titleEn: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-white rounded-xl shadow-sm p-5 space-y-4">
      <h2 className="font-semibold text-brand-green flex items-center gap-2 text-lg">
        {icon}
        <span>
          {titleMl} <span className="text-sm font-normal text-gray-400">/ {titleEn}</span>
        </span>
      </h2>
      {children}
    </section>
  );
}

export default function CensusPage() {
  const params = useParams();
  const code = String(params.code ?? "").toUpperCase();

  const [masjidName, setMasjidName] = useState("");
  const [active, setActive] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [household, setHousehold] = useState<HouseholdForm>({
    zone_no: "",
    house_name: "",
    house_head_name: "",
    head_father_name: "",
    area: "",
    mobile_sms: "",
    whatsapp: "",
    residence_type: "",
    ration_card: "",
    ward_no: "",
    building_no: "",
    remark: "",
  });
  const [persons, setPersons] = useState<PersonForm[]>([emptyPerson()]);
  const [contacts, setContacts] = useState<ContactForm[]>([
    emptyContact(),
    emptyContact(),
    emptyContact(),
  ]);
  const [trap, setTrap] = useState("");

  useEffect(() => {
    fetch(`/api/masjids/${code}/info`)
      .then((r) => r.json())
      .then((d) => {
        setMasjidName(d.name ?? code);
        setActive(d.active ?? true);
      })
      .catch(() => {
        setMasjidName(code);
        setActive(true);
      });
  }, [code]);

  function setH(k: keyof HouseholdForm, v: string) {
    setHousehold((prev) => ({ ...prev, [k]: v }));
  }

  function setPerson(i: number, k: keyof PersonForm, v: string | boolean) {
    setPersons((prev) =>
      prev.map((p, idx) => (idx === i ? ({ ...p, [k]: v } as PersonForm) : p))
    );
  }

  function setContact(i: number, k: keyof ContactForm, v: string) {
    setContacts((prev) => prev.map((c, idx) => (idx === i ? { ...c, [k]: v } : c)));
  }

  function addPerson() {
    setPersons((prev) => [...prev, emptyPerson()]);
  }

  function removePerson(i: number) {
    setPersons((prev) => (prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== i)));
  }

  function resetAll() {
    setHousehold({
      zone_no: "",
      house_name: "",
      house_head_name: "",
      head_father_name: "",
      area: "",
      mobile_sms: "",
      whatsapp: "",
      residence_type: "",
      ration_card: "",
      ward_no: "",
      building_no: "",
      remark: "",
    });
    setPersons([emptyPerson()]);
    setContacts([emptyContact(), emptyContact(), emptyContact()]);
    setTrap("");
    setError(null);
    setSubmitting(false);
    setSubmitted(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const payload = {
      ...household,
      persons: persons.map((p) => ({ ...p, dob: p.dob || "" })),
      emergency_contacts: contacts.filter((c) => c.name.trim() && c.mobile.trim()),
      _trap: trap,
    };

    try {
      const res = await fetch(`/api/public/census/${code}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Submission failed. Please try again.");
        setSubmitting(false);
        return;
      }
      setSubmitted(true);
    } catch {
      setError("An unexpected error occurred. Please try again.");
      setSubmitting(false);
    }
  }

  if (active === false) {
    return (
      <div className="min-h-screen brand-gradient flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-8 text-center space-y-3">
          <AlertCircle className="w-14 h-14 text-amber-500 mx-auto" />
          <h1 className="text-xl font-bold text-gray-800">Masjid Inactive</h1>
          <p className="text-gray-600 text-sm leading-relaxed">
            ഈ മഹല്ല് നിലവിൽ നിർജ്ജീവമാണ്. ദയവായി അഡ്മിനിസ്ട്രേറ്ററെ ബന്ധപ്പെടുക.
            <br />
            This masjid is currently inactive. Please contact the administrator.
          </p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen brand-gradient flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-8 text-center space-y-4">
          <CheckCircle2 className="w-16 h-16 text-brand-green mx-auto" />
          <h1 className="text-2xl font-bold text-brand-green">
            സെൻസസ് സമർപ്പിച്ചു!
          </h1>
          <p className="text-gray-600 leading-relaxed">
            നിങ്ങളുടെ കുടുംബ സെൻസസ് <strong>{masjidName || code}</strong>-ലേക്ക്
            സമർപ്പിച്ചു. മഹല്ല് അഡ്മിൻ പരിശോധിച്ച് അംഗീകരിക്കും.
            <br />
            <span className="text-sm text-gray-400">
              Your household census has been submitted and awaits admin review.
            </span>
          </p>
          <button
            type="button"
            onClick={resetAll}
            className="w-full border-2 border-brand-green text-brand-green py-3 rounded-xl font-semibold hover:bg-brand-green/5 transition-colors"
          >
            മറ്റൊരു വീട് സമർപ്പിക്കുക / Submit another household
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="brand-gradient text-white py-6 px-4 text-center">
        <p className="text-sm opacity-80 mb-1">Census / സെൻസസ്</p>
        <h1 className="text-2xl font-bold">{masjidName || code}</h1>
      </div>

      <form onSubmit={handleSubmit} className="max-w-2xl mx-auto p-4 space-y-5 pb-12">
        <div className="flex items-start gap-2.5 bg-brand-green/5 border border-brand-green/20 rounded-lg px-3 py-3 text-sm text-gray-600">
          <Info className="w-4 h-4 text-brand-green flex-shrink-0 mt-0.5" />
          <p>
            ഓരോ വീടിനും ഒരു ഫോം പൂരിപ്പിക്കുക.
            <br />
            Please fill one form per household. The masjid admin will review your
            submission.
          </p>
        </div>

        {/* Household */}
        <SectionCard icon={<Home className="w-5 h-5" />} titleMl="കുടുംബ വിവരങ്ങൾ" titleEn="Household">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field ml="ഗൃഹ നാഥൻ / നാഥ" en="Head of household" required>
              <input
                className={inputCls}
                value={household.house_head_name}
                onChange={(e) => setH("house_head_name", e.target.value)}
                required
              />
            </Field>
            <Field ml="സോൺ നമ്പർ" en="Zone number">
              <input className={inputCls} value={household.zone_no} onChange={(e) => setH("zone_no", e.target.value)} />
            </Field>
            <Field ml="വീട്ടു പേര്" en="House name">
              <input className={inputCls} value={household.house_name} onChange={(e) => setH("house_name", e.target.value)} />
            </Field>
            <Field ml="പിതാവിന്റെ പേര്" en="Father's name (of head)">
              <input className={inputCls} value={household.head_father_name} onChange={(e) => setH("head_father_name", e.target.value)} />
            </Field>
            <Field ml="ഏരിയ / സ്ഥലം" en="Area / place">
              <input className={inputCls} value={household.area} onChange={(e) => setH("area", e.target.value)} />
            </Field>
            <Field ml="പഞ്ചായത്ത് വാർഡ്" en="Panchayat ward no.">
              <input className={inputCls} value={household.ward_no} onChange={(e) => setH("ward_no", e.target.value)} />
            </Field>
            <Field ml="മൊബൈൽ (SMS)" en="Mobile (SMS)">
              <input
                type="tel"
                inputMode="tel"
                className={inputCls}
                value={household.mobile_sms}
                onChange={(e) => setH("mobile_sms", e.target.value)}
                placeholder="9876543210"
              />
            </Field>
            <Field ml="വാട്സ്ആപ്പ്" en="WhatsApp">
              <input
                type="tel"
                inputMode="tel"
                className={inputCls}
                value={household.whatsapp}
                onChange={(e) => setH("whatsapp", e.target.value)}
                placeholder="9876543210"
              />
            </Field>
            <Field ml="കെട്ടിട നമ്പർ" en="Building number">
              <input className={inputCls} value={household.building_no} onChange={(e) => setH("building_no", e.target.value)} />
            </Field>
            <Field ml="താമസിക്കുന്ന സ്ഥലം" en="Residence type">
              <select className={selectCls} value={household.residence_type} onChange={(e) => setH("residence_type", e.target.value)}>
                <option value="">—</option>
                {RESIDENCE_TYPE_VALUES.map((v) => (
                  <option key={v} value={v}>{optLabel(RESIDENCE_TYPE_LABELS[v])}</option>
                ))}
              </select>
            </Field>
            <Field ml="റേഷൻ കാർഡ്" en="Ration card">
              <select className={selectCls} value={household.ration_card} onChange={(e) => setH("ration_card", e.target.value)}>
                <option value="">—</option>
                {RATION_CARD_VALUES.map((v) => (
                  <option key={v} value={v}>{optLabel(RATION_CARD_LABELS[v])}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field ml="കുറിപ്പ്" en="Remark">
            <textarea
              rows={2}
              className={`${inputCls} resize-none`}
              value={household.remark}
              onChange={(e) => setH("remark", e.target.value)}
            />
          </Field>
          <p className="text-xs text-gray-400">
            മൊബൈൽ അല്ലെങ്കിൽ വാട്സ്ആപ്പ് നമ്പർ നിർബന്ധമാണ്. / A mobile or WhatsApp number is required.
          </p>
        </SectionCard>

        {/* Members */}
        <SectionCard icon={<Users className="w-5 h-5" />} titleMl="കുടുംബാംഗങ്ങൾ" titleEn="Household members">
          <div className="space-y-4">
            {persons.map((p, i) => (
              <div key={i} className="border border-gray-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-gray-700">
                    അംഗം {i + 1} <span className="text-sm text-gray-400">/ Member {i + 1}</span>
                  </p>
                  {persons.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePerson(i)}
                      className="flex items-center gap-1 text-sm text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" /> നീക്കുക
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field ml="പേര്" en="Name" required>
                    <input
                      className={inputCls}
                      value={p.full_name}
                      onChange={(e) => setPerson(i, "full_name", e.target.value)}
                      required
                    />
                  </Field>
                  <Field ml="പിതാവിന്റെ പേര്" en="Father's name">
                    <input className={inputCls} value={p.father_name} onChange={(e) => setPerson(i, "father_name", e.target.value)} />
                  </Field>
                  <Field ml="സ്ത്രീ / പുരുഷൻ" en="Gender">
                    <select className={selectCls} value={p.gender} onChange={(e) => setPerson(i, "gender", e.target.value)}>
                      <option value="">—</option>
                      {GENDER_VALUES.map((v) => (
                        <option key={v} value={v}>{optLabel(GENDER_LABELS[v])}</option>
                      ))}
                    </select>
                  </Field>
                  <Field ml="കുടുംബ നാഥനുമായുള്ള ബന്ധം" en="Relationship to head">
                    <select className={selectCls} value={p.relationship} onChange={(e) => setPerson(i, "relationship", e.target.value)}>
                      <option value="">—</option>
                      {RELATIONSHIP_VALUES.map((v) => (
                        <option key={v} value={v}>{optLabel(RELATIONSHIP_LABELS[v])}</option>
                      ))}
                    </select>
                  </Field>
                  <Field ml="ജനന തീയതി" en="Date of birth">
                    <input
                      type="date"
                      className={inputCls}
                      value={p.dob}
                      onChange={(e) => setPerson(i, "dob", e.target.value)}
                    />
                  </Field>
                  <Field ml="ബ്ലഡ് ഗ്രൂപ്പ്" en="Blood group">
                    <select className={selectCls} value={p.blood_group} onChange={(e) => setPerson(i, "blood_group", e.target.value)}>
                      <option value="">—</option>
                      {BLOOD_GROUP_VALUES.map((v) => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                    </select>
                  </Field>
                  <Field ml="വൈവാഹിക അവസ്ഥ" en="Marital status">
                    <select className={selectCls} value={p.marital_status} onChange={(e) => setPerson(i, "marital_status", e.target.value)}>
                      <option value="">—</option>
                      {MARITAL_STATUS_VALUES.map((v) => (
                        <option key={v} value={v}>{optLabel(MARITAL_STATUS_LABELS[v])}</option>
                      ))}
                    </select>
                  </Field>
                  <Field ml="ജോലി" en="Job / occupation">
                    <input className={inputCls} value={p.job} onChange={(e) => setPerson(i, "job", e.target.value)} />
                  </Field>
                  <Field ml="ജോലി സ്ഥലം" en="Job place">
                    <input className={inputCls} value={p.job_place} onChange={(e) => setPerson(i, "job_place", e.target.value)} />
                  </Field>
                  <Field ml="ജോലി മേഖല" en="Job sector">
                    <select className={selectCls} value={p.job_sector} onChange={(e) => setPerson(i, "job_sector", e.target.value)}>
                      <option value="">—</option>
                      {JOB_SECTOR_VALUES.map((v) => (
                        <option key={v} value={v}>{optLabel(JOB_SECTOR_LABELS[v])}</option>
                      ))}
                    </select>
                  </Field>
                  <Field ml="മതപരം വിദ്യാഭ്യാസം" en="Religious education">
                    <input className={inputCls} value={p.religious_education} onChange={(e) => setPerson(i, "religious_education", e.target.value)} />
                  </Field>
                  <Field ml="ഭൗതിക വിദ്യാഭ്യാസം" en="Secular education">
                    <input className={inputCls} value={p.secular_education} onChange={(e) => setPerson(i, "secular_education", e.target.value)} />
                  </Field>
                </div>

                <Field ml="ശാരീരിക അവസ്ഥ" en="Physical condition (Cancer, Dialysis, Bedridden etc.)">
                  <input className={inputCls} value={p.physical_condition} onChange={(e) => setPerson(i, "physical_condition", e.target.value)} />
                </Field>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    className="w-5 h-5 rounded accent-brand-green"
                    checked={p.is_orphan}
                    onChange={(e) => setPerson(i, "is_orphan", e.target.checked)}
                  />
                  <span className="text-sm text-gray-700">യതീം <span className="text-gray-400">/ Orphan</span></span>
                </label>
              </div>
            ))}

            <button
              type="button"
              onClick={addPerson}
              className="w-full flex items-center justify-center gap-2 border-2 border-dashed border-brand-green/40 text-brand-green py-3 rounded-xl font-medium hover:bg-brand-green/5 transition-colors"
            >
              <Plus className="w-5 h-5" /> അംഗത്തെ ചേർക്കുക / Add member
            </button>
          </div>
        </SectionCard>

        {/* Emergency contacts */}
        <SectionCard icon={<Phone className="w-5 h-5" />} titleMl="അടിയന്തര ബന്ധപ്പെടൽ" titleEn="Emergency contacts">
          <div className="space-y-3">
            {contacts.map((c, i) => (
              <div key={i} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field ml={`ബന്ധുവിന്റെ പേര് ${i + 1}`} en={`Contact ${i + 1} name`}>
                  <input className={inputCls} value={c.name} onChange={(e) => setContact(i, "name", e.target.value)} />
                </Field>
                <Field ml="മൊബൈൽ നമ്പർ" en="Mobile number">
                  <input
                    type="tel"
                    inputMode="tel"
                    className={inputCls}
                    value={c.mobile}
                    onChange={(e) => setContact(i, "mobile", e.target.value)}
                  />
                </Field>
              </div>
            ))}
          </div>
        </SectionCard>

        {/* Honeypot — bots only */}
        <div className="hidden" aria-hidden="true">
          <input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
        </div>

        {error && (
          <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-3 text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full flex items-center justify-center gap-2 bg-brand-green text-white py-3.5 rounded-xl font-semibold text-base hover:bg-green-800 transition-colors disabled:opacity-60"
        >
          {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
          {submitting ? "സമർപ്പിക്കുന്നു…" : "സെൻസസ് സമർപ്പിക്കുക / Submit Census"}
        </button>
      </form>
    </div>
  );
}
