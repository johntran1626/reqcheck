-- =============================================================================
-- Hiring Truth Engine — Phase 1 schema (Supabase / Postgres 15+)
--
-- Model:
--   companies     one row per ATS job board we track
--   jobs          CURRENT state of every posting (small, query-friendly columns)
--   job_versions  append-only CDC history; a row is written ONLY when the
--                 posting's content_hash changes. Full description text lives
--                 here (not duplicated in jobs) to stay inside the 500MB tier.
--   scrape_runs / scrape_events   operational log per run / per company
--
-- All writes go through the SECURITY INVOKER functions at the bottom, called
-- via PostgREST RPC with the service-role key. RLS is enabled with no policies,
-- so anon/authenticated clients can read or write nothing.
--
-- Safe to re-run: tables use IF NOT EXISTS, functions use CREATE OR REPLACE.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Shared trigger: maintain updated_at
-- -----------------------------------------------------------------------------
create or replace function public.tg_set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Status vocabulary shared by companies.last_scrape_status and scrape_events.status
--   ok               fetched and ingested
--   empty_suspicious board returned 0 jobs while we had open jobs; closures deferred
--   not_found        404/410 — board token wrong or board removed
--   blocked          401/403
--   rate_limited     429 retries exhausted or Retry-After beyond our cap
--   http_error       other non-retryable / exhausted HTTP failures
--   network_error    timeouts, DNS, connection resets
--   parse_error      response was not the JSON shape we expect
--   db_error         our own write to Supabase failed

-- -----------------------------------------------------------------------------
-- companies
-- -----------------------------------------------------------------------------
create table if not exists public.companies (
  id                     bigint generated always as identity primary key,
  name                   text        not null check (length(btrim(name)) > 0),
  ats_provider           text        not null check (ats_provider in ('greenhouse', 'lever', 'ashby', 'gem', 'workable', 'recruitee')),
  ats_board_token        text        not null check (ats_board_token ~ '^[A-Za-z0-9._-]{1,200}$'),
  is_active              boolean     not null default true,
  last_scraped_at        timestamptz,
  last_success_at        timestamptz,
  last_scrape_status     text check (last_scrape_status in (
                           'ok', 'empty_suspicious', 'not_found', 'blocked', 'rate_limited',
                           'http_error', 'network_error', 'parse_error', 'db_error')),
  last_error             text,
  consecutive_failures   integer     not null default 0 check (consecutive_failures >= 0),
  consecutive_empty_runs integer     not null default 0 check (consecutive_empty_runs >= 0),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

-- Board tokens are matched case-insensitively to prevent duplicate boards.
create unique index if not exists companies_provider_token_uidx
  on public.companies (ats_provider, lower(ats_board_token));

-- Scheduler order: least-recently-scraped active boards first.
create index if not exists companies_schedule_idx
  on public.companies (last_scraped_at asc nulls first, id)
  where is_active;

drop trigger if exists companies_set_updated_at on public.companies;
create trigger companies_set_updated_at
  before update on public.companies
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
-- jobs (current state)
-- -----------------------------------------------------------------------------
create table if not exists public.jobs (
  id                  bigint generated always as identity primary key,
  company_id          bigint      not null references public.companies (id) on delete cascade,
  ats_job_id          text        not null check (length(ats_job_id) between 1 and 200),

  -- Current content (description is in job_versions via current_version_id)
  title               text        not null,
  location            text,
  department          text,
  employment_type     text,
  workplace_type      text check (workplace_type in ('remote', 'hybrid', 'onsite')),
  compensation        text,
  url                 text,

  -- CDC
  content_hash        text        not null check (content_hash ~ '^[0-9a-f]{64}$'),
  -- sha256(lower(title) | lower(location)) — lets Phase 3 detect reposts, i.e. the
  -- same role closed and re-created under a NEW ats_job_id.
  fingerprint         text        not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  current_version_id  bigint,
  version_count       integer     not null default 1 check (version_count >= 1),

  -- Lifecycle telemetry
  is_open             boolean     not null default true,
  reopen_count        integer     not null default 0 check (reopen_count >= 0),  -- same ats_job_id vanished then returned
  republish_count     integer     not null default 0 check (republish_count >= 0), -- ATS publish date bumped forward
  last_republished_at timestamptz,
  ats_published_at    timestamptz,
  ats_updated_at      timestamptz,
  first_seen_at       timestamptz not null,
  last_seen_at        timestamptz not null,
  last_changed_at     timestamptz not null,
  closed_at           timestamptz,

  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  constraint jobs_company_ats_job_uniq unique (company_id, ats_job_id),
  constraint jobs_open_closed_consistent check (is_open = (closed_at is null))
);

create index if not exists jobs_company_open_idx  on public.jobs (company_id) where is_open;
create index if not exists jobs_fingerprint_idx   on public.jobs (company_id, fingerprint);
create index if not exists jobs_last_changed_idx  on public.jobs (last_changed_at desc);
create index if not exists jobs_first_seen_idx    on public.jobs (first_seen_at desc);

drop trigger if exists jobs_set_updated_at on public.jobs;
create trigger jobs_set_updated_at
  before update on public.jobs
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
-- job_versions (append-only history)
-- -----------------------------------------------------------------------------
create table if not exists public.job_versions (
  id               bigint generated always as identity primary key,
  job_id           bigint      not null references public.jobs (id) on delete cascade,
  version_number   integer     not null check (version_number >= 1),
  content_hash     text        not null check (content_hash ~ '^[0-9a-f]{64}$'),
  title            text        not null,
  location         text,
  department       text,
  employment_type  text,
  workplace_type   text check (workplace_type in ('remote', 'hybrid', 'onsite')),
  compensation     text,
  description      text        not null,
  captured_at      timestamptz not null,
  constraint job_versions_job_version_uniq unique (job_id, version_number)
);

create index if not exists job_versions_captured_idx on public.job_versions (captured_at desc);

-- Prefer LZ4 for the large text column (faster, similar ratio). Falls back to the
-- default pglz silently if this Postgres build lacks LZ4.
do $$
begin
  alter table public.job_versions alter column description set compression lz4;
exception when others then
  raise notice 'lz4 compression unavailable (%), keeping default', sqlerrm;
end;
$$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'jobs_current_version_fk') then
    alter table public.jobs
      add constraint jobs_current_version_fk
      foreign key (current_version_id) references public.job_versions (id)
      on delete set null deferrable initially deferred;
  end if;
end;
$$;

-- History is append-only: block edits to existing versions.
create or replace function public.tg_job_versions_immutable()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'job_versions is append-only (attempted % on id %)', tg_op, old.id
    using errcode = '42501';
end;
$$;

drop trigger if exists job_versions_no_update on public.job_versions;
create trigger job_versions_no_update
  before update on public.job_versions
  for each row execute function public.tg_job_versions_immutable();

-- -----------------------------------------------------------------------------
-- scrape_runs / scrape_events (operational log)
-- -----------------------------------------------------------------------------
create table if not exists public.scrape_runs (
  id                   bigint generated always as identity primary key,
  started_at           timestamptz not null default now(),
  finished_at          timestamptz,
  status               text        not null default 'running'
                         check (status in ('running', 'completed', 'aborted', 'failed')),
  trigger              text,
  git_sha              text,
  companies_attempted  integer     not null default 0,
  companies_succeeded  integer     not null default 0,
  companies_failed     integer     not null default 0,
  notes                text
);

create table if not exists public.scrape_events (
  id              bigint generated always as identity primary key,
  run_id          bigint      references public.scrape_runs (id) on delete set null,
  company_id      bigint      not null references public.companies (id) on delete cascade,
  status          text        not null check (status in (
                    'ok', 'empty_suspicious', 'not_found', 'blocked', 'rate_limited',
                    'http_error', 'network_error', 'parse_error', 'db_error')),
  http_status     integer,
  error           text,
  jobs_seen       integer,
  jobs_new        integer,
  jobs_changed    integer,
  jobs_unchanged  integer,
  jobs_reopened   integer,
  jobs_closed     integer,
  jobs_skipped    integer,
  duration_ms     integer,
  created_at      timestamptz not null default now()
);

create index if not exists scrape_events_run_idx     on public.scrape_events (run_id);
create index if not exists scrape_events_company_idx on public.scrape_events (company_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Row Level Security: deny-all to anon/authenticated; service_role bypasses RLS.
-- -----------------------------------------------------------------------------
alter table public.companies     enable row level security;
alter table public.jobs          enable row level security;
alter table public.job_versions  enable row level security;
alter table public.scrape_runs   enable row level security;
alter table public.scrape_events enable row level security;

-- -----------------------------------------------------------------------------
-- Table privileges (explicit). Supabase no longer auto-grants public tables to
-- API roles ("Automatically expose new tables and functions" unchecked is the
-- default for new projects since 2026-05-30, enforced on all since 2026-10-30).
-- Without these, PostgREST returns 42501 for the scraper's service_role calls.
-- anon/authenticated get nothing: this data is sold via our API, not the
-- Supabase Data API. Idempotent under either checkbox setting.
-- -----------------------------------------------------------------------------
revoke all on table
  public.companies, public.jobs, public.job_versions,
  public.scrape_runs, public.scrape_events
from anon, authenticated;

grant select, insert, update, delete on table
  public.companies, public.jobs, public.scrape_runs, public.scrape_events
to service_role;

-- job_versions is append-only (enforced by tg_job_versions_immutable).
grant select, insert on table public.job_versions to service_role;

grant usage, select on all sequences in schema public to service_role;
revoke all on all sequences in schema public from anon, authenticated;

-- =============================================================================
-- Ingestion functions (called by ats_scraper.py via /rest/v1/rpc/<name>)
-- =============================================================================

-- Returns {"<ats_job_id>": "<content_hash>", ...} for one company. A single
-- jsonb scalar, so PostgREST's max-rows limit never truncates it.
create or replace function public.get_company_job_hashes(p_company_id bigint)
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_object_agg(ats_job_id, content_hash), '{}'::jsonb)
  from public.jobs
  where company_id = p_company_id;
$$;

-- Upsert one chunk of a company's jobs. Idempotent: replaying the same chunk
-- produces "unchanged" rows, never duplicate versions.
--
-- p_jobs: array of objects with keys
--   ats_job_id, content_hash, fingerprint, url, ats_published_at, ats_updated_at   (always)
--   title, location, department, employment_type, workplace_type, compensation,
--   description                                                                   (required when
--                                                                                  new or changed)
create or replace function public.ingest_job_batch(
  p_company_id bigint,
  p_scraped_at timestamptz,
  p_jobs       jsonb
) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_job        public.jobs%rowtype;
  v_existed    boolean;
  v_version_id bigint;
  v_republish  boolean;
  v_new        integer := 0;
  v_changed    integer := 0;
  v_unchanged  integer := 0;
  v_reopened   integer := 0;
  r            record;
begin
  if p_jobs is null or jsonb_typeof(p_jobs) <> 'array' then
    raise exception 'p_jobs must be a JSON array' using errcode = '22023';
  end if;
  if p_scraped_at is null then
    raise exception 'p_scraped_at is required' using errcode = '22023';
  end if;

  -- Serialize all writers for this company.
  perform 1 from public.companies where id = p_company_id for update;
  if not found then
    raise exception 'company % does not exist', p_company_id using errcode = 'P0002';
  end if;

  for r in
    select *
    from jsonb_to_recordset(p_jobs) as x(
      ats_job_id       text,
      content_hash     text,
      fingerprint      text,
      url              text,
      ats_published_at timestamptz,
      ats_updated_at   timestamptz,
      title            text,
      location         text,
      department       text,
      employment_type  text,
      workplace_type   text,
      compensation     text,
      description      text
    )
  loop
    if r.ats_job_id is null or r.content_hash is null or r.fingerprint is null then
      raise exception 'job payload missing ats_job_id/content_hash/fingerprint'
        using errcode = '22023';
    end if;

    select * into v_job
    from public.jobs
    where company_id = p_company_id and ats_job_id = r.ats_job_id
    for update;
    v_existed := found;

    if v_existed and v_job.content_hash = r.content_hash then
      -- Unchanged content: touch timestamps only. No version row.
      v_republish := r.ats_published_at is not null
                     and v_job.ats_published_at is not null
                     and r.ats_published_at > v_job.ats_published_at;

      update public.jobs set
        last_seen_at        = greatest(last_seen_at, p_scraped_at),
        url                 = coalesce(r.url, url),
        ats_updated_at      = coalesce(r.ats_updated_at, ats_updated_at),
        ats_published_at    = coalesce(r.ats_published_at, ats_published_at),
        republish_count     = republish_count + (case when v_republish then 1 else 0 end),
        last_republished_at = case when v_republish then p_scraped_at else last_republished_at end,
        reopen_count        = reopen_count + (case when is_open then 0 else 1 end),
        is_open             = true,
        closed_at           = null
      where id = v_job.id;

      v_unchanged := v_unchanged + 1;
      if not v_job.is_open then v_reopened := v_reopened + 1; end if;
      continue;
    end if;

    -- New or changed: full content is mandatory from here on.
    if r.title is null or r.description is null then
      raise exception 'job % is new or changed but payload has no content (stale hash map?)',
        r.ats_job_id using errcode = '22023';
    end if;

    if not v_existed then
      insert into public.jobs (
        company_id, ats_job_id, title, location, department, employment_type,
        workplace_type, compensation, url, content_hash, fingerprint, version_count,
        ats_published_at, ats_updated_at, first_seen_at, last_seen_at, last_changed_at
      ) values (
        p_company_id, r.ats_job_id, r.title, r.location, r.department, r.employment_type,
        r.workplace_type, r.compensation, r.url, r.content_hash, r.fingerprint, 1,
        r.ats_published_at, r.ats_updated_at, p_scraped_at, p_scraped_at, p_scraped_at
      )
      returning * into v_job;

      insert into public.job_versions (
        job_id, version_number, content_hash, title, location, department,
        employment_type, workplace_type, compensation, description, captured_at
      ) values (
        v_job.id, 1, r.content_hash, r.title, r.location, r.department,
        r.employment_type, r.workplace_type, r.compensation, r.description, p_scraped_at
      )
      returning id into v_version_id;

      update public.jobs set current_version_id = v_version_id where id = v_job.id;
      v_new := v_new + 1;
    else
      insert into public.job_versions (
        job_id, version_number, content_hash, title, location, department,
        employment_type, workplace_type, compensation, description, captured_at
      ) values (
        v_job.id, v_job.version_count + 1, r.content_hash, r.title, r.location, r.department,
        r.employment_type, r.workplace_type, r.compensation, r.description, p_scraped_at
      )
      returning id into v_version_id;

      v_republish := r.ats_published_at is not null
                     and v_job.ats_published_at is not null
                     and r.ats_published_at > v_job.ats_published_at;

      update public.jobs set
        title               = r.title,
        location            = r.location,
        department          = r.department,
        employment_type     = r.employment_type,
        workplace_type      = r.workplace_type,
        compensation        = r.compensation,
        url                 = coalesce(r.url, url),
        content_hash        = r.content_hash,
        fingerprint         = r.fingerprint,
        current_version_id  = v_version_id,
        version_count       = version_count + 1,
        last_changed_at     = p_scraped_at,
        last_seen_at        = greatest(last_seen_at, p_scraped_at),
        ats_updated_at      = coalesce(r.ats_updated_at, ats_updated_at),
        ats_published_at    = coalesce(r.ats_published_at, ats_published_at),
        republish_count     = republish_count + (case when v_republish then 1 else 0 end),
        last_republished_at = case when v_republish then p_scraped_at else last_republished_at end,
        reopen_count        = reopen_count + (case when is_open then 0 else 1 end),
        is_open             = true,
        closed_at           = null
      where id = v_job.id;

      v_changed := v_changed + 1;
      if not v_job.is_open then v_reopened := v_reopened + 1; end if;
    end if;
  end loop;

  return jsonb_build_object(
    'new', v_new, 'changed', v_changed, 'unchanged', v_unchanged, 'reopened', v_reopened);
end;
$$;

-- Close jobs that disappeared from the board, update company health, log the event.
-- p_seen_ids must contain EVERY job id the ATS returned (including ones we failed
-- to parse) so that parse failures never masquerade as closures.
--
-- Closure guard: a board that suddenly returns 0 jobs while we hold open jobs, or
-- that would close more than half of a company's open jobs (only when it had at
-- least 10), is more often an upstream glitch or partial response than a hiring
-- freeze. Closures are deferred until that happens on 2 consecutive runs, to keep
-- reopen_count honest. Both cases use status 'empty_suspicious' and the
-- consecutive_empty_runs counter. Jobs first seen in this scrape don't count, so a
-- board that re-issues every job id is still caught.
create or replace function public.finalize_company_scrape(
  p_company_id  bigint,
  p_scraped_at  timestamptz,
  p_seen_ids    jsonb,
  p_counts      jsonb   default '{}'::jsonb,
  p_run_id      bigint  default null,
  p_duration_ms integer default null
) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  c_empty_runs_to_close constant integer := 2;
  c_guard_min_open      constant integer := 10;
  v_held        integer;
  v_gone        integer;
  v_company     public.companies%rowtype;
  v_seen        text[];
  v_open_before integer;
  v_empty_runs  integer;
  v_skip_close  boolean := false;
  v_status      text := 'ok';
  v_closed      integer := 0;
begin
  if p_seen_ids is null or jsonb_typeof(p_seen_ids) <> 'array' then
    raise exception 'p_seen_ids must be a JSON array' using errcode = '22023';
  end if;

  select * into v_company from public.companies where id = p_company_id for update;
  if not found then
    raise exception 'company % does not exist', p_company_id using errcode = 'P0002';
  end if;

  select coalesce(array_agg(value), '{}') into v_seen
  from jsonb_array_elements_text(p_seen_ids);

  select count(*) into v_open_before
  from public.jobs where company_id = p_company_id and is_open;

  -- Open jobs we already held before this scrape, and how many of them are missing.
  select count(*),
         count(*) filter (where last_seen_at < p_scraped_at and not (ats_job_id = any (v_seen)))
    into v_held, v_gone
  from public.jobs
  where company_id = p_company_id and is_open and first_seen_at < p_scraped_at;

  if (cardinality(v_seen) = 0 and v_open_before > 0)
     or (v_held >= c_guard_min_open and v_gone * 2 > v_held) then
    v_empty_runs := v_company.consecutive_empty_runs + 1;
    if v_empty_runs < c_empty_runs_to_close then
      v_skip_close := true;
      v_status := 'empty_suspicious';
    end if;
  else
    v_empty_runs := 0;
  end if;

  if not v_skip_close then
    update public.jobs
    set is_open = false, closed_at = p_scraped_at
    where company_id = p_company_id
      and is_open
      and last_seen_at < p_scraped_at          -- never close something seen in this scrape
      and not (ats_job_id = any (v_seen));
    get diagnostics v_closed = row_count;
  end if;

  update public.companies set
    last_scraped_at        = p_scraped_at,
    last_success_at        = p_scraped_at,
    last_scrape_status     = v_status,
    last_error             = null,
    consecutive_failures   = 0,
    consecutive_empty_runs = v_empty_runs
  where id = p_company_id;

  insert into public.scrape_events (
    run_id, company_id, status, jobs_seen, jobs_new, jobs_changed, jobs_unchanged,
    jobs_reopened, jobs_closed, jobs_skipped, duration_ms
  ) values (
    p_run_id, p_company_id, v_status, cardinality(v_seen),
    (p_counts ->> 'new')::integer, (p_counts ->> 'changed')::integer,
    (p_counts ->> 'unchanged')::integer, (p_counts ->> 'reopened')::integer,
    v_closed, (p_counts ->> 'skipped')::integer, p_duration_ms
  );

  return jsonb_build_object('status', v_status, 'closed', v_closed, 'closures_deferred', v_skip_close);
end;
$$;

-- Record a failed scrape. Boards returning not_found 5 times in a row are
-- deactivated so we stop spending requests on them.
create or replace function public.record_scrape_failure(
  p_company_id  bigint,
  p_status      text,
  p_error       text    default null,
  p_http_status integer default null,
  p_run_id      bigint  default null,
  p_duration_ms integer default null
) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  c_not_found_to_deactivate constant integer := 5;
  v_failures    integer;
  v_deactivated boolean := false;
begin
  if p_status is null or p_status in ('ok', 'empty_suspicious') then
    raise exception 'invalid failure status %', p_status using errcode = '22023';
  end if;

  update public.companies set
    last_scraped_at      = now(),
    last_scrape_status   = p_status,
    last_error           = left(p_error, 2000),
    consecutive_failures = consecutive_failures + 1,
    is_active            = case
                             when p_status = 'not_found'
                              and consecutive_failures + 1 >= c_not_found_to_deactivate
                             then false
                             else is_active
                           end
  where id = p_company_id
  returning consecutive_failures, not is_active into v_failures, v_deactivated;

  if not found then
    raise exception 'company % does not exist', p_company_id using errcode = 'P0002';
  end if;

  insert into public.scrape_events (run_id, company_id, status, http_status, error, duration_ms)
  values (p_run_id, p_company_id, p_status, p_http_status, left(p_error, 2000), p_duration_ms);

  return jsonb_build_object('consecutive_failures', v_failures, 'deactivated', v_deactivated);
end;
$$;

create or replace function public.start_scrape_run(
  p_trigger text default null,
  p_git_sha text default null
) returns bigint
language sql
set search_path = public, pg_temp
as $$
  insert into public.scrape_runs (trigger, git_sha)
  values (p_trigger, p_git_sha)
  returning id;
$$;

create or replace function public.finish_scrape_run(
  p_run_id bigint,
  p_status text,
  p_notes  text default null
) returns void
language sql
set search_path = public, pg_temp
as $$
  update public.scrape_runs r set
    finished_at         = now(),
    status              = p_status,
    notes               = p_notes,
    companies_attempted = s.attempted,
    companies_succeeded = s.succeeded,
    companies_failed    = s.attempted - s.succeeded
  from (
    select count(*)                                                as attempted,
           count(*) filter (where status in ('ok', 'empty_suspicious')) as succeeded
    from public.scrape_events
    where run_id = p_run_id
  ) s
  where r.id = p_run_id;
$$;

-- -----------------------------------------------------------------------------
-- Database size, for the Actions size alert (Supabase free tier is read-only
-- past 500 MB). Owner-privileged so service_role needs no extra stats grants.
-- -----------------------------------------------------------------------------
create or replace function public.db_size()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'bytes', pg_database_size(current_database()),
    'mb', round(pg_database_size(current_database()) / 1048576.0, 1));
$$;

-- -----------------------------------------------------------------------------
-- Function privileges: Postgres grants EXECUTE to PUBLIC by default, and Supabase
-- exposes public functions over PostgREST. Lock them to service_role only.
-- -----------------------------------------------------------------------------
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.get_company_job_hashes(bigint)',
    'public.ingest_job_batch(bigint, timestamptz, jsonb)',
    'public.finalize_company_scrape(bigint, timestamptz, jsonb, jsonb, bigint, integer)',
    'public.record_scrape_failure(bigint, text, text, integer, bigint, integer)',
    'public.start_scrape_run(text, text)',
    'public.finish_scrape_run(bigint, text, text)',
    'public.db_size()'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to service_role', fn);
  end loop;
end;
$$;

revoke all on function public.tg_set_updated_at()          from public, anon, authenticated;
revoke all on function public.tg_job_versions_immutable()  from public, anon, authenticated;

commit;

-- =============================================================================
-- Smoke-test seed (one verified public board per ATS). Optional.
-- =============================================================================
-- insert into public.companies (name, ats_provider, ats_board_token) values
--   ('Stripe',   'greenhouse', 'stripe'),
--   ('Palantir', 'lever',      'palantir'),
--   ('Ramp',     'ashby',      'ramp')
-- on conflict do nothing;
