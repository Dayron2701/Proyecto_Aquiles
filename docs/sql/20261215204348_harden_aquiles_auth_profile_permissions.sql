-- Defense in depth: user-editable fields only, retain existing RLS and guard trigger.
revoke update, insert, delete, truncate, trigger on table public.profiles from public, anon, authenticated;
revoke update (id, email, role, pro_until, suspended, created_at, two_factor_enabled, last_login_at, last_seen_at, login_count, last_auth_method) on public.profiles from public, anon, authenticated;
grant update (full_name, avatar_url, height_cm, level, goal) on public.profiles to authenticated;

-- Login events are server-managed. Keep the existing read policies.
revoke update, insert, delete, truncate, trigger on table public.login_events from public, anon, authenticated;

-- These functions are used by triggers, not public RPCs.
revoke execute on function public.guard_profile_update() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.sync_trainer_rating() from public, anon, authenticated;
