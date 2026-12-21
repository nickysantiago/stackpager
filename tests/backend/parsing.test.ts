import assert from "node:assert/strict";
import { test } from "node:test";
import { parseVersionText } from "../../backend/src/collector/advisory.ts";
import { parseCveRecord } from "../../backend/src/collector/sources/cve-record.ts";
import { readableLabel, readReleaseLines } from "../../backend/src/collector/sources/endoflife.ts";
import { parseEpss } from "../../backend/src/collector/sources/exploitation.ts";
import { parseGithubAdvisory } from "../../backend/src/collector/sources/github.ts";
import { cveRecord, githubAdvisory, postgres } from "./helpers.ts";

test("reads version text", () => {
  const affected = true;
  assert.deepEqual(parseVersionText(">= 15.0.0, <= 15.5.28"), { affected, from: "15.0.0", through: "15.5.28" });
  assert.deepEqual(parseVersionText("< 2.2.13"), { affected, before: "2.2.13" });
  assert.deepEqual(parseVersionText("> 1.0, < 2.0"), { affected, after: "1.0", before: "2.0" });
  assert.deepEqual(parseVersionText("= 3.1.0"), { affected, from: "3.1.0", through: "3.1.0" });
  assert.deepEqual(parseVersionText("8.0.0-8.0.44"), { affected, from: "8.0.0", through: "8.0.44" });
  assert.deepEqual(parseVersionText("*"), { affected });
});

test("doesn't guess at version text it can't read", () => {
  for (const text of ["", "n/a", "unspecified", "all versions before 3", ">= 1.0, see advisory"]) {
    assert.equal(parseVersionText(text), null, text);
  }
});

test("reads a CVE record", () => {
  const advisory = parseCveRecord(
    cveRecord("CVE-2026-1", {
      title: "PostgreSQL leaks memory",
      affected: [postgres()],
      metrics: [{ cvssV3_1: { baseScore: 8.8, vectorString: "CVSS:3.1/AV:N" } }],
      problemTypes: [{ descriptions: [{ cweId: "CWE-190", description: "CWE-190 Integer Overflow" }] }],
      references: [
        { url: "https://www.postgresql.org/support/security/CVE-2026-1/", tags: ["vendor-advisory"] },
        { url: "javascript:alert(1)" },
        { url: "https://https://broken" },
      ],
    }),
  )!;
  assert.equal(advisory.title, "PostgreSQL leaks memory");
  assert.equal(advisory.severity, "high");
  assert.deepEqual(advisory.weakness, { id: "CWE-190", name: "Integer Overflow" });
  assert.deepEqual(advisory.affected, [
    {
      toolId: "postgresql",
      name: "PostgreSQL",
      versions: [{ affected: true, from: "18", before: "18.4" }],
      fixed: ["18.4"],
    },
  ]);
  assert.equal(advisory.links[0].kind, "advisory");
  assert.ok(
    advisory.links.every(({ url }) => url.startsWith("https://")),
    "only web links",
  );
});

test("a record without a title or score still works", () => {
  const advisory = parseCveRecord(cveRecord("CVE-2026-2", { affected: [postgres()] }))!;
  assert.equal(advisory.title, "A flaw");
  assert.equal(advisory.severity, null);
});

test("times without a zone are UTC", () => {
  const record = cveRecord("CVE-2026-3", { affected: [postgres()] }, { dateUpdated: "2026-12-01T10:00:00" });
  assert.equal(parseCveRecord(record)!.updated, "2026-12-01T10:00:00Z");
});

test("rejected records and other products are dropped", () => {
  assert.equal(parseCveRecord(cveRecord("CVE-2026-4", { affected: [postgres()] }, { state: "REJECTED" })), null);
  assert.equal(
    parseCveRecord(cveRecord("CVE-2026-5", { affected: [{ vendor: "Ubiquiti Inc", product: "Express 7" }] })),
    null,
  );
});

test("products listed as safe are not affected", () => {
  const rhel = (product: string, defaultStatus: string, versions: object[] = []) => ({
    vendor: "Red Hat",
    product,
    defaultStatus,
    versions,
  });
  const advisory = parseCveRecord(
    cveRecord("CVE-2026-6", {
      affected: [
        rhel("Red Hat Enterprise Linux 8", "unaffected"),
        rhel("Red Hat Enterprise Linux 9", "affected", [
          { version: "0:5.14.0-1.el9", lessThan: "*", status: "unaffected", versionType: "rpm" },
        ]),
        rhel("Red Hat Enterprise Linux 10", "affected"),
      ],
    }),
  )!;
  assert.deepEqual(
    advisory.affected.map(({ name }) => name),
    ["Red Hat Enterprise Linux 9", "Red Hat Enterprise Linux 10"],
  );
  assert.deepEqual(advisory.affected[0].fixed, ["0:5.14.0-1.el9"]);

  assert.equal(
    parseCveRecord(cveRecord("CVE-2026-7", { affected: [rhel("Red Hat Enterprise Linux 8", "unaffected")] })),
    null,
  );
});

test("keeps every package of an operating system, and knows when there is no fix yet", () => {
  const rhel = (packageName: string, versions: object[] = []) => ({
    vendor: "Red Hat",
    product: "Red Hat Enterprise Linux 9",
    packageName,
    defaultStatus: "affected",
    versions,
  });
  const fixed = [{ version: "0:5.14.0-1.el9", lessThan: "*", status: "unaffected", versionType: "rpm" }];
  const { affected } = parseCveRecord(
    cveRecord("CVE-2026-11", { affected: [rhel("kernel", fixed), rhel("kernel-rt")] }),
  )!;
  assert.deepEqual(
    affected.map((product) => [product.package, product.othersAffected, product.fixed]),
    [
      ["kernel", true, ["0:5.14.0-1.el9"]],
      ["kernel-rt", true, []],
    ],
  );
});

test("kernel records are read by release, not by commit", () => {
  const advisory = parseCveRecord(
    cveRecord("CVE-2026-8", {
      affected: [
        {
          vendor: "Linux",
          product: "Linux",
          defaultStatus: "unaffected",
          versions: [{ version: "1da177e4", lessThan: "65fb14cb", status: "affected", versionType: "git" }],
        },
        {
          vendor: "Linux",
          product: "Linux",
          defaultStatus: "affected",
          versions: [
            { version: "5.10", status: "affected" },
            { version: "0", lessThan: "5.10", status: "unaffected", versionType: "semver" },
            { version: "6.12.95", lessThanOrEqual: "6.12.*", status: "unaffected", versionType: "semver" },
          ],
        },
      ],
    }),
  )!;
  assert.deepEqual(advisory.affected, [
    {
      toolId: "linux",
      name: "Linux",
      othersAffected: true,
      versions: [
        { affected: true, from: "5.10", through: "5.10" },
        { affected: false, before: "5.10" },
        { affected: false, from: "6.12.95", through: "6.12.*" },
      ],
      fixed: ["6.12.95"],
    },
  ]);
});

test("one unreadable version makes the whole list unknown", () => {
  const versions = [
    { version: "18", lessThan: "18.4", status: "affected" },
    { version: "see advisory", status: "affected" },
  ];
  assert.deepEqual(
    parseCveRecord(cveRecord("CVE-2026-9", { affected: [postgres(versions)] }))!.affected[0].versions,
    [],
  );
});

test("uses products that CISA added when the publisher named none", () => {
  const record = cveRecord("CVE-2026-10", { affected: [{ vendor: "n/a", product: "n/a" }] }, {}, [
    { affected: [{ vendor: "openbsd", product: "openssh" }] },
  ]);
  assert.equal(parseCveRecord(record)!.affected[0].toolId, "openssh");
});

test("ignores products that CISA added when the publisher already listed versions", () => {
  const added = { affected: [{ vendor: "postgresql", product: "postgresql", defaultStatus: "affected" }] };
  const affected = (publisher: object) =>
    parseCveRecord(cveRecord("CVE-2026-11", { affected: [publisher] }, {}, [added]))!.affected;
  assert.deepEqual(
    affected(postgres()).map(({ fixed }) => fixed),
    [["18.4"]],
  );
  assert.equal(affected(postgres([{ version: "see advisory", status: "affected" }])).at(-1)!.othersAffected, true);
});

test("keeps every entry of a product that's listed once for each release line", () => {
  const entry = (from: string, lessThan: string) => postgres([{ version: from, lessThan, status: "affected" }]);
  const { affected } = parseCveRecord(
    cveRecord("CVE-2026-12", { affected: [entry("18", "18.4"), entry("17", "17.10"), entry("17", "17.10")] }),
  )!;
  assert.deepEqual(
    affected.map(({ fixed }) => fixed),
    [["18.4"], ["17.10"]],
  );
});

test("reads fixes that are listed together in one field", () => {
  const teamcity = (version: string) => ({
    vendor: "JetBrains",
    product: "TeamCity",
    versions: [{ version, lessThan: "2026.3, 2026.2.3, 2026.1.7", status: "affected", versionType: "semver" }],
  });
  const read = (version: string) =>
    parseCveRecord(cveRecord("CVE-2026-13", { affected: [teamcity(version)] }))!.affected[0];
  assert.deepEqual(read("0").fixed, ["2026.3", "2026.2.3", "2026.1.7"]);
  // With a start it's unclear which fix it goes with.
  assert.deepEqual(read("2025.1").versions, []);
});

test("reads a GitHub advisory", () => {
  const advisory = parseGithubAdvisory(githubAdvisory())!;
  assert.deepEqual(advisory.affected, [
    {
      toolId: "nextjs",
      name: "next",
      versions: [
        { affected: true, from: "15.0.0", through: "15.5.28" },
        { affected: true, from: "16.0.0", before: "16.4.5" },
      ],
      fixed: ["15.5.29", "16.4.5"],
    },
  ]);
  assert.equal(advisory.cvssScore, 6);
  assert.deepEqual(
    advisory.links.map(({ kind }) => kind),
    ["advisory", "patch", "other"],
  );
  assert.equal(parseGithubAdvisory(githubAdvisory({ withdrawn_at: "2026-12-01T00:00:00Z" })), null);
});

test("reads the EPSS file", () => {
  const csv = "#model_version:v2025.03.14,score_date:2026-12-18T12:00:00Z\ncve,epss,percentile\nCVE-2026-1,0.25,0.97\n";
  assert.deepEqual(parseEpss(csv), {
    date: "2026-12-18",
    scores: [{ cve: "CVE-2026-1", probability: 0.25, percentile: 0.97 }],
  });
  assert.throws(() => parseEpss("<html>Sorry</html>"));
});

test("a product missing from endoflife.date is an error, not silence", () => {
  assert.throws(() => readReleaseLines([]), /endoflife\.date has no product/);
});

test("gives releases the names people use", () => {
  assert.equal(readableLabel("PostgreSQL", "18"), "PostgreSQL 18");
  assert.equal(readableLabel("Apple macOS", "macOS 26 (Tahoe)"), "macOS 26 (Tahoe)");
  assert.equal(readableLabel("Microsoft Windows", "11 25H2 (W)"), "Windows 11 25H2 (Home and Pro)");
  assert.equal(readableLabel("Ubuntu", "22.04 (Upcoming ELS)"), "Ubuntu 22.04");
});
