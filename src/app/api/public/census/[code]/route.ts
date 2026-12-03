import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { ZodError } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { censusSubmissionSchema } from "@/lib/validators/census";
import { CURRENT_CENSUS_YEAR } from "@/lib/census";
import { sendEmail } from "@/lib/email";
import { getAppUrl } from "@/lib/utils";

const RATE_LIMIT_MAX = 5; // submissions per IP per masjid per 24h

// Accepts ISO (YYYY-MM-DD) or the paper form's DD-MM-YY / DD-MM-YYYY,
// returns a validated ISO date string, or null when unparseable.
function normalizeDob(input?: string | null): string | null {
  const s = (input ?? "").trim();
  if (!s) return null;

  let y = "";
  let mo = "";
  let d = "";

  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    [, y, mo, d] = iso;
  } else {
    const dmy = s.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    const dmyShort = s.match(/^(\d{1,2})-(\d{1,2})-(\d{2})$/);
    if (dmy) {
      d = dmy[1];
      mo = dmy[2];
      y = dmy[3];
    } else if (dmyShort) {
      d = dmyShort[1];
      mo = dmyShort[2];
      y = `20${dmyShort[3]}`;
    } else {
      return null;
    }
  }

  const isoDate = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const dt = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString().slice(0, 10) === isoDate ? isoDate : null;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const masjidCode = code.toUpperCase();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // Honeypot — bots fill this; humans don't. Succeed silently.
  if ((body as Record<string, unknown> | null)?._trap) {
    return NextResponse.json({ success: true });
  }

  let data: ReturnType<typeof censusSubmissionSchema.parse>;
  try {
    data = censusSubmissionSchema.parse(body);
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: err.errors.map((e) => e.message).join(", ") },
        { status: 422 }
      );
    }
    throw err;
  }

  try {
    const supabase = await createAdminClient();

    const { data: masjid } = await supabase
      .from("masjids")
      .select("id, masjid_code, name, active, contact_email")
      .eq("masjid_code", masjidCode)
      .maybeSingle();

    if (!masjid) {
      return NextResponse.json({ error: "Masjid not found" }, { status: 404 });
    }
    if (!masjid.active) {
      return NextResponse.json(
        { error: "This masjid is currently inactive. Please contact the administrator." },
        { status: 403 }
      );
    }

    // Rate limit per IP per masjid.
    const rawIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      "unknown";
    const ipHash = createHash("sha256")
      .update(rawIp + (process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""))
      .digest("hex")
      .slice(0, 16);

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count } = await supabase
      .from("census_submissions")
      .select("*", { count: "exact", head: true })
      .eq("masjid_id", masjid.id)
      .eq("ip_hash", ipHash)
      .gte("created_at", since);

    if ((count ?? 0) >= RATE_LIMIT_MAX) {
      return NextResponse.json(
        { error: "Too many submissions from this network. Please try again tomorrow." },
        { status: 429 }
      );
    }

    const persons = data.persons.map((p) => ({
      full_name: p.full_name,
      father_name: p.father_name ?? "",
      gender: p.gender,
      blood_group: p.blood_group,
      relationship: p.relationship ?? "",
      dob: normalizeDob(p.dob),
      physical_condition: p.physical_condition ?? "",
      marital_status: p.marital_status,
      job: p.job ?? "",
      job_place: p.job_place ?? "",
      job_sector: p.job_sector,
      religious_education: p.religious_education ?? "",
      secular_education: p.secular_education ?? "",
      is_orphan: Boolean(p.is_orphan),
    }));

    const emergencyContacts = data.emergency_contacts.map((c, i) => ({
      sort_order: i + 1,
      name: c.name,
      mobile: c.mobile,
    }));

    const { error: insertError } = await supabase.from("census_submissions").insert({
      masjid_id: masjid.id,
      status: "pending",
      zone_no: data.zone_no || null,
      house_name: data.house_name || null,
      house_head_name: data.house_head_name,
      head_father_name: data.head_father_name || null,
      area: data.area || null,
      mobile_sms: data.mobile_sms ?? null,
      whatsapp: data.whatsapp ?? null,
      residence_type: data.residence_type,
      ration_card: data.ration_card,
      ward_no: data.ward_no || null,
      building_no: data.building_no || null,
      remark: data.remark || null,
      persons,
      emergency_contacts: emergencyContacts,
      census_year: data.census_year ?? CURRENT_CENSUS_YEAR,
      ip_hash: ipHash,
    });

    if (insertError) {
      console.error("[Census] insert error:", insertError.message);
      return NextResponse.json({ error: "Failed to submit census. Please try again." }, { status: 500 });
    }

    if (masjid.contact_email) {
      const appUrl = getAppUrl(request.nextUrl.origin);
      try {
        await sendEmail({
          to: masjid.contact_email,
          subject: `New Census Submission — ${data.house_head_name} — ${masjid.name}`,
          html: `
          <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
            <h2 style="color:#166534">New Census Submission</h2>
            <p>A household census form has been submitted and is awaiting review.</p>
            <table style="border-collapse:collapse;width:100%;margin:16px 0">
              <tr style="background:#f9fafb">
                <td style="padding:10px 14px;font-weight:600;color:#374151;border:1px solid #e5e7eb">Head of household</td>
                <td style="padding:10px 14px;border:1px solid #e5e7eb">${data.house_head_name}</td>
              </tr>
              ${data.house_name ? `<tr><td style="padding:10px 14px;font-weight:600;color:#374151;border:1px solid #e5e7eb">House</td><td style="padding:10px 14px;border:1px solid #e5e7eb">${data.house_name}</td></tr>` : ""}
              <tr style="background:#f9fafb">
                <td style="padding:10px 14px;font-weight:600;color:#374151;border:1px solid #e5e7eb">Members</td>
                <td style="padding:10px 14px;border:1px solid #e5e7eb">${persons.length}</td>
              </tr>
              ${
                data.mobile_sms
                  ? `<tr><td style="padding:10px 14px;font-weight:600;color:#374151;border:1px solid #e5e7eb">Mobile</td><td style="padding:10px 14px;border:1px solid #e5e7eb">${data.mobile_sms}</td></tr>`
                  : ""
              }
            </table>
            ${appUrl ? `<p><a href="${appUrl}/admin/census" style="display:inline-block;background:#166534;color:white;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Review Census</a></p>` : ""}
          </div>
        `,
          masjid_id: masjid.id,
        });
      } catch (emailErr) {
        console.error("[Census] admin notification failed:", emailErr);
      }
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Census submission error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
