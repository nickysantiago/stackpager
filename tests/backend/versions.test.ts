import assert from "node:assert/strict";
import { test } from "node:test";
import type { AffectedProduct, VersionRange } from "../../backend/src/collector/advisory.ts";
import { tools, toolVersions } from "../../backend/src/collector/tools.ts";
import { checkVersion, compareVersions, describeFix, parseVersion } from "../../backend/src/collector/versions.ts";
import { allTools } from "../../frontend/src/lib/catalog.ts";

type Product = Omit<AffectedProduct, "toolId">;
const range = (from: string | undefined, before: string): VersionRange => ({
  affected: true,
  ...(from && { from }),
  before,
});
const product = (name: string, versions: VersionRange[], rest: Partial<Product> = {}): Product => ({
  name,
  versions,
  fixed: versions.flatMap(({ affected, before }) => (affected && before ? [before] : [])),
  ...rest,
});

/** Checks several versions at once: { "18.3": "yes", "18.4": "no" }. */
function check(toolId: string, products: Product[], expected: Record<string, string>) {
  for (const [version, answer] of Object.entries(expected))
    assert.equal(checkVersion(toolId, version, products), answer, `${toolId} ${version}`);
}

test("puts versions in order", () => {
  const order = [
    "6.0a1",
    "6.0rc1",
    "6.0",
    "6.0.1",
    "16.1.0-canary.3",
    "16.1.0-canary.12",
    "16.1.0-rc.1",
    "16.1.0",
    "16.10.0",
  ];
  for (let i = 1; i < order.length; i++) {
    assert.ok(
      compareVersions(parseVersion(order[i - 1])!, parseVersion(order[i])!) < 0,
      `${order[i - 1]} < ${order[i]}`,
    );
  }
  for (const [a, b] of [
    ["v1.2.0", "1.2"],
    ["5.2.25.RELEASE", "5.2.25"],
    ["PostgreSQL 18.3", "18.3"],
    ["6.17.0-41-generic", "6.17"],
  ]) {
    assert.equal(compareVersions(parseVersion(a)!, parseVersion(b)!), 0, `${a} = ${b}`);
  }
  // Go marks the first possible pre-release this way.
  assert.ok(compareVersions(parseVersion("1.26.0-0")!, parseVersion("1.26.0")!) < 0);
  assert.equal(parseVersion("latest"), null);
});

test("compares each release line with its own fix", () => {
  const postgres = [product("PostgreSQL", [range("18", "18.4"), range("17", "17.10")])];
  check("postgresql", postgres, {
    "18.3": "yes",
    "18.4": "no",
    "17.9": "yes",
    "17.10": "no",
    "16.1": "no",
    "PostgreSQL 18.3 (Debian)": "yes",
  });
});

test("a line without the rest of the version can't be told", () => {
  const postgres = [product("PostgreSQL", [range("18", "18.4"), range("17", "17.10")])];
  check("postgresql", postgres, { "18": "unknown", "16": "no", "": "unknown", newest: "unknown" });
  check("postgresql", [product("PostgreSQL", [{ affected: true, from: "18", through: "18.*" }])], { "18": "yes" });
  check("linux", [product("Linux", [range("6.1", "6.12.95")])], { "6.12": "unknown", "6.6": "yes", "6.18": "no" });
});

test("knows when a fix also went into an older line", () => {
  const nginx = [product("NGINX Open Source", [range("1.13.10", "1.31.2"), range("1.30.0", "1.30.3")])];
  check("nginx", nginx, {
    "1.30.2": "yes",
    "1.30.3": "no",
    "1.30.4": "no",
    "1.31.1": "yes",
    "1.31.2": "no",
    "1.28.0": "yes",
  });

  const macos = [product("macOS", [range(undefined, "14.8.3"), range(undefined, "15.7.3"), range(undefined, "26.2")])];
  check("macos", macos, {
    "15.7.2": "yes",
    "15.7.3": "no",
    "15.8": "no",
    "14.8.2": "yes",
    "14.8.3": "no",
    "26.1": "yes",
    "26.2": "no",
    "13.7": "yes",
  });

  // 19.2 and 19.5 are different lines, so the fix in one says nothing about the other.
  check("gitlab-ci", [product("GitLab", [range(undefined, "19.5.2"), range("19.2", "19.3")])], {
    "19.5.0": "yes",
    "19.5.2": "no",
  });
});

test("reads the kernel's way of listing what is not affected", () => {
  const safe = (from: string | undefined, rest: Partial<VersionRange>): VersionRange => ({
    affected: false,
    ...(from && { from }),
    ...rest,
  });
  const linux = [
    product(
      "Linux",
      [
        { affected: true, from: "5.10", through: "5.10" },
        safe(undefined, { before: "5.10" }),
        safe("6.12.95", { through: "6.12.*" }),
        safe("7.3", {}),
      ],
      {
        othersAffected: true,
        fixed: ["6.12.95", "7.3"],
      },
    ),
  ];
  check("linux", linux, {
    "5.4.1": "no",
    "5.10.3": "yes",
    "6.12.94": "yes",
    "6.12.95": "no",
    "6.12.200": "no",
    "6.17.0-41-generic": "yes",
    "7.3": "no",
    "7.4.1": "no",
  });
  assert.equal(describeFix("linux", "6.12.94", linux), "Upgrade to 6.12.95");
  assert.equal(describeFix("linux", "6.17.0", linux), "Upgrade to 7.3");
  // Never suggest going back to an older line.
  const notYet = [
    product("Linux", [safe("7.2.10", { through: "7.2.*" })], { othersAffected: true, fixed: ["7.2.10"] }),
  ];
  check("linux", notYet, { "7.3.9": "yes" });
  assert.match(describeFix("linux", "7.3.9", notYet), /^No fixed version is listed yet/);
});

test("any of several entries for a product is enough", () => {
  const go = [product("net/http", [range(undefined, "1.26.12")]), product("net/http", [range("1.27.0-0", "1.27.5")])];
  check("go", go, { "1.26.11": "yes", "1.26.12": "no", "1.27.4": "yes", "1.27.5": "no", "go1.27.4": "yes" });
});

test("doesn't compare versions of something else", () => {
  const spring = [product("org.springframework:spring-web", [range("6.2.0", "6.2.11")])];
  check("spring-boot", spring, { "3.5.1": "unknown" });
  assert.equal(describeFix("spring-boot", "3.5.1", spring), "Upgrade spring-web to 6.2.11");
  // Docker's own version decides, even if a part of it is listed too.
  const docker = [
    product("Docker Engine", [range(undefined, "29.10.1")]),
    product("BuildKit", [range(undefined, "0.31.2")]),
  ];
  check("docker", docker, { "29.10.0": "yes", "29.10.1": "no" });
});

test("never says no when it can't read the source", () => {
  check("postgresql", [product("PostgreSQL", [])], { "18.4": "unknown" });
  check("postgresql", [product("PostgreSQL", [range("18", "see advisory")])], { "18.4": "unknown" });
  check("postgresql", [product("PostgreSQL", [range("18", "18.4")]), product("PostgreSQL", [])], {
    "18.4": "unknown",
    "18.3": "yes",
  });
});

test("Windows goes by name, and by build if there is one", () => {
  const windows = [
    product("Windows 11 Version 24H2", [range("10.0.26100.0", "10.0.26100.9612")]),
    product("Windows Server 2025 (Server Core installation)", [range("10.0.26100.0", "10.0.26100.32230")]),
    product("Windows Server 2012 R2", [range("6.3.9600.0", "6.3.9600.22968")]),
  ];
  check("windows", windows, {
    "11 24H2": "unknown",
    "Windows 11 Pro, version 24H2": "unknown",
    "11": "unknown",
    "11 23H2": "no",
    "10 22H2": "no",
    "Server 2022": "no",
    "2025": "unknown",
    "11 24H2 (26100.9611)": "yes",
    "11 24H2 (26100.9612)": "no",
    "Server 2025 10.0.26100.9612": "yes",
    "Server 2012 R2 9600.22968": "no",
  });
  const ended = [product("Windows 11 24H2 (Home and Pro)", [], { othersAffected: true })];
  check("windows", ended, { "11 24H2": "yes", "11 25H2": "no" });
});

test("SQL Server and Red Hat go by name too", () => {
  const sql = [
    product("Microsoft SQL Server 2022 for x64-based Systems (CU28)", [range("16.0.4003.1", "16.0.4335.5")]),
  ];
  check("sql-server", sql, { "2022": "unknown", "2019": "no", "2022 16.0.4330.1": "yes", "16.0.4335.5": "no" });

  const fix: VersionRange[] = [{ affected: false, from: "0:5.14.0-1.el9" }];
  const rhel = [
    product("Red Hat Enterprise Linux 9", fix, { package: "kernel", othersAffected: true, fixed: ["0:5.14.0-1.el9"] }),
    product("Red Hat Enterprise Linux 9", [], { package: "kernel-rt", othersAffected: true }),
  ];
  // Stackpager doesn't know which packages are installed.
  check("rhel", rhel, { "9": "unknown", "9.6": "unknown", "8": "no", "10.1": "no" });
  assert.equal(describeFix("rhel", "9", rhel), "Update kernel");
});

test("says what to upgrade to", () => {
  const postgres = [product("PostgreSQL", [range("18", "18.4"), range("17", "17.10"), range("16", "16.14")])];
  assert.equal(describeFix("postgresql", "", postgres), "Upgrade to 18.4, 17.10, or 16.14");
  assert.equal(describeFix("postgresql", "17.2", postgres), "Upgrade to 17.10");
  assert.equal(describeFix("postgresql", "15.1", postgres), "Upgrade to 16.14");
  assert.equal(
    describeFix("mysql", "8.0.40", [product("MySQL Server", [{ affected: true, from: "8.0.0", through: "8.0.44" }])]),
    "Upgrade to a version after 8.0.44",
  );
  assert.match(describeFix("postgresql", "18.3", [product("PostgreSQL", [])]), /^No fixed version is listed yet/);
  assert.equal(
    describeFix("windows", "11 24H2", [product("Windows 11 Version 24H2", [range("10.0.26100.0", "10.0.26100.9612")])]),
    "Install the latest security updates",
  );
});

test("the catalog asks for a version exactly where the backend can use one", () => {
  assert.deepEqual(
    allTools
      .filter(({ version }) => version)
      .map(({ id }) => id)
      .sort(),
    Object.keys(toolVersions).sort(),
  );
  for (const { id, version } of allTools) {
    const scheme = toolVersions[id];
    if (!version || scheme === "named") continue;
    assert.equal(parseVersion(version)!.numbers.length, scheme.depth ?? 3, `${id}: the example is a full version`);
  }
});

test("the catalog says which tools aren't watched", () => {
  const unwatched = Object.entries(tools).filter(
    ([, { packages, products, endoflife }]) => !packages && !products && !endoflife,
  );
  assert.deepEqual(
    allTools
      .filter(({ coverage }) => coverage === "none")
      .map(({ id }) => id)
      .sort(),
    unwatched.map(([id]) => id).sort(),
  );
});

test("tells OpenSSH patch levels apart", () => {
  const openssh = [product("OpenSSH", [range(undefined, "10.6p2")])];
  check("openssh", openssh, { "9.9p1": "yes", "10.6p1": "yes", "10.6p2": "no", "10.7": "no", "10.6": "unknown" });
  assert.equal(describeFix("openssh", "10.6p1", openssh), "Upgrade to 10.6p2");
  assert.equal(describeFix("openssh", "10.6", openssh), "Upgrade to 10.6p2");
  // A whole version includes its patch levels.
  check("openssh", [product("OpenSSH", [{ affected: true, through: "10.5" }])], { "10.5p1": "yes", "10.6p1": "no" });
  check("openssh", [product("OpenSSH", [range(undefined, "10.6")])], { "10.5p1": "yes", "10.6p1": "no", "10.6": "no" });
});

test("names products the way people do", () => {
  const action = (toolId: string, ...products: Product[]) => describeFix(toolId, "", products);
  assert.equal(
    action(
      "docker",
      product("github.com/containerd/containerd/v2", [range("2.3", "2.3.2")]),
      product("github.com/containerd/containerd", [range(undefined, "1.7.33")]),
    ),
    "Upgrade containerd to 2.3.2 or 1.7.33",
  );
  assert.equal(
    action("spring-boot", product("org.springframework:spring-web", [range("7", "7.0.8")])),
    "Upgrade spring-web to 7.0.8",
  );
  assert.equal(
    action("github-actions", product("someone/some-action", [range(undefined, "1.2.0")])),
    "If you use someone/some-action, upgrade it to 1.2.0",
  );
  assert.equal(
    action(
      "keycloak",
      product("Red Hat build of Keycloak 26.4", [], { fixed: ["26.4-30"] }),
      product("Red Hat Build of Keycloak 26.6", [], { fixed: ["26.6.8-2"] }),
    ),
    "Install the latest update of Red Hat Build of Keycloak",
  );
});
