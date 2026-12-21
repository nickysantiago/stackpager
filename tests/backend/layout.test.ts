import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import { sources } from "../../backend/src/collector/collect.ts";
import { sourceInfo } from "../../backend/src/collector/source-info.ts";

// The API and the collector run in separate containers, so neither should
// depend on the other's code.

const src = new URL("../../backend/src/", import.meta.url);

/** Every import between two files of the backend, as [file, imported file]. */
async function imports() {
  const files = (await readdir(src, { recursive: true })).filter((file) => file.endsWith(".ts"));
  const found = await Promise.all(
    files.map(async (file) => {
      const url = new URL(file, src);
      const code = await readFile(url, "utf8");
      return [...code.matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]+)"/g)].map(([, path]) => [
        file,
        new URL(path!, url).href.slice(src.href.length),
      ]);
    }),
  );
  return found.flat() as [string, string][];
}

const folder = (file: string) => file.split("/")[0]!;

test("the API and the collector only share what's in shared", async () => {
  const all = await imports();
  // Both use shared code, so finding none would mean that this test stopped looking.
  for (const name of ["api", "collector"])
    assert.ok(all.some(([file, target]) => folder(file) === name && folder(target) === "shared"));
  const crossing = all.filter(([file, target]) => folder(target) !== folder(file) && folder(target) !== "shared");
  assert.deepEqual(crossing, []);
});

test("only what both of them use is shared", async () => {
  const all = await imports();
  for (const file of await readdir(new URL("shared/", src))) {
    const users = new Set(all.flatMap(([user, target]) => (target === `shared/${file}` ? [folder(user)] : [])));
    assert.deepEqual([...users].sort(), ["api", "collector"], file);
  }
});

test("the app's API has nothing to do with the database", async () => {
  for (const name of ["api", "shared"]) {
    for (const file of await readdir(new URL(`${name}/`, src))) {
      const code = await readFile(new URL(`${name}/${file}`, src), "utf8");
      assert.doesNotMatch(code, /"postgres"|DATABASE_URL|\bsql\b/, `${name}/${file}`);
    }
  }
});

test("the collector's API reports on exactly the sources that are collected", () => {
  assert.deepEqual(
    sources.map(({ name, label, every }) => ({ name, label, every })),
    Object.values(sourceInfo),
  );
  for (const [key, { name }] of Object.entries(sourceInfo)) assert.equal(name, key);
});
