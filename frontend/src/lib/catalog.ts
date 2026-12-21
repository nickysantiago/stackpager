import type { TechIconName } from "./tech-icons";

/** Tools without a freely licensed logo use a neutral glyph instead. */
export type GlyphName = "cognito" | "entra" | "openssh" | "sqlserver";

export type Tool = {
  id: string;
  name: string;
  /** Language or vendor. Shown under the name and matched by search. */
  detail?: string;
  icon: TechIconName | GlyphName;
  /**
   * An example of a full version. Leave it out for hosted services, which have
   * none. Must match `toolVersions` in backend/src/collector/tools.ts.
   */
  version?: string;
  /** Set when few or none of the tool's vulnerabilities are collected yet. */
  coverage?: "none" | "partial";
};

export type Category = {
  id: string;
  name: string;
  tools: Tool[];
};

export const categories: Category[] = [
  {
    id: "frontend",
    name: "Frontend",
    tools: [
      { id: "vanilla-web", name: "HTML, CSS & JS", detail: "Vanilla", icon: "html5", coverage: "none" },
      { id: "react", name: "React", icon: "react", version: "19.3.1" },
      { id: "nextjs", name: "Next.js", detail: "React", icon: "nextdotjs", version: "16.5.3" },
      { id: "vue", name: "Vue", icon: "vuedotjs", version: "3.5.48" },
      { id: "nuxt", name: "Nuxt", detail: "Vue", icon: "nuxt", version: "4.7.1" },
      { id: "svelte", name: "Svelte", detail: "and SvelteKit", icon: "svelte", version: "5.61.1" },
      { id: "angular", name: "Angular", icon: "angular", version: "22.3.4" },
      { id: "astro", name: "Astro", icon: "astro", version: "6.1.10" },
    ],
  },
  {
    id: "backend",
    name: "Backend",
    tools: [
      { id: "spring-boot", name: "Spring Boot", detail: "Java", icon: "springboot", version: "4.2.1" },
      { id: "aspnet", name: "ASP.NET Core", detail: "C#", icon: "dotnet", version: "10.0.10" },
      { id: "flask", name: "Flask", detail: "Python", icon: "flask", version: "3.1.3" },
      { id: "fastapi", name: "FastAPI", detail: "Python", icon: "fastapi", version: "0.128.0" },
      { id: "django", name: "Django", detail: "Python", icon: "django", version: "6.1.4" },
      { id: "rails", name: "Ruby on Rails", detail: "Ruby", icon: "rubyonrails", version: "8.1.4" },
      { id: "nodejs", name: "Node.js", detail: "JavaScript", icon: "nodedotjs", version: "24.24.0" },
      { id: "express", name: "Express", detail: "Node.js", icon: "express", version: "5.3.0" },
      { id: "nestjs", name: "NestJS", detail: "Node.js", icon: "nestjs", version: "12.7.3" },
      { id: "laravel", name: "Laravel", detail: "PHP", icon: "laravel", version: "13.48.0" },
      { id: "go", name: "Go", icon: "go", version: "1.27.5" },
      { id: "rust", name: "Rust", icon: "rust", version: "1.100.1" },
    ],
  },
  {
    id: "database",
    name: "Database",
    tools: [
      { id: "postgresql", name: "PostgreSQL", icon: "postgresql", version: "18.7" },
      { id: "mysql", name: "MySQL", icon: "mysql", version: "8.4.7" },
      { id: "mariadb", name: "MariaDB", icon: "mariadb", version: "11.8.9" },
      { id: "mongodb", name: "MongoDB", icon: "mongodb", version: "8.0.24" },
      { id: "redis", name: "Redis", icon: "redis", version: "8.12.2" },
      { id: "sqlite", name: "SQLite", icon: "sqlite", version: "3.55.0" },
      { id: "sql-server", name: "SQL Server", detail: "Microsoft", icon: "sqlserver", version: "2022" },
      { id: "elasticsearch", name: "Elasticsearch", icon: "elasticsearch", version: "9.6.0" },
    ],
  },
  {
    id: "auth",
    name: "Auth",
    tools: [
      { id: "auth0", name: "Auth0", icon: "auth0" },
      { id: "cognito", name: "Cognito", detail: "AWS", icon: "cognito" },
      { id: "entra-id", name: "Entra ID", detail: "Microsoft", icon: "entra" },
      { id: "okta", name: "Okta", icon: "okta" },
      { id: "firebase-auth", name: "Firebase Auth", detail: "Google", icon: "firebase" },
      { id: "supabase-auth", name: "Supabase Auth", icon: "supabase" },
      { id: "clerk", name: "Clerk", icon: "clerk" },
      { id: "keycloak", name: "Keycloak", icon: "keycloak", version: "26.8.3" },
    ],
  },
  {
    id: "cicd",
    name: "CI/CD",
    tools: [
      { id: "github-actions", name: "GitHub Actions", icon: "githubactions" },
      { id: "gitlab-ci", name: "GitLab CI", icon: "gitlab", version: "19.7.0" },
      { id: "circleci", name: "CircleCI", icon: "circleci", coverage: "none" },
      { id: "jenkins", name: "Jenkins", icon: "jenkins", version: "2.580" },
      { id: "bitbucket", name: "Bitbucket Pipelines", icon: "bitbucket", coverage: "none" },
      { id: "teamcity", name: "TeamCity", icon: "teamcity", version: "2026.1" },
      { id: "argo-cd", name: "Argo CD", icon: "argo", version: "3.6.7" },
    ],
  },
  {
    id: "os",
    name: "Operating system",
    tools: [
      { id: "linux", name: "Linux", detail: "Any distribution", icon: "linux", version: "6.12.122" },
      { id: "windows", name: "Windows", icon: "windows", version: "11 25H2" },
      { id: "macos", name: "macOS", icon: "apple", version: "26.2" },
      { id: "ubuntu", name: "Ubuntu", detail: "Linux", icon: "ubuntu", version: "24.04", coverage: "partial" },
      { id: "debian", name: "Debian", detail: "Linux", icon: "debian", version: "13", coverage: "partial" },
      { id: "rhel", name: "Red Hat", detail: "Linux", icon: "redhat", version: "9.6" },
      { id: "alpine", name: "Alpine", detail: "Linux", icon: "alpinelinux", version: "3.25", coverage: "partial" },
    ],
  },
  {
    id: "infrastructure",
    name: "Infrastructure",
    tools: [
      { id: "docker", name: "Docker", icon: "docker", version: "29.10.2" },
      { id: "kubernetes", name: "Kubernetes", icon: "kubernetes", version: "1.37.4" },
      { id: "nginx", name: "NGINX", icon: "nginx", version: "1.30.4" },
      { id: "apache", name: "Apache HTTP Server", icon: "apache", version: "2.4.72" },
      { id: "openssh", name: "OpenSSH", icon: "openssh", version: "10.6" },
      { id: "terraform", name: "Terraform", icon: "terraform", version: "1.17.3" },
      { id: "cloudflare", name: "Cloudflare", icon: "cloudflare" },
    ],
  },
];

export const allTools = categories.flatMap((category) => category.tools);

const toolsById = new Map(allTools.map((tool) => [tool.id, tool]));

export function getTool(id: string): Tool | undefined {
  return toolsById.get(id);
}

/** Resolves ids to tools in catalog order, dropping any id that no longer exists. */
export function resolveTools(ids: Iterable<string>): Tool[] {
  const wanted = new Set(ids);
  return allTools.filter((tool) => wanted.has(tool.id));
}

export function searchCatalog(query: string): Category[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return categories;
  return categories
    .map((category) => ({
      ...category,
      tools: category.tools.filter((tool) =>
        `${tool.name} ${tool.detail ?? ""} ${tool.id}`.toLowerCase().includes(needle),
      ),
    }))
    .filter((category) => category.tools.length > 0);
}
