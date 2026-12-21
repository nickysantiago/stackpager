import assert from "node:assert/strict";
import { test } from "node:test";
import { sources } from "../../collector/src/collect.ts";
import { sourceInfo } from "../../collector/src/source-info.ts";
import { allTools } from "../../frontend/src/lib/catalog.ts";
import { toolsForPackage, toolsForProduct, tools } from "../../collector/src/tools.ts";

test("every tool people can pick is in the collector's list, and no others", () => {
  assert.deepEqual(Object.keys(tools).sort(), allTools.map(({ id }) => id).sort());
});

test("products are matched by vendor and name together", () => {
  assert.deepEqual(toolsForProduct("n/a", "PostgreSQL"), ["postgresql"]);
  assert.deepEqual(toolsForProduct("OpenBSD", "OpenSSH"), ["openssh"]);
  assert.deepEqual(toolsForProduct("Rust Project", "Cargo"), ["rust"]);
  assert.deepEqual(toolsForProduct("Go standard library", "net/http"), ["go"]);
  assert.deepEqual(toolsForProduct("Microsoft", "Windows 11 Version 24H2"), ["windows"]);
  assert.deepEqual(toolsForProduct("Microsoft", "Windows Server 2025"), ["windows"]);
});

test("products that only sound alike are left out", () => {
  for (const [vendor, product] of [
    ["Ubiquiti Inc", "Express 7"],
    ["Adobe", "Content Credentials Rust SDK"],
    ["liangliangyy", "DjangoBlog"],
    ["Jenkins Project", "Jenkins GitLab Plugin"],
    ["0xJacky", "nginx-ui"],
    ["PostgreSQL", "psqlODBC"],
    ["Oracle Corporation", "MySQL Connectors"],
  ]) {
    assert.deepEqual(toolsForProduct(vendor, product), [], `${vendor} ${product}`);
  }
});

test("packages are matched within their ecosystem", () => {
  assert.deepEqual(toolsForPackage("npm", "next"), ["nextjs"]);
  assert.deepEqual(toolsForPackage("pip", "Django"), ["django"]);
  assert.deepEqual(toolsForPackage("pip", "next"), []);
  assert.deepEqual(toolsForPackage("actions", "tj-actions/changed-files"), ["github-actions"]);
});

test("the collector's API reports on exactly the sources that are collected", () => {
  assert.deepEqual(
    sources.map(({ name, label, every }) => ({ name, label, every })),
    Object.values(sourceInfo),
  );
  for (const [key, { name }] of Object.entries(sourceInfo)) assert.equal(name, key);
});
