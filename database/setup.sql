-- Gives the collector its own schema and logins. This runs on every start, before
-- anything else uses the database, so each step has to be safe to repeat.
\getenv admin_password POSTGRES_PASSWORD
\getenv collector_password COLLECTOR_PASSWORD
\getenv reader_password COLLECTOR_READER_PASSWORD

begin;

-- The collector can change its schema. Its API can only read it.
select format('create role %I login', name)
from unnest(array['collector', 'collector_reader']) as name
where not exists (select from pg_roles where rolname = name) \gexec

-- Always set, so new passwords in .env work from the next start.
alter role current_user password :'admin_password';
alter role collector password :'collector_password';
alter role collector_reader password :'reader_password';

select 'create schema collector authorization collector' where to_regnamespace('collector') is null \gexec
alter role collector set search_path = collector;
alter role collector_reader set search_path = collector;

-- The tables used to be in the default schema, and belonged to the administrator.
do $$
declare
  name text;
begin
  if to_regclass('public.migrations') is not null and to_regclass('collector.migrations') is null then
    foreach name in array array[
      'advisories', 'alert_tools', 'alerts', 'data_version', 'epss', 'exploited', 'migrations', 'release_lines', 'sources'
    ] loop
      execute format('alter table if exists public.%I set schema collector', name);
      execute format('alter table if exists collector.%I owner to collector', name);
    end loop;
    raise notice 'Moved the tables to the collector schema';
  end if;
end $$;

grant usage on schema collector to collector_reader;
grant select on all tables in schema collector to collector_reader;
-- The same for tables that the collector adds later.
alter default privileges for role collector in schema collector grant select on tables to collector_reader;

commit;
