/**
 * Sample details for each alert in alerts.ts, shown on its own page.
 *
 * Everything here is real and was collected on 2026-12-19: CVE records from
 * cve.org, exploit probability from FIRST's EPSS, known exploitation from CISA's
 * KEV catalog, and links that all worked on that day. None of it updates itself:
 * the backend should refresh it, EPSS daily.
 */

export type AlertLink = {
  kind: "advisory" | "article" | "patch" | "announcement";
  title: string;
  publisher: string;
  url: string;
};

export type CveRecord = {
  /** The organization that published the CVE. */
  assigner: string;
  /** ISO date, no time. */
  updated: string;
  /** CVSS vector string, version included. */
  vector: string;
  weakness: { id: string; name: string };
  /** Chance of exploitation in the next 30 days, and its rank among all scored CVEs. Both 0 to 1. */
  epss: { probability: number; percentile: number; date: string };
  /** Set when CISA lists the CVE as known to be exploited. */
  exploited?: { since: string; ransomware: boolean };
};

export type AlertDetails = {
  affected?: string[];
  fixed?: string[];
  /** Completes the sentence "This only affects you if:". */
  scope?: string;
  /** What to do when upgrading has to wait. */
  mitigation?: string;
  facts?: { label: string; value: string }[];
  /** For vulnerabilities, the text of the CVE record. */
  description: string;
  cve?: CveRecord;
  links: AlertLink[];
};

const details: Record<string, AlertDetails> = {
  "cve-2025-14847": {
    affected: [
      "8.2 before 8.2.3",
      "8.0 before 8.0.17",
      "7.0 before 7.0.28",
      "6.0 before 6.0.27",
      "5.0 before 5.0.32",
      "4.4 before 4.4.30",
      "Every 4.2, 4.0 and 3.6 release",
    ],
    fixed: ["8.2.3", "8.0.17", "7.0.28", "6.0.27", "5.0.32", "4.4.30"],
    mitigation: "Turn off zlib network compression until you can upgrade.",
    description: "Mismatched length fields in Zlib compressed protocol headers may allow a read of uninitialized heap memory by an unauthenticated client. This issue affects all MongoDB Server v7.0 prior to 7.0.28 versions, MongoDB Server v8.0 versions prior to 8.0.17, MongoDB Server v8.2 versions prior to 8.2.3, MongoDB Server v6.0 versions prior to 6.0.27, MongoDB Server v5.0 versions prior to 5.0.32, MongoDB Server v4.4 versions prior to 4.4.30, MongoDB Server v4.2 versions greater than or equal to 4.2.0, MongoDB Server v4.0 versions greater than or equal to 4.0.0, and MongoDB Server v3.6 versions greater than or equal to 3.6.0.",
    cve: {
      assigner: "MongoDB",
      updated: "2026-02-26",
      vector: "CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N",
      weakness: { id: "CWE-130", name: "Improper Handling of Length Parameter Inconsistency" },
      epss: { probability: 0.785, percentile: 0.996, date: "2026-12-18" },
      exploited: { since: "2025-12-29", ransomware: false },
    },
    links: [
      {
        kind: "advisory",
        title: "MongoDB issue SERVER-115508",
        publisher: "MongoDB",
        url: "https://jira.mongodb.org/browse/SERVER-115508",
      },
      {
        kind: "article",
        title: "MongoBleed: Critical MongoDB Vulnerability CVE-2025-14847",
        publisher: "Wiz",
        url: "https://www.wiz.io/blog/mongobleed-cve-2025-14847-exploited-in-the-wild-mongodb",
      },
      {
        kind: "article",
        title: "Exploited MongoBleed flaw leaks MongoDB secrets, 87K servers exposed",
        publisher: "BleepingComputer",
        url: "https://www.bleepingcomputer.com/news/security/exploited-mongobleed-flaw-leaks-mongodb-secrets-87k-servers-exposed/",
      },
      {
        kind: "article",
        title: "'Heartbleed of MongoDB' under active exploit",
        publisher: "The Register",
        url: "https://www.theregister.com/2025/12/30/mongodb_vuln_exploited_cve_2025_14847/",
      },
    ],
  },
  "cve-2025-55182": {
    affected: ["React Server Components 19.2.0", "19.1.0 and 19.1.1", "19.0.0"],
    fixed: ["19.2.1", "19.1.2", "19.0.1"],
    scope: "Your app uses React Server Components, directly or through a framework such as Next.js.",
    description: "A pre-authentication remote code execution vulnerability exists in React Server Components versions 19.0.0, 19.1.0, 19.1.1, and 19.2.0 including the following packages: react-server-dom-parcel, react-server-dom-turbopack, and react-server-dom-webpack. The vulnerable code unsafely deserializes payloads from HTTP requests to Server Function endpoints.",
    cve: {
      assigner: "Meta",
      updated: "2026-10-07",
      vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H",
      weakness: { id: "CWE-502", name: "Deserialization of Untrusted Data" },
      epss: { probability: 0.9973, percentile: 0.9995, date: "2026-12-18" },
      exploited: { since: "2025-12-05", ransomware: true },
    },
    links: [
      {
        kind: "advisory",
        title: "Critical Security Vulnerability in React Server Components",
        publisher: "React",
        url: "https://react.dev/blog/2025/12/03/critical-security-vulnerability-in-react-server-components",
      },
      {
        kind: "article",
        title: "React2Shell (CVE-2025-55182): Critical React Vulnerability",
        publisher: "Wiz",
        url: "https://www.wiz.io/blog/critical-vulnerability-in-react-cve-2025-55182",
      },
      {
        kind: "article",
        title: "China-nexus cyber threat groups rapidly exploit React2Shell vulnerability",
        publisher: "AWS",
        url: "https://aws.amazon.com/blogs/security/china-nexus-cyber-threat-groups-rapidly-exploit-react2shell-vulnerability-cve-2025-55182/",
      },
      {
        kind: "article",
        title: "Critical React2Shell flaw actively exploited in China-linked attacks",
        publisher: "BleepingComputer",
        url: "https://www.bleepingcomputer.com/news/security/react2shell-critical-flaw-actively-exploited-in-china-linked-attacks/",
      },
    ],
  },
  "cve-2025-66412": {
    affected: ["21.0 before 21.0.2", "20.x before 20.3.15", "19.x before 19.2.17", "18.2.14 and earlier"],
    fixed: ["21.0.2", "20.3.15", "19.2.17"],
    mitigation: "Don't bind untrusted data to SVG or MathML link attributes.",
    description: "Angular is a development platform for building mobile and desktop web applications using TypeScript/JavaScript and other languages. Prior to 21.0.2, 20.3.15, and 19.2.17, A Stored Cross-Site Scripting (XSS) vulnerability has been identified in the Angular Template Compiler. It occurs because the compiler's internal security schema is incomplete, allowing attackers to bypass Angular's built-in security sanitization. Specifically, the schema fails to classify certain URL-holding attributes (e.g., those that could contain javascript: URLs) as requiring strict URL security, enabling the injection of malicious scripts. This vulnerability is fixed in 21.0.2, 20.3.15, and 19.2.17.",
    cve: {
      assigner: "GitHub",
      updated: "2026-06-02",
      vector: "CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:A/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N",
      weakness: { id: "CWE-79", name: "Cross-site Scripting" },
      epss: { probability: 0.0038, percentile: 0.3431, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "Stored XSS Vulnerability via SVG Animation, SVG URL and MathML Attributes",
        publisher: "Angular",
        url: "https://github.com/angular/angular/security/advisories/GHSA-v4hv-rgfq-gp49",
      },
      {
        kind: "patch",
        title: "Fix: prevent XSS via SVG animation attributeName",
        publisher: "Angular",
        url: "https://github.com/angular/angular/commit/1c6b0704fb63d051fab8acff84d076abfbc4893a",
      },
    ],
  },
  "cve-2025-64459": {
    affected: ["5.2 before 5.2.8", "5.1 before 5.1.14", "4.2 before 4.2.26"],
    fixed: ["5.2.8", "5.1.14", "4.2.26"],
    mitigation: "Don't expand dictionaries that users control into filter(), exclude(), get() or Q().",
    description: "An issue was discovered in 5.1 before 5.1.14, 4.2 before 4.2.26, and 5.2 before 5.2.8.\nThe methods `QuerySet.filter()`, `QuerySet.exclude()`, and `QuerySet.get()`, and the class `Q()`, are subject to SQL injection when using a suitably crafted dictionary, with dictionary expansion, as the `_connector` argument.\nEarlier, unsupported Django series (such as 5.0.x, 4.1.x, and 3.2.x) were not evaluated and may also be affected.\nDjango would like to thank cyberstan for reporting this issue.",
    cve: {
      assigner: "Django Software Foundation",
      updated: "2026-02-26",
      vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N",
      weakness: { id: "CWE-89", name: "SQL Injection" },
      epss: { probability: 0.4149, percentile: 0.9874, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "Django security releases issued: 5.2.8, 5.1.14, and 4.2.26",
        publisher: "Django",
        url: "https://www.djangoproject.com/weblog/2025/nov/05/security-releases/",
      },
      {
        kind: "article",
        title: "Critical SQL Injection Vulnerability in Django (CVE-2025-64459)",
        publisher: "Endor Labs",
        url: "https://www.endorlabs.com/learn/critical-sql-injection-vulnerability-in-django-cve-2025-64459",
      },
    ],
  },
  "cve-2025-55315": {
    affected: [
      "ASP.NET Core 9.0 before 9.0.10",
      "ASP.NET Core 8.0 before 8.0.21",
      "ASP.NET Core 2.3 before 2.3.6",
    ],
    fixed: ["9.0.10", "8.0.21", "2.3.6"],
    description: "Inconsistent interpretation of http requests ('http request/response smuggling') in ASP.NET Core allows an authorized attacker to bypass a security feature over a network.",
    cve: {
      assigner: "Microsoft",
      updated: "2026-02-22",
      vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:L",
      weakness: { id: "CWE-444", name: "HTTP Request/Response Smuggling" },
      epss: { probability: 0.7138, percentile: 0.9943, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "ASP.NET Security Feature Bypass Vulnerability",
        publisher: "Microsoft",
        url: "https://msrc.microsoft.com/update-guide/vulnerability/CVE-2025-55315",
      },
      {
        kind: "article",
        title: "Understanding CVE-2025-55315: What CISOs, security engineers, and sysadmins should know",
        publisher: "Microsoft",
        url: "https://www.microsoft.com/en-us/msrc/blog/2025/10/understanding-cve-2025-55315",
      },
      {
        kind: "article",
        title: "Understanding the worst .NET vulnerability ever: request smuggling and CVE-2025-55315",
        publisher: "Andrew Lock",
        url: "https://andrewlock.net/understanding-the-worst-dotnet-vulnerability-request-smuggling-and-cve-2025-55315/",
      },
      {
        kind: "article",
        title: "Microsoft releases emergency patches for critical ASP.NET flaw",
        publisher: "BleepingComputer",
        url: "https://www.bleepingcomputer.com/news/microsoft/microsoft-releases-emergency-security-updates-for-critical-aspnet-flaw/",
      },
    ],
  },
  "cve-2025-49844": {
    affected: ["8.2.1 and earlier, every version with Lua scripting"],
    fixed: ["8.2.2", "8.0.4", "7.4.6", "7.2.11", "6.2.20"],
    mitigation: "Use an access control list to block the EVAL and EVALSHA commands.",
    description: "Redis is an open source, in-memory database that persists on disk. Versions 8.2.1 and below allow an authenticated user to use a specially crafted Lua script to manipulate the garbage collector, trigger a use-after-free and potentially lead to remote code execution. The problem exists in all versions of Redis with Lua scripting. This issue is fixed in version 8.2.2. To workaround this issue without patching the redis-server executable is to prevent users from executing Lua scripts. This can be done using ACL to restrict EVAL and EVALSHA commands.",
    cve: {
      assigner: "GitHub",
      updated: "2026-03-20",
      vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:H",
      weakness: { id: "CWE-416", name: "Use After Free" },
      epss: { probability: 0.8079, percentile: 0.9964, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "Lua Use-After-Free may lead to remote code execution",
        publisher: "Redis",
        url: "https://github.com/redis/redis/security/advisories/GHSA-4789-qfc9-5f9q",
      },
      {
        kind: "advisory",
        title: "Security Advisory: CVE-2025-49844",
        publisher: "Redis",
        url: "https://redis.io/blog/security-advisory-cve-2025-49844/",
      },
      {
        kind: "article",
        title: "Wiz Finds Critical Redis RCE Vulnerability: CVE-2025-49844",
        publisher: "Wiz",
        url: "https://www.wiz.io/blog/wiz-research-redis-rce-cve-2025-49844",
      },
      {
        kind: "article",
        title: "Redis warns of critical flaw impacting thousands of instances",
        publisher: "BleepingComputer",
        url: "https://www.bleepingcomputer.com/news/security/redis-warns-of-max-severity-flaw-impacting-thousands-of-instances/",
      },
    ],
  },
  "cve-2025-41249": {
    affected: ["Spring Framework 6.2 before 6.2.11", "6.1 before 6.1.23", "5.3 before 5.3.45"],
    fixed: ["6.2.11", "6.1.23", "5.3.45"],
    scope: "You use @EnableMethodSecurity with security annotations on methods in generic superclasses or interfaces.",
    description: "The Spring Framework annotation detection mechanism may not correctly resolve annotations on methods within type hierarchies with a parameterized super type with unbounded generics. This can be an issue if such annotations are used for authorization decisions.\nYour application may be affected by this if you are using Spring Security's @EnableMethodSecurity feature.\nYou are not affected by this if you are not using @EnableMethodSecurity or if you do not use security annotations on methods in generic superclasses or generic interfaces.\nThis CVE is published in conjunction with CVE-2025-41248 https://spring.io/security/cve-2025-41248 .",
    cve: {
      assigner: "VMware",
      updated: "2025-09-16",
      vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N",
      weakness: { id: "CWE-285", name: "Improper Authorization" },
      epss: { probability: 0.0051, percentile: 0.4501, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "Spring Framework Annotation Detection Vulnerability",
        publisher: "Spring",
        url: "https://spring.io/security/cve-2025-41249",
      },
    ],
  },
  "cve-2025-43300": {
    affected: ["macOS Sequoia before 15.6.1", "macOS Sonoma before 14.7.8", "macOS Ventura before 13.7.8"],
    fixed: ["15.6.1", "14.7.8", "13.7.8"],
    description: "An out-of-bounds write issue was addressed with improved bounds checking. This issue is fixed in iOS 15.8.5 and iPadOS 15.8.5, iOS 16.7.12 and iPadOS 16.7.12, iOS 18.6.2 and iPadOS 18.6.2, iPadOS 17.7.10, macOS Sequoia 15.6.1, macOS Sonoma 14.7.8, macOS Ventura 13.7.8. Processing a malicious image file may result in memory corruption. Apple is aware of a report that this issue may have been exploited in an extremely sophisticated attack against specific targeted individuals.",
    cve: {
      assigner: "Apple",
      updated: "2026-04-02",
      vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H",
      weakness: { id: "CWE-787", name: "Out-of-bounds Write" },
      epss: { probability: 0.6562, percentile: 0.9929, date: "2026-12-18" },
      exploited: { since: "2025-08-21", ransomware: false },
    },
    links: [
      {
        kind: "advisory",
        title: "About the security content of macOS Sequoia 15.6.1",
        publisher: "Apple",
        url: "https://support.apple.com/en-us/124927",
      },
      {
        kind: "article",
        title: "Apple fixes new zero-day flaw exploited in targeted attacks",
        publisher: "BleepingComputer",
        url: "https://www.bleepingcomputer.com/news/apple/apple-emergency-updates-fix-new-actively-exploited-zero-day/",
      },
      {
        kind: "article",
        title: "Apple backports patch to older kit after 0-day exploitation",
        publisher: "The Register",
        url: "https://www.theregister.com/2025/09/16/apple_0day_spy_attacks/",
      },
    ],
  },
  "cve-2025-32463": {
    affected: ["sudo 1.9.14 to 1.9.17"],
    fixed: ["1.9.17p1"],
    description: "Sudo before 1.9.17p1 allows local users to obtain root access because /etc/nsswitch.conf from a user-controlled directory is used with the --chroot option.",
    cve: {
      assigner: "MITRE",
      updated: "2026-02-26",
      vector: "CVSS:3.1/AV:L/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H",
      weakness: { id: "CWE-829", name: "Inclusion of Functionality from Untrusted Control Sphere" },
      epss: { probability: 0.5381, percentile: 0.9904, date: "2026-12-18" },
      exploited: { since: "2025-09-29", ransomware: false },
    },
    links: [
      {
        kind: "advisory",
        title: "Local Privilege Escalation via chroot option",
        publisher: "Sudo",
        url: "https://www.sudo.ws/security/advisories/chroot_bug/",
      },
      {
        kind: "article",
        title: "Sudo chroot elevation of privilege",
        publisher: "Stratascale",
        url: "https://www.stratascale.com/resource/cve-2025-32463-sudo-chroot-elevation-of-privilege/",
      },
      {
        kind: "article",
        title: "CISA warns of critical Linux Sudo flaw exploited in attacks",
        publisher: "BleepingComputer",
        url: "https://www.bleepingcomputer.com/news/security/cisa-warns-of-critical-linux-sudo-flaw-exploited-in-attacks/",
      },
    ],
  },
  "cve-2025-47275": {
    affected: ["Auth0-PHP 8.0.0-BETA1 up to 8.14.0", "The Laravel, Symfony and WordPress SDKs built on it"],
    fixed: ["8.14.0"],
    scope: "Your app stores sessions with CookieStore.",
    description: "Auth0-PHP provides the PHP SDK for Auth0 Authentication and Management APIs. Starting in version 8.0.0-BETA1 and prior to version 8.14.0, session cookies of applications using the Auth0-PHP SDK configured with CookieStore have authentication tags that can be brute forced, which may result in unauthorized access. Certain pre-conditions are required to be vulnerable to this issue: Applications using the Auth0-PHP SDK, or the Auth0/symfony, Auth0/laravel-auth0, and Auth0/wordpress SDKs that rely on the Auth0-PHP SDK; and session storage configured with CookieStore. Upgrade Auth0/Auth0-PHP to v8.14.0 to receive a patch. As an additional precautionary measure, rotating cookie encryption keys is recommended. Note that once updated, any previous session cookies will be rejected.",
    cve: {
      assigner: "GitHub",
      updated: "2025-05-22",
      vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N",
      weakness: { id: "CWE-287", name: "Improper Authentication" },
      epss: { probability: 0.0056, percentile: 0.4813, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "Brute Force Authentication Tags of CookieStore Sessions in Auth0-PHP SDK",
        publisher: "Auth0",
        url: "https://github.com/auth0/auth0-PHP/security/advisories/GHSA-g98g-r7gf-2r25",
      },
      {
        kind: "advisory",
        title: "Okta security advisory for CVE-2025-47275",
        publisher: "Okta",
        url: "https://trust.okta.com/security-advisories/brute-force-authentication-tags-of-cookiestore-sessions-auth0-php-sdk-cve-2025-47275",
      },
    ],
  },
  "cve-2025-47278": {
    affected: ["3.1.0"],
    fixed: ["3.1.1"],
    scope: "You rotate keys with SECRET_KEY_FALLBACKS.",
    description: "Flask is a web server gateway interface (WSGI) web application framework. In Flask 3.1.0, the way fallback key configuration was handled resulted in the last fallback key being used for signing, rather than the current signing key. Signing is provided by the `itsdangerous` library. A list of keys can be passed, and it expects the last (top) key in the list to be the most recent key, and uses that for signing. Flask was incorrectly constructing that list in reverse, passing the signing key first. Sites that have opted-in to use key rotation by setting `SECRET_KEY_FALLBACKS` care likely to unexpectedly be signing their sessions with stale keys, and their transition to fresher keys will be impeded. Sessions are still signed, so this would not cause any sort of data integrity loss. Version 3.1.1 contains a patch for the issue.",
    cve: {
      assigner: "GitHub",
      updated: "2025-05-13",
      vector: "CVSS:4.0/AV:L/AC:L/AT:P/PR:H/UI:N/VC:N/VI:N/VA:L/SC:N/SI:N/SA:N",
      weakness: { id: "CWE-683", name: "Function Call With Incorrect Order of Arguments" },
      epss: { probability: 0.0019, percentile: 0.0941, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "Fallback key is used instead of current signing key",
        publisher: "Flask",
        url: "https://github.com/pallets/flask/security/advisories/GHSA-4grg-w6v8-c28g",
      },
      {
        kind: "patch",
        title: "Flask 3.1.1 release",
        publisher: "Flask",
        url: "https://github.com/pallets/flask/releases/tag/3.1.1",
      },
    ],
  },
  "cve-2025-32388": {
    affected: ["SvelteKit 2.0.0 up to 2.20.6"],
    fixed: ["2.20.6"],
    scope: "A server load function loops over every entry in url.searchParams.",
    description: "SvelteKit is a framework for rapidly developing robust, performant web applications using Svelte. Prior to 2.20.6 , unsanitized search param names cause XSS vulnerability. You are affected if you iterate over all entries of event.url.searchParams inside a server load function. Attackers can exploit it by crafting a malicious URL and getting a user to click a link with said URL. This vulnerability is fixed in 2.20.6.",
    cve: {
      assigner: "GitHub",
      updated: "2025-04-16",
      vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:L/I:L/A:N",
      weakness: { id: "CWE-79", name: "Cross-site Scripting" },
      epss: { probability: 0.0031, percentile: 0.2576, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "XSS via tracked search_params",
        publisher: "SvelteKit",
        url: "https://github.com/sveltejs/kit/security/advisories/GHSA-6q87-84jw-cjhp",
      },
      {
        kind: "patch",
        title: "SvelteKit 2.20.6 release",
        publisher: "SvelteKit",
        url: "https://github.com/sveltejs/kit/releases/tag/%40sveltejs%2Fkit%402.20.6",
      },
    ],
  },
  "cve-2025-29824": {
    affected: ["Windows 10 and 11", "Windows Server 2008 to 2025"],
    fixed: ["April 2025 security updates"],
    description: "Use after free in Windows Common Log File System Driver allows an authorized attacker to elevate privileges locally.",
    cve: {
      assigner: "Microsoft",
      updated: "2026-08-10",
      vector: "CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H",
      weakness: { id: "CWE-416", name: "Use After Free" },
      epss: { probability: 0.1925, percentile: 0.9747, date: "2026-12-18" },
      exploited: { since: "2025-04-08", ransomware: true },
    },
    links: [
      {
        kind: "advisory",
        title: "Windows Common Log File System Driver Elevation of Privilege Vulnerability",
        publisher: "Microsoft",
        url: "https://msrc.microsoft.com/update-guide/vulnerability/CVE-2025-29824",
      },
      {
        kind: "article",
        title: "Exploitation of CLFS zero-day leads to ransomware activity",
        publisher: "Microsoft",
        url: "https://www.microsoft.com/en-us/security/blog/2025/04/08/exploitation-of-clfs-zero-day-leads-to-ransomware-activity/",
      },
      {
        kind: "article",
        title: "Microsoft: Windows CLFS zero-day exploited by ransomware gang",
        publisher: "BleepingComputer",
        url: "https://www.bleepingcomputer.com/news/security/microsoft-windows-clfs-zero-day-exploited-by-ransomware-gang/",
      },
    ],
  },
  "cve-2025-1974": {
    affected: ["ingress-nginx 1.12.0", "1.11.4 and earlier"],
    fixed: ["1.12.1", "1.11.5"],
    scope: "Your cluster runs the ingress-nginx controller.",
    mitigation: "Turn off the validating admission controller in ingress-nginx.",
    description: "A security issue was discovered in Kubernetes where under certain conditions, an unauthenticated attacker with access to the pod network can achieve arbitrary code execution in the context of the ingress-nginx controller. This can lead to disclosure of Secrets accessible to the controller. (Note that in the default installation, the controller can access all Secrets cluster-wide.)",
    cve: {
      assigner: "Kubernetes",
      updated: "2026-02-26",
      vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
      weakness: { id: "CWE-653", name: "Improper Isolation or Compartmentalization" },
      epss: { probability: 0.9922, percentile: 0.9994, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "Ingress-nginx CVE-2025-1974: What You Need to Know",
        publisher: "Kubernetes",
        url: "https://kubernetes.io/blog/2025/03/24/ingress-nginx-cve-2025-1974/",
      },
      {
        kind: "article",
        title: "CVE-2025-1974: The IngressNightmare in Kubernetes",
        publisher: "Wiz",
        url: "https://www.wiz.io/blog/ingress-nginx-kubernetes-vulnerabilities",
      },
      {
        kind: "article",
        title: "Critical Ingress NGINX Controller Vulnerability Allows RCE Without Authentication",
        publisher: "The Hacker News",
        url: "https://thehackernews.com/2025/03/critical-ingress-nginx-controller.html",
      },
    ],
  },
  "cve-2025-29927": {
    affected: ["15.0 before 15.2.3", "14.0 before 14.2.25", "13.0 before 13.5.9", "11.1.4 up to 12.3.5"],
    fixed: ["15.2.3", "14.2.25", "13.5.9", "12.3.5"],
    scope: "You host Next.js yourself and check authorization in middleware.",
    mitigation: "Block outside requests that carry the x-middleware-subrequest header.",
    description: "Next.js is a React framework for building full-stack web applications. Starting in version 1.11.4 and prior to versions 12.3.5, 13.5.9, 14.2.25, and 15.2.3, it is possible to bypass authorization checks within a Next.js application, if the authorization check occurs in middleware. If patching to a safe version is infeasible, it is recommend that you prevent external user requests which contain the x-middleware-subrequest header from reaching your Next.js application. This vulnerability is fixed in 12.3.5, 13.5.9, 14.2.25, and 15.2.3.",
    cve: {
      assigner: "GitHub",
      updated: "2026-12-17",
      vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N",
      weakness: { id: "CWE-285", name: "Improper Authorization" },
      epss: { probability: 0.9948, percentile: 0.9994, date: "2026-12-18" },
      exploited: { since: "2026-12-16", ransomware: false },
    },
    links: [
      {
        kind: "advisory",
        title: "Authorization Bypass in Next.js Middleware",
        publisher: "Next.js",
        url: "https://github.com/vercel/next.js/security/advisories/GHSA-f82v-jwr5-mffw",
      },
      {
        kind: "article",
        title: "Postmortem on Next.js Middleware bypass",
        publisher: "Vercel",
        url: "https://vercel.com/blog/postmortem-on-next-js-middleware-bypass",
      },
      {
        kind: "article",
        title: "Critical flaw in Next.js lets hackers bypass authorization",
        publisher: "BleepingComputer",
        url: "https://www.bleepingcomputer.com/news/security/critical-flaw-in-nextjs-lets-hackers-bypass-authorization/",
      },
    ],
  },
  "cve-2025-30066": {
    affected: ["Tags v1 to v45.0.7, on March 14 and 15, 2025"],
    fixed: ["v46.0.1"],
    scope: "A workflow ran the action by tag on those days. Pins to a full commit hash were generally safe.",
    description: "tj-actions changed-files before 46 allows remote attackers to discover secrets by reading actions logs. (The tags v1 through v45.0.7 were affected on 2025-03-14 and 2025-03-15 because they were modified by a threat actor to point at commit 0e58ed8, which contained malicious updateFeatures code.)",
    cve: {
      assigner: "MITRE",
      updated: "2026-02-26",
      vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:N/A:N",
      weakness: { id: "CWE-506", name: "Embedded Malicious Code" },
      epss: { probability: 0.7457, percentile: 0.9951, date: "2026-12-18" },
      exploited: { since: "2025-03-18", ransomware: false },
    },
    links: [
      {
        kind: "advisory",
        title: "Supply Chain Compromise of Third-Party tj-actions/changed-files",
        publisher: "CISA",
        url: "https://www.cisa.gov/news-events/alerts/2025/03/18/supply-chain-compromise-third-party-tj-actionschanged-files-cve-2025-30066-and-reviewdogaction",
      },
      {
        kind: "article",
        title: "tj-actions/changed-files action is compromised",
        publisher: "StepSecurity",
        url: "https://www.stepsecurity.io/blog/harden-runner-detection-tj-actions-changed-files-action-is-compromised",
      },
      {
        kind: "article",
        title: "GitHub Action tj-actions/changed-files supply chain attack",
        publisher: "Wiz",
        url: "https://www.wiz.io/blog/github-action-tj-actions-changed-files-supply-chain-attack-cve-2025-30066",
      },
      {
        kind: "article",
        title: "GitHub Action Compromise Puts CI/CD Secrets at Risk in Over 23,000 Repositories",
        publisher: "The Hacker News",
        url: "https://thehackernews.com/2025/03/github-action-compromise-puts-cicd.html",
      },
    ],
  },
  "cve-2025-27610": {
    affected: ["Rack 3.1 before 3.1.12", "Rack 3.0 before 3.0.14", "Rack before 2.2.13"],
    fixed: ["3.1.12", "3.0.14", "2.2.13"],
    scope: "Your app serves files through Rack::Static.",
    mitigation: "Stop using Rack::Static, or point root: at a folder that only holds public files.",
    description: "Rack provides an interface for developing web applications in Ruby. Prior to versions 2.2.13, 3.0.14, and 3.1.12, `Rack::Static` can serve files under the specified `root:` even if `urls:` are provided, which may expose other files under the specified `root:` unexpectedly. The vulnerability occurs because `Rack::Static` does not properly sanitize user-supplied paths before serving files. Specifically, encoded path traversal sequences are not correctly validated, allowing attackers to access files outside the designated static file directory. By exploiting this vulnerability, an attacker can gain access to all files under the specified `root:` directory, provided they are able to determine then path of the file. Versions 2.2.13, 3.0.14, and 3.1.12 contain a patch for the issue. Other mitigations include removing usage of `Rack::Static`, or ensuring that `root:` points at a directory path which only contains files which should be accessed publicly. It is likely that a CDN or similar static file server would also mitigate the issue.",
    cve: {
      assigner: "GitHub",
      updated: "2025-11-03",
      vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N",
      weakness: { id: "CWE-23", name: "Relative Path Traversal" },
      epss: { probability: 0.0115, percentile: 0.6851, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "Local file inclusion in Rack::Static",
        publisher: "Rack",
        url: "https://github.com/rack/rack/security/advisories/GHSA-7wqh-767x-r66v",
      },
      {
        kind: "patch",
        title: "Fix: use a fully resolved file path",
        publisher: "Rack",
        url: "https://github.com/rack/rack/commit/50caab74fa01ee8f5dbdee7bb2782126d20c6583",
      },
    ],
  },
  "cve-2025-1094": {
    affected: ["17 before 17.3", "16 before 16.7", "15 before 15.11", "14 before 14.16", "13.18 and earlier"],
    fixed: ["17.3", "16.7", "15.11", "14.16", "13.19"],
    scope: "Text escaped with libpq's quoting functions is passed on to psql.",
    description: "Improper neutralization of quoting syntax in PostgreSQL libpq functions PQescapeLiteral(), PQescapeIdentifier(), PQescapeString(), and PQescapeStringConn() allows a database input provider to achieve SQL injection in certain usage patterns. Specifically, SQL injection requires the application to use the function result to construct input to psql, the PostgreSQL interactive terminal. Similarly, improper neutralization of quoting syntax in PostgreSQL command line utility programs allows a source of command line arguments to achieve SQL injection when client_encoding is BIG5 and server_encoding is one of EUC_TW or MULE_INTERNAL. Versions before PostgreSQL 17.3, 16.7, 15.11, 14.16, and 13.19 are affected.",
    cve: {
      assigner: "PostgreSQL",
      updated: "2026-11-03",
      vector: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H",
      weakness: { id: "CWE-149", name: "Improper Neutralization of Quoting Syntax" },
      epss: { probability: 0.8536, percentile: 0.9972, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "CVE-2025-1094: PostgreSQL quoting APIs miss neutralizing quoting syntax",
        publisher: "PostgreSQL",
        url: "https://www.postgresql.org/support/security/CVE-2025-1094/",
      },
      {
        kind: "article",
        title: "CVE-2025-1094: PostgreSQL psql SQL injection (FIXED)",
        publisher: "Rapid7",
        url: "https://www.rapid7.com/blog/post/2025/02/13/cve-2025-1094-postgresql-psql-sql-injection-fixed/",
      },
      {
        kind: "article",
        title: "PostgreSQL flaw exploited as zero-day in BeyondTrust breach",
        publisher: "BleepingComputer",
        url: "https://www.bleepingcomputer.com/news/security/postgresql-flaw-exploited-as-zero-day-in-beyondtrust-breach/",
      },
    ],
  },
  "cve-2025-23083": {
    affected: ["Node.js 23, 22 and 20 before the January 2025 releases"],
    fixed: ["23.6.1", "22.13.1", "20.18.2"],
    scope: "You run Node.js with the --permission flag.",
    description: "With the aid of the diagnostics_channel utility, an event can be hooked into whenever a worker thread is created. This is not limited only to workers but also exposes internal workers, where an instance of them can be fetched, and its constructor can be grabbed and reinstated for malicious usage.\nThis vulnerability affects Permission Model users (--permission) on Node.js v20, v22, and v23.",
    cve: {
      assigner: "HackerOne",
      updated: "2026-02-26",
      vector: "CVSS:3.0/AV:L/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N",
      weakness: { id: "CWE-284", name: "Improper Access Control" },
      epss: { probability: 0.0042, percentile: 0.3835, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "Tuesday, January 21, 2025 Security Releases",
        publisher: "Node.js",
        url: "https://nodejs.org/en/blog/vulnerability/january-2025-security-releases",
      },
    ],
  },
  "cve-2024-8698": {
    affected: ["25.0.5 and earlier"],
    fixed: ["25.0.6", "24.0.8", "22.0.13"],
    scope: "You use SAML with Keycloak.",
    description: "A flaw exists in the SAML signature validation method within the Keycloak XMLSignatureUtil class. The method incorrectly determines whether a SAML signature is for the full document or only for specific assertions based on the position of the signature in the XML document, rather than the Reference element used to specify the signed element. This flaw allows attackers to create crafted responses that can bypass the validation, potentially leading to privilege escalation or impersonation attacks.",
    cve: {
      assigner: "Red Hat",
      updated: "2026-08-04",
      vector: "CVSS:3.1/AV:N/AC:H/PR:L/UI:N/S:C/C:H/I:L/A:L",
      weakness: { id: "CWE-347", name: "Improper Verification of Cryptographic Signature" },
      epss: { probability: 0.0203, percentile: 0.8208, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "Keycloak advisory for CVE-2024-8698",
        publisher: "Red Hat",
        url: "https://access.redhat.com/security/cve/cve-2024-8698",
      },
      {
        kind: "advisory",
        title: "CVE-2024-8698 in the GitHub Advisory Database",
        publisher: "GitHub",
        url: "https://github.com/advisories/GHSA-xgfv-xpx8-qhcr",
      },
    ],
  },
  "cve-2024-6678": {
    affected: ["17.3 before 17.3.2", "17.2 before 17.2.5", "8.14 up to 17.1.7"],
    fixed: ["17.3.2", "17.2.5", "17.1.7"],
    description: "An issue was discovered in GitLab CE/EE affecting all versions starting from 8.14 prior to 17.1.7, starting from 17.2 prior to 17.2.5, and starting from 17.3 prior to 17.3.2, which allows an attacker to trigger a pipeline as an arbitrary user under certain circumstances.",
    cve: {
      assigner: "GitLab",
      updated: "2024-09-13",
      vector: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:H",
      weakness: { id: "CWE-290", name: "Authentication Bypass by Spoofing" },
      epss: { probability: 0.0199, percentile: 0.8172, date: "2026-12-18" },
    },
    links: [
      {
        kind: "advisory",
        title: "GitLab Critical Patch Release: 17.3.2, 17.2.5, 17.1.7",
        publisher: "GitLab",
        url: "https://docs.gitlab.com/releases/patches/patch-release-gitlab-17-3-2-released/",
      },
      {
        kind: "article",
        title: "GitLab warns of critical pipeline execution vulnerability",
        publisher: "BleepingComputer",
        url: "https://www.bleepingcomputer.com/news/security/gitlab-warns-of-critical-pipeline-execution-vulnerability/",
      },
      {
        kind: "article",
        title: "GitLab Updates Resolve Critical Pipeline Execution Vulnerability",
        publisher: "SecurityWeek",
        url: "https://www.securityweek.com/gitlab-updates-resolve-critical-pipeline-execution-vulnerability/",
      },
    ],
  },
  "cve-2024-23897": {
    affected: ["2.441 and earlier", "LTS 2.426.2 and earlier"],
    fixed: ["2.442", "LTS 2.426.3"],
    mitigation: "Turn off access to the Jenkins CLI.",
    description: "Jenkins 2.441 and earlier, LTS 2.426.2 and earlier does not disable a feature of its CLI command parser that replaces an '@' character followed by a file path in an argument with the file's contents, allowing unauthenticated attackers to read arbitrary files on the Jenkins controller file system.",
    cve: {
      assigner: "Jenkins",
      updated: "2025-10-21",
      vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
      weakness: { id: "CWE-27", name: "Path Traversal: 'dir/../../filename'" },
      epss: { probability: 1.0, percentile: 1.0, date: "2026-12-18" },
      exploited: { since: "2024-08-19", ransomware: true },
    },
    links: [
      {
        kind: "advisory",
        title: "Jenkins Security Advisory 2024-01-24",
        publisher: "Jenkins",
        url: "https://www.jenkins.io/security/advisory/2024-01-24/",
      },
      {
        kind: "article",
        title: "Excessive Expansion: Uncovering Critical Security Vulnerabilities in Jenkins",
        publisher: "Sonar",
        url: "https://www.sonarsource.com/blog/excessive-expansion-uncovering-critical-security-vulnerabilities-in-jenkins/",
      },
      {
        kind: "article",
        title: "CISA warns of Jenkins RCE bug exploited in ransomware attacks",
        publisher: "BleepingComputer",
        url: "https://www.bleepingcomputer.com/news/security/cisa-warns-of-jenkins-rce-bug-exploited-in-ransomware-attacks/",
      },
    ],
  },
  "django-6-0": {
    facts: [
      { label: "Released", value: "Dec 3, 2025" },
      { label: "Python versions", value: "3.12, 3.13 and 3.14" },
      { label: "Long-term release", value: "5.2" },
    ],
    description: "New in this release: built-in Content Security Policy support, template partials and a background tasks framework. Email now uses Python's modern email API.",
    links: [
      {
        kind: "announcement",
        title: "Django 6.0 released",
        publisher: "Django",
        url: "https://www.djangoproject.com/weblog/2025/dec/03/django-60-released/",
      },
      {
        kind: "announcement",
        title: "Django 6.0 release notes",
        publisher: "Django",
        url: "https://docs.djangoproject.com/en/6.0/releases/6.0/",
      },
    ],
  },
  "postgresql-13-eol": {
    facts: [
      { label: "Support ended", value: "Nov 13, 2025" },
      { label: "Final release", value: "13.23" },
      { label: "First released", value: "Sep 24, 2020" },
    ],
    description: "PostgreSQL supports each major version for five years. Version 13 keeps running, but any vulnerability found from now on stays unpatched.",
    links: [
      {
        kind: "announcement",
        title: "PostgreSQL 18.1, 17.7, 16.11, 15.15, 14.20, and 13.23 Released!",
        publisher: "PostgreSQL",
        url: "https://www.postgresql.org/about/news/postgresql-181-177-1611-1515-1420-and-1323-released-3171/",
      },
      {
        kind: "announcement",
        title: "Versioning policy and support dates",
        publisher: "PostgreSQL",
        url: "https://www.postgresql.org/support/versioning/",
      },
    ],
  },
  "dotnet-10": {
    facts: [
      { label: "Released", value: "Nov 11, 2025" },
      { label: "Support type", value: "Long-term support" },
      { label: "Supported until", value: "Nov 14, 2028" },
    ],
    description: "As a long-term support release, .NET 10 gets fixes for three years. .NET 8 and .NET 9 both reached the end of support on November 10, 2026.",
    links: [
      {
        kind: "announcement",
        title: "Announcing .NET 10",
        publisher: "Microsoft",
        url: "https://devblogs.microsoft.com/dotnet/announcing-dotnet-10/",
      },
      {
        kind: "announcement",
        title: ".NET support policy and dates",
        publisher: "Microsoft",
        url: "https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core",
      },
    ],
  },
  "windows-10-eol": {
    facts: [
      { label: "Support ended", value: "Oct 14, 2025" },
      { label: "Extended updates until", value: "Oct 12, 2027" },
    ],
    description: "Windows 10 PCs keep working, but Microsoft no longer provides software updates, security fixes or technical help. The Extended Security Updates program covers PCs that can't move to Windows 11 yet.",
    links: [
      {
        kind: "announcement",
        title: "End of support for Windows 10",
        publisher: "Microsoft",
        url: "https://www.microsoft.com/en-us/windows/end-of-support",
      },
      {
        kind: "announcement",
        title: "Windows 10 Extended Security Updates",
        publisher: "Microsoft",
        url: "https://www.microsoft.com/en-us/windows/extended-security-updates",
      },
    ],
  },
  "postgresql-18": {
    facts: [{ label: "Released", value: "Sep 25, 2025" }, { label: "Supported until", value: "Nov 14, 2030" }],
    description: "The main change is a new asynchronous I/O system that speeds up reads. It also adds uuidv7() for IDs that sort by time, and makes pg_upgrade faster on databases with many objects.",
    links: [
      {
        kind: "announcement",
        title: "PostgreSQL 18 Released!",
        publisher: "PostgreSQL",
        url: "https://www.postgresql.org/about/news/postgresql-18-released-3142/",
      },
      {
        kind: "announcement",
        title: "PostgreSQL 18 release notes",
        publisher: "PostgreSQL",
        url: "https://www.postgresql.org/docs/18/release-18.html",
      },
    ],
  },
  "shai-hulud": {
    facts: [
      { label: "First seen", value: "Sep 14, 2025" },
      { label: "Packages affected", value: "More than 500" },
    ],
    description: "Known as Shai-Hulud, the worm looks for GitHub tokens and cloud API keys on infected machines, then uses stolen npm tokens to publish itself in more packages. CISA advises pinning npm dependencies to versions published before September 16, 2025, and rotating all developer credentials.",
    links: [
      {
        kind: "advisory",
        title: "Widespread Supply Chain Compromise Impacting npm Ecosystem",
        publisher: "CISA",
        url: "https://www.cisa.gov/news-events/alerts/2025/09/23/widespread-supply-chain-compromise-impacting-npm-ecosystem",
      },
      {
        kind: "article",
        title: "Self-Replicating Worm Hits 180+ Software Packages",
        publisher: "Krebs on Security",
        url: "https://krebsonsecurity.com/2025/09/self-replicating-worm-hits-180-software-packages/",
      },
      {
        kind: "article",
        title: "Self-propagating supply chain attack hits 187 npm packages",
        publisher: "BleepingComputer",
        url: "https://www.bleepingcomputer.com/news/security/self-propagating-supply-chain-attack-hits-187-npm-packages/",
      },
    ],
  },
  "nodejs-18-eol": {
    facts: [{ label: "Support ended", value: "Apr 30, 2025" }],
    description: "Version 18 keeps running, but any vulnerability found from now on stays unpatched.",
    links: [
      {
        kind: "announcement",
        title: "Node.js releases and support dates",
        publisher: "Node.js",
        url: "https://nodejs.org/en/about/previous-releases",
      },
      {
        kind: "announcement",
        title: "What end-of-life means for Node.js",
        publisher: "Node.js",
        url: "https://nodejs.org/en/about/eol",
      },
    ],
  },
};

export function getAlertDetails(id: string): AlertDetails | undefined {
  return Object.hasOwn(details, id) ? details[id] : undefined;
}
