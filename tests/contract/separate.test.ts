import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";

// Each side has its own image, so neither can use the other's files.

const repo = new URL("../../", import.meta.url);

for (const side of ["backend", "collector"]) {
  test(`${side} only imports its own files`, async () => {
    const src = new URL(`${side}/src/`, repo);
    const files = (await readdir(src, { recursive: true })).filter((file) => file.endsWith(".ts"));
    const found = await Promise.all(
      files.map(async (file) => {
        const url = new URL(file, src);
        const code = await readFile(url, "utf8");
        return [...code.matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]+)"/g)].map(([, path]) => new URL(path, url).href);
      }),
    );
    const imports = found.flat();
    // None at all would mean that this test stopped looking.
    assert.ok(imports.length > 3);
    assert.deepEqual(
      imports.filter((path) => !path.startsWith(src.href)),
      [],
    );
  });
}
