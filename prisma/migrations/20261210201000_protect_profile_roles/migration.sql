-- Keep profile upserts available while assigning roles only through trusted database administration.
REVOKE INSERT, UPDATE ON public.profiles FROM authenticated;
GRANT INSERT (id, display_name, job_title, company, avatar_url) ON public.profiles TO authenticated;
GRANT UPDATE (id, display_name, job_title, company, avatar_url) ON public.profiles TO authenticated;
