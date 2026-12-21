-- One alert, and sources that were just checked, so the collector downloads nothing.
insert into sources (name, checked_at, succeeded_at)
select name, now(), now() from unnest(array['github', 'cve', 'exploited', 'epss', 'releases']) as name;

insert into advisories (source, id, cve, title, description, publisher, published, updated, links, affected)
values ('cve', 'CVE-2026-1', 'CVE-2026-1', 'Flaw 1', 'A flaw.', 'vendor', current_date, now(), '[]', '[]');

insert into alerts (id, kind, title, description, cve, published, links)
values ('cve-2026-1', 'vulnerability', 'Flaw 1', 'A flaw.', 'CVE-2026-1', current_date, '[]');

insert into alert_tools (alert_id, tool_id, affected) values ('cve-2026-1', 'postgresql', '{"versions": []}');
