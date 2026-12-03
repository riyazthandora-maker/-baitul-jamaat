-- Explicit table-level grants for all public schema tables.
-- Required from Supabase Oct 30 2026: new tables no longer receive
-- automatic grants to anon/authenticated/service_role. This migration
-- backfills grants for all existing tables so that db reset and new
-- project setups continue to work correctly.

-- Schema usage
grant usage on schema public to anon, authenticated, service_role;

-- anon: read-only on masjids (public landing page lookup) and
--       masjid_applications (public INSERT via service role only, but
--       select needed for PostgREST schema introspection)
grant select on public.masjids to anon;
grant select on public.masjid_applications to anon;

-- authenticated: full CRUD on every table; RLS policies enforce the
--               actual per-row access control.
grant select, insert, update, delete on public.masjids               to authenticated;
grant select, insert, update, delete on public.profiles               to authenticated;
grant select, insert, update, delete on public.members                to authenticated;
grant select, insert, update, delete on public.outbox                 to authenticated;
grant select, insert, update, delete on public.audit_log              to authenticated;
grant select, insert, update, delete on public.programs               to authenticated;
grant select, insert, update, delete on public.enrollments            to authenticated;
grant select, insert, update, delete on public.receipts               to authenticated;
grant select, insert, update, delete on public.ledger                 to authenticated;
grant select, insert, update, delete on public.donations              to authenticated;
grant select, insert, update, delete on public.families               to authenticated;
grant select, insert, update, delete on public.family_members         to authenticated;
grant select, insert, update, delete on public.masjid_applications    to authenticated;
grant select, insert, update, delete on public.admin_otps             to authenticated;
grant select, insert, update, delete on public.profile_change_requests to authenticated;
grant select, insert, update, delete on public.contacts               to authenticated;
grant select, insert, update, delete on public.revenue_expenses       to authenticated;
grant select, insert, update, delete on public.revenue_items          to authenticated;

-- service_role: full access (used by server-side API routes)
grant select, insert, update, delete on public.masjids               to service_role;
grant select, insert, update, delete on public.profiles               to service_role;
grant select, insert, update, delete on public.members                to service_role;
grant select, insert, update, delete on public.outbox                 to service_role;
grant select, insert, update, delete on public.audit_log              to service_role;
grant select, insert, update, delete on public.programs               to service_role;
grant select, insert, update, delete on public.enrollments            to service_role;
grant select, insert, update, delete on public.receipts               to service_role;
grant select, insert, update, delete on public.ledger                 to service_role;
grant select, insert, update, delete on public.donations              to service_role;
grant select, insert, update, delete on public.families               to service_role;
grant select, insert, update, delete on public.family_members         to service_role;
grant select, insert, update, delete on public.masjid_applications    to service_role;
grant select, insert, update, delete on public.admin_otps             to service_role;
grant select, insert, update, delete on public.profile_change_requests to service_role;
grant select, insert, update, delete on public.contacts               to service_role;
grant select, insert, update, delete on public.revenue_expenses       to service_role;
grant select, insert, update, delete on public.revenue_items          to service_role;
