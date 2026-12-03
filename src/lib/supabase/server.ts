import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Masjid, Profile, Member } from "@/types/database";

// Re-export typed row types so callers can import from one place
export type { Masjid, Profile, Member };

function makeOptions(cookieStore: Awaited<ReturnType<typeof cookies>>) {
  return {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // No-op in Server Components — middleware handles cookie refresh
        }
      },
    },
  };
}

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    makeOptions(cookieStore)
  );
}

// Service-role client. Must NOT inherit the caller's session cookies: when a
// session is present, createServerClient sends that user's JWT as the
// Authorization header and PostgREST runs as `authenticated`, so RLS blocks
// writes the service role is meant to perform (e.g. public census inserts).
export async function createAdminClient() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll() {
          return [];
        },
        setAll() {},
      },
    }
  );
}
