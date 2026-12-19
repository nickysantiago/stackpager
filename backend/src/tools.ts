/** Package ecosystems, as GitHub Advisories names them. */
export type Ecosystem = "npm" | "pip" | "maven" | "nuget" | "rubygems" | "composer" | "go" | "actions";

export type ToolSources = {
  /** Packages to follow in GitHub Advisories. "*" follows the whole ecosystem. */
  packages?: Partial<Record<Ecosystem, string[]>>;
  /**
   * [vendor, product] in the CVE list, in lowercase. A trailing * matches any
   * ending. Vendors choose these names freely, so check real records before
   * adding one, and always match both: "Express 7" is a Ubiquiti product.
   */
  products?: [vendor: string, product: string][];
  /** Product id on endoflife.date. */
  endoflife?: string;
};

const aspnetRuntimes = [
  "linux-x64",
  "linux-arm64",
  "linux-musl-x64",
  "linux-musl-arm64",
  "win-x64",
  "win-arm64",
  "osx-x64",
  "osx-arm64",
];

/**
 * What to follow for each tool in frontend/src/lib/catalog.ts. Every tool is
 * listed, even when nothing public covers it, so gaps are a decision and not an
 * oversight. Changing this list makes the collector load everything again.
 */
export const tools: Record<string, ToolSources> = {
  // Frontend
  "vanilla-web": {}, // HTML, CSS and JavaScript have no vendor. Browsers would be tools of their own.
  react: {
    packages: {
      npm: ["react", "react-dom", "react-server-dom-webpack", "react-server-dom-turbopack", "react-server-dom-parcel"],
    },
    products: [
      ["meta", "react"],
      ["meta", "react-server-dom-*"],
      ["facebook", "react"],
    ],
    endoflife: "react",
  },
  nextjs: {
    packages: { npm: ["next"] },
    products: [
      ["vercel", "next.js"],
      ["vercel", "next"],
    ],
    endoflife: "nextjs",
  },
  vue: {
    packages: {
      npm: [
        "vue",
        "@vue/compiler-core",
        "@vue/compiler-dom",
        "@vue/compiler-sfc",
        "@vue/runtime-dom",
        "@vue/server-renderer",
      ],
    },
    products: [
      ["vuejs", "core"],
      ["vuejs", "vue"],
    ],
    endoflife: "vue",
  },
  nuxt: {
    packages: {
      npm: [
        "nuxt",
        "@nuxt/kit",
        "@nuxt/nitro-server",
        "@nuxt/vite-builder",
        "@nuxt/webpack-builder",
        "@nuxt/rspack-builder",
      ],
    },
    products: [
      ["nuxt", "nuxt"],
      ["nuxt", "nitro-server"],
      ["nuxt", "vite-builder"],
      ["@nuxt", "nitro-server"],
    ],
    endoflife: "nuxt",
  },
  svelte: {
    packages: {
      npm: [
        "svelte",
        "devalue",
        "@sveltejs/kit",
        "@sveltejs/adapter-node",
        "@sveltejs/adapter-static",
        "@sveltejs/adapter-vercel",
        "@sveltejs/adapter-netlify",
        "@sveltejs/adapter-cloudflare",
      ],
    },
    products: [
      ["sveltejs", "svelte"],
      ["sveltejs", "kit"],
      ["sveltejs", "devalue"],
      ["sveltejs", "adapter-*"],
      ["@sveltejs", "*"],
    ],
    endoflife: "svelte",
  },
  angular: {
    packages: {
      npm: [
        "@angular/core",
        "@angular/common",
        "@angular/compiler",
        "@angular/router",
        "@angular/platform-browser",
        "@angular/platform-server",
        "@angular/service-worker",
        "@angular/ssr",
        "@angular/cli",
      ],
    },
    products: [
      ["angular", "angular"],
      ["angular", "angular-cli"],
      ["@angular", "*"],
      ["@angular/", "*"],
    ],
    endoflife: "angular",
  },
  astro: {
    packages: { npm: ["astro", "@astrojs/node", "@astrojs/vercel", "@astrojs/netlify", "@astrojs/cloudflare"] },
    products: [
      ["withastro", "astro"],
      ["withastro", "@astrojs/*"],
    ],
  },

  // Backend
  "spring-boot": {
    packages: {
      maven: [
        "org.springframework.boot:spring-boot",
        "org.springframework.boot:spring-boot-autoconfigure",
        "org.springframework.boot:spring-boot-actuator",
        "org.springframework.boot:spring-boot-actuator-autoconfigure",
        "org.springframework:spring-core",
        "org.springframework:spring-beans",
        "org.springframework:spring-context",
        "org.springframework:spring-expression",
        "org.springframework:spring-web",
        "org.springframework:spring-webmvc",
        "org.springframework:spring-webflux",
        "org.springframework:spring-websocket",
        "org.springframework.security:spring-security-core",
        "org.springframework.security:spring-security-config",
        "org.springframework.security:spring-security-web",
        "org.springframework.security:spring-security-crypto",
      ],
    },
    products: ["spring", "vmware"].flatMap((vendor): [string, string][] => [
      [vendor, "spring boot"],
      [vendor, "spring framework"],
      [vendor, "spring security"],
    ]),
    endoflife: "spring-boot",
  },
  aspnet: {
    packages: {
      nuget: aspnetRuntimes.flatMap((runtime) => [
        `Microsoft.AspNetCore.App.Runtime.${runtime}`,
        `Microsoft.NETCore.App.Runtime.${runtime}`,
      ]),
    },
    products: [
      ["microsoft", ".net 8*"],
      ["microsoft", ".net 9*"],
      ["microsoft", ".net 1*"],
      ["microsoft", "asp.net core*"],
    ],
    endoflife: "dotnet",
  },
  flask: {
    packages: { pip: ["flask", "werkzeug", "jinja2"] },
    products: [
      ["pallets", "flask"],
      ["pallets", "werkzeug"],
      ["pallets", "jinja"],
    ],
  },
  fastapi: {
    packages: { pip: ["fastapi", "starlette"] },
    products: [
      ["fastapi", "fastapi"],
      ["kludex", "starlette"],
      ["encode", "starlette"],
    ],
  },
  django: {
    packages: { pip: ["django"] },
    products: [
      ["djangoproject", "django"],
      ["django", "django"],
    ],
    endoflife: "django",
  },
  rails: {
    packages: {
      rubygems: [
        "rails",
        "railties",
        "actionpack",
        "actionview",
        "actionmailer",
        "actionmailbox",
        "actioncable",
        "actiontext",
        "activerecord",
        "activemodel",
        "activesupport",
        "activestorage",
        "activejob",
        "rails-html-sanitizer",
        "rack",
      ],
    },
    products: [
      ["rails", "*"],
      ["rubyonrails", "*"],
      ["rack", "rack"],
    ],
    endoflife: "rails",
  },
  nodejs: {
    products: [
      ["nodejs", "node"],
      ["node.js", "node.js"],
    ],
    endoflife: "nodejs",
  },
  express: {
    packages: { npm: ["express", "body-parser", "cookie", "path-to-regexp", "qs", "send", "serve-static"] },
    products: [["expressjs", "express"]],
    endoflife: "express",
  },
  nestjs: {
    packages: {
      npm: [
        "@nestjs/core",
        "@nestjs/common",
        "@nestjs/platform-express",
        "@nestjs/platform-fastify",
        "@nestjs/microservices",
        "@nestjs/websockets",
      ],
    },
    products: [["nestjs", "nest"]],
    endoflife: "nestjs",
  },
  laravel: {
    packages: { composer: ["laravel/framework"] },
    products: [["laravel", "framework"]],
    endoflife: "laravel",
  },
  go: {
    products: [
      ["go standard library", "*"],
      ["go toolchain", "*"],
    ],
    endoflife: "go",
  },
  rust: {
    products: [
      ["rust-lang", "*"],
      ["rust project", "*"],
      ["rust", "rust"],
      ["rust", "cargo"],
    ],
    endoflife: "rust",
  },

  // Database
  postgresql: {
    products: [
      ["n/a", "postgresql"],
      ["postgresql", "postgresql"],
    ],
    endoflife: "postgresql",
  },
  mysql: { products: [["oracle corporation", "mysql server"]], endoflife: "mysql" },
  mariadb: {
    products: [
      ["mariadb", "server"],
      ["mariadb", "mariadb"],
      ["mariadb", "mariadb server"],
    ],
    endoflife: "mariadb",
  },
  mongodb: {
    products: [
      ["mongodb", "mongodb server"],
      ["mongodb inc", "mongodb server"],
      ["mongodb inc.", "mongodb server"],
    ],
    endoflife: "mongodb",
  },
  redis: { products: [["redis", "redis"]], endoflife: "redis" },
  sqlite: { products: [["sqlite", "sqlite"]], endoflife: "sqlite" },
  "sql-server": { products: [["microsoft", "microsoft sql server *"]], endoflife: "mssqlserver" },
  elasticsearch: { products: [["elastic", "elasticsearch"]], endoflife: "elasticsearch" },

  // Auth. Mostly hosted services, whose own flaws rarely get a CVE. These follow their client libraries.
  auth0: {
    packages: {
      npm: [
        "auth0",
        "auth0-js",
        "auth0-lock",
        "@auth0/nextjs-auth0",
        "@auth0/auth0-react",
        "@auth0/auth0-spa-js",
        "express-openid-connect",
      ],
      composer: ["auth0/auth0-php", "auth0/login", "auth0/symfony", "auth0/wordpress"],
      pip: ["auth0-python"],
    },
    products: [["auth0", "*"]],
  },
  cognito: { packages: { npm: ["amazon-cognito-identity-js", "@aws-amplify/auth"] } },
  "entra-id": {
    products: [
      ["microsoft", "microsoft entra*"],
      ["microsoft", "azure entra*"],
      ["microsoft", "azure active directory*"],
      ["microsoft", "entra*"],
    ],
  },
  okta: {
    packages: { npm: ["@okta/okta-auth-js", "@okta/okta-react", "@okta/oidc-middleware"] },
    products: [["okta", "*"]],
  },
  "firebase-auth": {
    packages: { npm: ["firebase", "firebase-admin", "@firebase/auth"] },
    products: [["google cloud", "identity platform and firebase authentication"]],
  },
  "supabase-auth": {
    packages: { npm: ["@supabase/auth-js", "@supabase/ssr", "@supabase/supabase-js"] },
    products: [["supabase", "auth"]],
  },
  clerk: {
    packages: {
      npm: [
        "@clerk/nextjs",
        "@clerk/backend",
        "@clerk/clerk-js",
        "@clerk/clerk-react",
        "@clerk/shared",
        "@clerk/express",
        "@clerk/astro",
        "@clerk/nuxt",
      ],
    },
    products: [
      ["clerk", "*"],
      ["@clerk", "*"],
    ],
  },
  keycloak: {
    packages: {
      maven: [
        "org.keycloak:keycloak-core",
        "org.keycloak:keycloak-services",
        "org.keycloak:keycloak-server-spi-private",
        "org.keycloak:keycloak-saml-core",
        "org.keycloak:keycloak-quarkus-server",
        "org.keycloak:keycloak-model-jpa",
      ],
    },
    products: [
      ["keycloak", "keycloak"],
      ["", "keycloak"],
      ["red hat", "red hat build of keycloak*"],
    ],
    endoflife: "keycloak",
  },

  // CI/CD
  "github-actions": { packages: { actions: ["*"] } },
  "gitlab-ci": {
    products: [
      ["gitlab", "gitlab"],
      ["gitlab", "gitlab runner"],
    ],
    endoflife: "gitlab",
  },
  circleci: {},
  jenkins: {
    packages: { maven: ["org.jenkins-ci.main:jenkins-core"] },
    products: [["jenkins project", "jenkins"]],
    endoflife: "jenkins",
  },
  bitbucket: {},
  teamcity: { products: [["jetbrains", "teamcity"]] },
  "argo-cd": {
    packages: {
      go: ["github.com/argoproj/argo-cd", "github.com/argoproj/argo-cd/v2", "github.com/argoproj/argo-cd/v3"],
    },
    products: [
      ["argoproj", "argo-cd"],
      ["argoproj", "argo cd"],
      ["argo project", "argo cd"],
    ],
    endoflife: "argo-cd",
  },

  // Operating system
  linux: { products: [["linux", "linux"]], endoflife: "linux" },
  windows: {
    products: [
      ["microsoft", "windows 1*"],
      ["microsoft", "windows server *"],
    ],
    endoflife: "windows",
  },
  macos: { products: [["apple", "macos*"]], endoflife: "macos" },
  // Distributions publish most fixes in their own feeds, which are not collected yet.
  ubuntu: {
    products: [
      ["canonical", "ubuntu*"],
      ["ubuntu", "*"],
    ],
    endoflife: "ubuntu",
  },
  debian: {
    products: [
      ["debian", "apt"],
      ["debian", "dpkg"],
    ],
    endoflife: "debian",
  },
  // With the number, because "Red Hat Enterprise Linux AI" is something else.
  rhel: {
    products: ["1", "6", "7", "8", "9"].map((major): [string, string] => [
      "red hat",
      `red hat enterprise linux ${major}*`,
    ]),
    endoflife: "rhel",
  },
  alpine: { products: [["alpine linux", "*"]], endoflife: "alpine-linux" },

  // Infrastructure
  docker: {
    packages: {
      go: [
        "github.com/docker/docker",
        "github.com/moby/moby",
        "github.com/moby/moby/v2",
        "github.com/moby/buildkit",
        "github.com/opencontainers/runc",
        "github.com/containerd/containerd",
        "github.com/containerd/containerd/v2",
      ],
    },
    products: [
      ["docker", "docker desktop"],
      ["docker", "docker engine"],
      ["moby", "moby"],
      ["moby", "buildkit"],
      ["opencontainers", "runc"],
      ["containerd", "containerd"],
    ],
    endoflife: "docker-engine",
  },
  kubernetes: {
    packages: { go: ["k8s.io/kubernetes", "k8s.io/ingress-nginx"] },
    products: [
      ["kubernetes", "kubernetes"],
      ["kubernetes", "kube*"],
      ["kubernetes", "ingress-nginx"],
    ],
    endoflife: "kubernetes",
  },
  nginx: {
    products: [
      ["f5", "nginx open source"],
      ["f5", "nginx plus"],
    ],
    endoflife: "nginx",
  },
  apache: { products: [["apache software foundation", "apache http server"]], endoflife: "apache-http-server" },
  openssh: { products: [["openbsd", "openssh"]] },
  terraform: {
    packages: { go: ["github.com/hashicorp/terraform"] },
    products: [["hashicorp", "terraform"]],
    endoflife: "terraform",
  },
  cloudflare: {
    packages: { npm: ["wrangler", "miniflare"] },
    products: [
      ["cloudflare", "cloudflared*"],
      ["cloudflare", "warp*"],
    ],
  },
};

export type NumberedVersions = {
  /** Packages and products with the same version numbers as the tool. Leave it out if they all do. */
  names?: string[];
  /** How many numbers a full version has. Anything shorter, like "18", means the whole line. Default: 3 */
  depth?: number;
  /** How many numbers stay the same within a line that gets fixes of its own. Default: all but the last */
  line?: number;
};

/**
 * How to compare the version of each tool with the ones in a record. "named"
 * tools have a separate product for each version. Tools that aren't here are
 * hosted services, or have no version. Must match `version` in the frontend's catalog.
 */
export const toolVersions: Record<string, NumberedVersions | "named"> = {
  react: {},
  nextjs: {},
  vue: {},
  nuxt: {},
  svelte: { names: ["svelte"] },
  angular: {
    names: [
      "angular",
      "@angular/core",
      "@angular/common",
      "@angular/compiler",
      "@angular/router",
      "@angular/platform-*",
      "@angular/service-worker",
    ],
  },
  astro: { names: ["astro"] },
  "spring-boot": { names: ["spring boot", "org.springframework.boot:*"] },
  aspnet: {},
  flask: { names: ["flask"] },
  fastapi: { names: ["fastapi"] },
  django: {},
  rails: { names: ["rails", "railties", "action*", "active*"] },
  nodejs: {},
  express: { names: ["express"] },
  nestjs: {},
  laravel: {},
  go: {},
  rust: {},
  postgresql: { depth: 2 },
  mysql: {},
  mariadb: {},
  mongodb: {},
  redis: {},
  sqlite: {},
  "sql-server": "named",
  elasticsearch: {},
  keycloak: { names: ["keycloak", "org.keycloak:*"] },
  "gitlab-ci": { names: ["gitlab"] },
  jenkins: { depth: 2 },
  teamcity: { depth: 2 },
  "argo-cd": {},
  linux: {},
  windows: "named",
  // Fixes for macOS 15 go into 15.7.3, then 15.8, so the line is the first number.
  macos: { depth: 2, line: 1 },
  ubuntu: "named",
  debian: "named",
  rhel: "named",
  alpine: "named",
  docker: { names: ["docker engine", "moby", "github.com/docker/docker", "github.com/moby/moby"] },
  kubernetes: { names: ["kubernetes", "k8s.io/kubernetes", "kube-*"] },
  nginx: { names: ["nginx open source"] },
  apache: {},
  openssh: { depth: 2 },
  terraform: {},
};

/** Changes whenever the list of tools does, which tells collectors to load everything again. */
export const toolsVersion = JSON.stringify(tools);

const exactProducts = new Map<string, Set<string>>();
const productPrefixes: { vendor: string; prefix: string; toolId: string }[] = [];
const packageTools = new Map<string, string[]>();

for (const [toolId, { packages = {}, products = [] }] of Object.entries(tools)) {
  for (const [vendor, product] of products) {
    if (product.endsWith("*")) {
      productPrefixes.push({ vendor, prefix: product.slice(0, -1), toolId });
    } else {
      const key = `${vendor}\n${product}`;
      exactProducts.set(key, (exactProducts.get(key) ?? new Set()).add(toolId));
    }
  }
  for (const [ecosystem, names] of Object.entries(packages)) {
    for (const name of names) {
      const key = `${ecosystem}\n${name.toLowerCase()}`;
      packageTools.set(key, [...(packageTools.get(key) ?? []), toolId]);
    }
  }
}

export function toolsForProduct(vendor: string, product: string): string[] {
  const [v, p] = [vendor.trim().toLowerCase(), product.trim().toLowerCase()];
  const found = new Set(exactProducts.get(`${v}\n${p}`));
  for (const { vendor: wanted, prefix, toolId } of productPrefixes) {
    if (v === wanted && p.startsWith(prefix)) found.add(toolId);
  }
  return [...found];
}

export function toolsForPackage(ecosystem: string, name: string): string[] {
  return [
    ...(packageTools.get(`${ecosystem}\n${name.toLowerCase()}`) ?? []),
    ...(packageTools.get(`${ecosystem}\n*`) ?? []),
  ];
}

/** Every followed package, by ecosystem. */
export function packagesByEcosystem(): Map<Ecosystem, string[]> {
  const result = new Map<Ecosystem, string[]>();
  for (const { packages = {} } of Object.values(tools)) {
    for (const [ecosystem, names] of Object.entries(packages) as [Ecosystem, string[]][]) {
      result.set(ecosystem, [...new Set([...(result.get(ecosystem) ?? []), ...names])]);
    }
  }
  return result;
}
