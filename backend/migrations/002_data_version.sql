-- One number that goes up whenever an alert changes, in the same transaction.
-- Whoever keeps copies of alerts can tell from it when they're out of date.
create table data_version (
  version integer not null,
  -- Makes a second row impossible.
  only_row boolean primary key default true check (only_row)
);
insert into data_version (version) values (1);
