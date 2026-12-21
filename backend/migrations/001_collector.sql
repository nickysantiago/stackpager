-- One row per data source: when it last worked, and where to continue from.
create table sources (
  name text primary key,
  checked_at timestamptz,
  succeeded_at timestamptz,
  error text,
  cursor jsonb
);

-- Advisories as each source describes them, kept only if they concern a tool in
-- the catalog. The same CVE can have one row from each source.
create table advisories (
  source text not null,
  id text not null,
  cve text,
  title text not null,
  description text not null,
  severity text check (severity in ('critical', 'high', 'medium', 'low')),
  cvss_score real,
  cvss_vector text,
  weakness jsonb,
  publisher text not null,
  published date not null,
  updated timestamptz not null,
  links jsonb not null,
  -- [{ toolId, name, versions, fixed }], see AffectedProduct in src/collector/advisory.ts.
  affected jsonb not null,
  primary key (source, id)
);
create index on advisories (cve);

-- Release lines and their support dates, from endoflife.date.
create table release_lines (
  tool_id text not null,
  name text not null,
  label text not null,
  released date,
  support_ends date,
  latest text,
  link text not null,
  primary key (tool_id, name)
);

-- Chance of exploitation in the next 30 days, for every scored CVE.
create table epss (
  cve text primary key,
  probability real not null,
  percentile real not null
);

-- CVEs that CISA lists as known to be exploited.
create table exploited (
  cve text primary key,
  added date not null,
  ransomware boolean not null
);

-- What people see. Built from the tables above, so it can always be rebuilt.
create table alerts (
  id text primary key,
  kind text not null check (kind in ('vulnerability', 'end-of-life', 'release')),
  title text not null,
  description text not null,
  cve text,
  severity text check (severity in ('critical', 'high', 'medium', 'low')),
  cvss_score real,
  cvss_vector text,
  weakness jsonb,
  publisher text,
  published date not null,
  links jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on alerts (published desc);
create index on alerts (cve);

create table alert_tools (
  alert_id text not null references alerts on delete cascade,
  tool_id text not null,
  affected jsonb not null,
  primary key (alert_id, tool_id)
);
create index on alert_tools (tool_id);
