// Shared census option values + bilingual (Malayalam / English) labels.
// Values match the Postgres enums created in migration 040.

export interface CensusOption {
  en: string;
  ml: string;
}

// --- Residence type -------------------------------------------------
export const RESIDENCE_TYPE_VALUES = ["own", "rent", "colony", "poramboke"] as const;
export const RESIDENCE_TYPE_LABELS: Record<(typeof RESIDENCE_TYPE_VALUES)[number], CensusOption> = {
  own: { en: "Own", ml: "സ്വന്തം" },
  rent: { en: "Rent", ml: "വാടക" },
  colony: { en: "Colony", ml: "കോളനി" },
  poramboke: { en: "Poramboke", ml: "പുറമ്പോക്ക്" },
};

// --- Ration card ----------------------------------------------------
export const RATION_CARD_VALUES = ["bpl", "apl", "aay"] as const;
export const RATION_CARD_LABELS: Record<(typeof RATION_CARD_VALUES)[number], CensusOption> = {
  bpl: { en: "BPL", ml: "BPL" },
  apl: { en: "APL", ml: "APL" },
  aay: { en: "AAY", ml: "AAY" },
};

// --- Gender ---------------------------------------------------------
export const GENDER_VALUES = ["Male", "Female", "Other"] as const;
export const GENDER_LABELS: Record<(typeof GENDER_VALUES)[number], CensusOption> = {
  Male: { en: "Male", ml: "പുരുഷൻ" },
  Female: { en: "Female", ml: "സ്ത്രീ" },
  Other: { en: "Other", ml: "മറ്റ്" },
};

// --- Blood group ----------------------------------------------------
export const BLOOD_GROUP_VALUES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

// --- Marital status -------------------------------------------------
export const MARITAL_STATUS_VALUES = ["single", "married", "widow", "widower", "divorce", "separate"] as const;
export const MARITAL_STATUS_LABELS: Record<(typeof MARITAL_STATUS_VALUES)[number], CensusOption> = {
  single: { en: "Single", ml: "അവിവാഹിത" },
  married: { en: "Married", ml: "വിവാഹിത" },
  widow: { en: "Widow", ml: "വിധവ" },
  widower: { en: "Widower", ml: "വിധുരൻ" },
  divorce: { en: "Divorce", ml: "വിവാഹമോചിത" },
  separate: { en: "Separate", ml: "വേർപിരിഞ്ഞത്" },
};

// --- Job sector -----------------------------------------------------
export const JOB_SECTOR_VALUES = ["govt", "central_govt", "private", "abroad", "other"] as const;
export const JOB_SECTOR_LABELS: Record<(typeof JOB_SECTOR_VALUES)[number], CensusOption> = {
  govt: { en: "Govt", ml: "സർക്കാർ" },
  central_govt: { en: "Central Govt", ml: "കേന്ദ്ര സർക്കാർ" },
  private: { en: "Private", ml: "സ്വകാര്യ" },
  abroad: { en: "Abroad", ml: "വിദേശം" },
  other: { en: "Other", ml: "മറ്റുള്ളവ" },
};

// --- Relationship to head (stored as human-readable text) ----------
export const RELATIONSHIP_VALUES = [
  "Head",
  "Wife",
  "Husband",
  "Son",
  "Daughter",
  "Father",
  "Mother",
  "Brother",
  "Sister",
  "Son-in-law",
  "Daughter-in-law",
  "Grandson",
  "Granddaughter",
  "Other",
] as const;

export const RELATIONSHIP_LABELS: Record<(typeof RELATIONSHIP_VALUES)[number], CensusOption> = {
  Head: { en: "Head", ml: "കുടുംബ നാഥൻ" },
  Wife: { en: "Wife", ml: "ഭാര്യ" },
  Husband: { en: "Husband", ml: "ഭർത്താവ്" },
  Son: { en: "Son", ml: "മകൻ" },
  Daughter: { en: "Daughter", ml: "മകൾ" },
  Father: { en: "Father", ml: "പിതാവ്" },
  Mother: { en: "Mother", ml: "മാതാവ്" },
  Brother: { en: "Brother", ml: "സഹോദരൻ" },
  Sister: { en: "Sister", ml: "സഹോദരി" },
  "Son-in-law": { en: "Son-in-law", ml: "മരുമകൻ" },
  "Daughter-in-law": { en: "Daughter-in-law", ml: "മരുമകൾ" },
  Grandson: { en: "Grandson", ml: "കൊച്ചുമകൻ" },
  Granddaughter: { en: "Granddaughter", ml: "കൊച്ചുമകൾ" },
  Other: { en: "Other", ml: "മറ്റുള്ളവർ" },
};

export const CURRENT_CENSUS_YEAR = new Date().getFullYear();
