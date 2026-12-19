import type { TechIconName } from "./tech-icons";

/** Tools without a freely licensed logo use a neutral glyph instead. */
export type GlyphName = "cognito" | "entra" | "openssh" | "sqlserver";

export type Tool = {
  id: string;
  name: string;
  /** Language or vendor. Shown under the name and matched by search. */
  detail?: string;
  icon: TechIconName | GlyphName;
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
      { id: "vanilla-web", name: "HTML, CSS & JS", detail: "Vanilla", icon: "html5" },
      { id: "react", name: "React", icon: "react" },
      { id: "nextjs", name: "Next.js", detail: "React", icon: "nextdotjs" },
      { id: "vue", name: "Vue", icon: "vuedotjs" },
      { id: "nuxt", name: "Nuxt", detail: "Vue", icon: "nuxt" },
      { id: "svelte", name: "Svelte", detail: "and SvelteKit", icon: "svelte" },
      { id: "angular", name: "Angular", icon: "angular" },
      { id: "astro", name: "Astro", icon: "astro" },
    ],
  },
  {
    id: "backend",
    name: "Backend",
    tools: [
      { id: "spring-boot", name: "Spring Boot", detail: "Java", icon: "springboot" },
      { id: "aspnet", name: "ASP.NET Core", detail: "C#", icon: "dotnet" },
      { id: "flask", name: "Flask", detail: "Python", icon: "flask" },
      { id: "fastapi", name: "FastAPI", detail: "Python", icon: "fastapi" },
      { id: "django", name: "Django", detail: "Python", icon: "django" },
      { id: "rails", name: "Ruby on Rails", detail: "Ruby", icon: "rubyonrails" },
      { id: "nodejs", name: "Node.js", detail: "JavaScript", icon: "nodedotjs" },
      { id: "express", name: "Express", detail: "Node.js", icon: "express" },
      { id: "nestjs", name: "NestJS", detail: "Node.js", icon: "nestjs" },
      { id: "laravel", name: "Laravel", detail: "PHP", icon: "laravel" },
      { id: "go", name: "Go", icon: "go" },
      { id: "rust", name: "Rust", icon: "rust" },
    ],
  },
  {
    id: "database",
    name: "Database",
    tools: [
      { id: "postgresql", name: "PostgreSQL", icon: "postgresql" },
      { id: "mysql", name: "MySQL", icon: "mysql" },
      { id: "mariadb", name: "MariaDB", icon: "mariadb" },
      { id: "mongodb", name: "MongoDB", icon: "mongodb" },
      { id: "redis", name: "Redis", icon: "redis" },
      { id: "sqlite", name: "SQLite", icon: "sqlite" },
      { id: "sql-server", name: "SQL Server", detail: "Microsoft", icon: "sqlserver" },
      { id: "elasticsearch", name: "Elasticsearch", icon: "elasticsearch" },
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
      { id: "keycloak", name: "Keycloak", icon: "keycloak" },
    ],
  },
  {
    id: "cicd",
    name: "CI/CD",
    tools: [
      { id: "github-actions", name: "GitHub Actions", icon: "githubactions" },
      { id: "gitlab-ci", name: "GitLab CI", icon: "gitlab" },
      { id: "circleci", name: "CircleCI", icon: "circleci" },
      { id: "jenkins", name: "Jenkins", icon: "jenkins" },
      { id: "bitbucket", name: "Bitbucket Pipelines", icon: "bitbucket" },
      { id: "teamcity", name: "TeamCity", icon: "teamcity" },
      { id: "argo-cd", name: "Argo CD", icon: "argo" },
    ],
  },
  {
    id: "os",
    name: "Operating system",
    tools: [
      { id: "linux", name: "Linux", detail: "Any distribution", icon: "linux" },
      { id: "windows", name: "Windows", icon: "windows" },
      { id: "macos", name: "macOS", icon: "apple" },
      { id: "ubuntu", name: "Ubuntu", detail: "Linux", icon: "ubuntu" },
      { id: "debian", name: "Debian", detail: "Linux", icon: "debian" },
      { id: "rhel", name: "Red Hat", detail: "Linux", icon: "redhat" },
      { id: "alpine", name: "Alpine", detail: "Linux", icon: "alpinelinux" },
    ],
  },
  {
    id: "infrastructure",
    name: "Infrastructure",
    tools: [
      { id: "docker", name: "Docker", icon: "docker" },
      { id: "kubernetes", name: "Kubernetes", icon: "kubernetes" },
      { id: "nginx", name: "NGINX", icon: "nginx" },
      { id: "apache", name: "Apache HTTP Server", icon: "apache" },
      { id: "openssh", name: "OpenSSH", icon: "openssh" },
      { id: "terraform", name: "Terraform", icon: "terraform" },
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
