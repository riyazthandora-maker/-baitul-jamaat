// Name / phone similarity helpers for the census admin review queue.
// These only produce *suggestions* — the admin always confirms the mapping.

export interface HouseholdMatchInput {
  house_head_name?: string | null;
  head_father_name?: string | null;
  house_name?: string | null;
  mobile_sms?: string | null;
  whatsapp?: string | null;
}

export interface FamilyCandidate {
  id: string;
  name: string;
  head_name: string | null;
  member_names: string[];
  phones: string[];
}

export interface PersonCandidate {
  full_name?: string | null;
  father_name?: string | null;
}

export interface MemberCandidate {
  id: string;
  full_name: string;
  member_number: string | null;
  phone: string | null;
}

export interface MatchResult {
  score: number;
  reason: string;
}

export function normalizeName(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(value: string): Set<string> {
  return new Set(normalizeName(value).split(" ").filter(Boolean));
}

/** 0–100 similarity between two free-text names. */
export function nameSimilarity(a: string | null | undefined, b: string | null | undefined): number {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 100;

  if (na.includes(nb) || nb.includes(na)) {
    const shorter = Math.min(na.length, nb.length);
    const longer = Math.max(na.length, nb.length);
    return 55 + Math.round((shorter / longer) * 35); // 55–90
  }

  const ta = tokens(na);
  const tb = tokens(nb);
  let intersection = 0;
  for (const t of ta) if (tb.has(t)) intersection++;
  if (intersection === 0) return 0;

  const jaccard = intersection / (ta.size + tb.size - intersection);
  const containment = intersection / Math.min(ta.size, tb.size);
  return Math.round(Math.max(jaccard, containment * 0.85) * 85);
}

export function normalizePhone(value: string | null | undefined): string {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function phonesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizePhone(a);
  const nb = normalizePhone(b);
  return na.length >= 7 && na === nb;
}

function householdPhones(input: HouseholdMatchInput): string[] {
  return [input.mobile_sms, input.whatsapp].filter((p): p is string => Boolean(p));
}

/** Best score of a submission household against one existing family. */
export function scoreFamily(input: HouseholdMatchInput, family: FamilyCandidate): MatchResult {
  const submittedNames = [input.house_head_name, input.head_father_name, input.house_name].filter(
    (n): n is string => Boolean(n)
  );
  const familyNames = [family.name, family.head_name, ...family.member_names].filter(
    (n): n is string => Boolean(n)
  );

  let best = 0;
  for (const submitted of submittedNames) {
    for (const existing of familyNames) {
      best = Math.max(best, nameSimilarity(submitted, existing));
    }
  }

  const phoneHit = householdPhones(input).some((phone) =>
    family.phones.some((fp) => phonesMatch(phone, fp))
  );
  if (phoneHit) {
    return { score: Math.max(best, 95), reason: "Phone matches" };
  }
  if (best >= 90) return { score: best, reason: "Name matches" };
  if (best >= 60) return { score: best, reason: "Similar name" };
  return { score: best, reason: "" };
}

/** Best score of one census person against one existing member. */
export function scoreMember(
  person: PersonCandidate,
  member: MemberCandidate,
  householdPhones: (string | null | undefined)[]
): MatchResult {
  let score = nameSimilarity(person.full_name, member.full_name);
  let reason = score >= 90 ? "Name matches" : score >= 60 ? "Similar name" : "";

  const phoneHit = householdPhones.some((p) => phonesMatch(p, member.phone));
  if (phoneHit) {
    if (score < 90) reason = "Phone matches";
    score = Math.max(score, 85) + 10;
  }

  return { score: Math.min(100, score), reason };
}
