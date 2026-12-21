import { readdir, readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import postgres from "postgres";

export type Sql = postgres.Sql;
/** The database, or a transaction on it. */
export type Queryable = postgres.ISql;

export function connect(url = process.env.DATABASE_URL): Sql {
  if (!url) throw new Error("DATABASE_URL is not set");
  // Dates without a time stay as text, so time zones can't shift them by a day.
  return postgres(url, {
    onnotice: () => {},
    types: { date: { to: 1082, from: [1082], serialize: (day: string) => day, parse: (day: string) => day } },
  });
}

const folder = new URL("../../migrations/", import.meta.url);
const listMigrations = async () => (await readdir(folder)).filter((file) => file.endsWith(".sql")).sort();

/** Runs each file in migrations/ once, in order. Safe to call from several processes at once. */
export async function migrate(sql: Sql) {
  const files = await listMigrations();
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(727001)`;
    await tx`create table if not exists migrations (name text primary key, applied_at timestamptz not null default now())`;
    const applied = new Set((await tx`select name from migrations`).map((row) => row.name));
    for (const file of files) {
      if (applied.has(file)) continue;
      await tx.unsafe(await readFile(new URL(file, folder), "utf8"));
      await tx`insert into migrations (name) values (${file})`;
    }
  });
}

/** Waits until another process has run every migration, for one that only reads. */
export async function waitForMigrations(sql: Sql) {
  const files = await listMigrations();
  for (;;) {
    const [row] = await sql`select to_regclass('migrations') is not null as started`;
    const applied = new Set(row!.started ? (await sql`select name from migrations`).map(({ name }) => name) : []);
    if (files.every((file) => applied.has(file))) return;
    await sleep(1_000);
  }
}
