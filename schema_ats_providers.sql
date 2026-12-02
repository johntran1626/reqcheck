-- Allow the Gem, Workable and Recruitee job-board providers on companies.ats_provider.
-- Re-runnable. Changes only the check constraint; no data is touched.
alter table public.companies drop constraint if exists companies_ats_provider_check;
alter table public.companies
  add constraint companies_ats_provider_check
  check (ats_provider in ('greenhouse', 'lever', 'ashby', 'gem', 'workable', 'recruitee'));
