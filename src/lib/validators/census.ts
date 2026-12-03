import { z } from "zod";
import {
  RESIDENCE_TYPE_VALUES,
  RATION_CARD_VALUES,
  GENDER_VALUES,
  BLOOD_GROUP_VALUES,
  MARITAL_STATUS_VALUES,
  JOB_SECTOR_VALUES,
} from "@/lib/census";

// Same accepted formats as member registration.
const PHONE_RE = /^([6-9]\d{9}|\+[1-9]\d{6,14})$/;

// Empty select values arrive as "" — treat as "not answered".
const emptyToNull = (v: unknown) => (v === "" || v === undefined || v === null ? null : v);

const optionalPhone = z.preprocess(
  (v) => (v === "" || v === undefined || v === null ? undefined : String(v).trim()),
  z
    .string()
    .regex(PHONE_RE, "Enter a valid phone number (10-digit Indian or international with country code)")
    .optional()
);

const optionalText = (max: number) =>
  z.preprocess(
    (v) => (v === undefined || v === null ? "" : String(v)),
    z.string().trim().max(max)
  );

export const censusPersonSchema = z.object({
  full_name: z.string().trim().min(2, "Member name is required"),
  father_name: optionalText(160).optional().default(""),
  gender: z.preprocess(emptyToNull, z.enum(GENDER_VALUES).nullable()),
  blood_group: z.preprocess(emptyToNull, z.enum(BLOOD_GROUP_VALUES).nullable()),
  relationship: optionalText(60).optional().default(""),
  // Accepts ISO (YYYY-MM-DD) or DD-MM(-YY|YYYY); normalised in the API route.
  dob: optionalText(20).optional().default(""),
  physical_condition: optionalText(300).optional().default(""),
  marital_status: z.preprocess(emptyToNull, z.enum(MARITAL_STATUS_VALUES).nullable()),
  job: optionalText(120).optional().default(""),
  job_place: optionalText(120).optional().default(""),
  job_sector: z.preprocess(emptyToNull, z.enum(JOB_SECTOR_VALUES).nullable()),
  religious_education: optionalText(120).optional().default(""),
  secular_education: optionalText(120).optional().default(""),
  is_orphan: z.boolean().optional().default(false),
});

export const censusContactSchema = z.object({
  name: z.string().trim().min(1, "Contact name is required"),
  mobile: z.string().trim().regex(PHONE_RE, "Enter a valid phone number"),
});

export const censusSubmissionSchema = z
  .object({
    zone_no: optionalText(40).optional().default(""),
    house_name: optionalText(160).optional().default(""),
    house_head_name: z.string().trim().min(2, "Head of household name is required"),
    head_father_name: optionalText(160).optional().default(""),
    area: optionalText(200).optional().default(""),
    mobile_sms: optionalPhone,
    whatsapp: optionalPhone,
    residence_type: z.preprocess(emptyToNull, z.enum(RESIDENCE_TYPE_VALUES).nullable()),
    ration_card: z.preprocess(emptyToNull, z.enum(RATION_CARD_VALUES).nullable()),
    ward_no: optionalText(80).optional().default(""),
    building_no: optionalText(80).optional().default(""),
    remark: optionalText(1000).optional().default(""),
    persons: z
      .array(censusPersonSchema)
      .min(1, "Add at least one household member")
      .max(20, "Too many members in one submission"),
    emergency_contacts: z.array(censusContactSchema).max(3).optional().default([]),
    census_year: z.number().int().min(2000).max(2100).optional(),
    _trap: z.string().optional(),
  })
  .refine((d) => Boolean(d.mobile_sms || d.whatsapp), {
    message: "Please provide at least one mobile number (SMS or WhatsApp).",
    path: ["mobile_sms"],
  });

export type CensusSubmissionInput = z.infer<typeof censusSubmissionSchema>;
export type CensusPersonInput = z.infer<typeof censusPersonSchema>;
